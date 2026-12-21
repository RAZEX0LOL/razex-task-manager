import { testDatabase } from "./testDatabase.js";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import createApp from "../app.js";
import User from "../models/userModel.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import { KnowledgeDocument, AiRun, AiBudget, PlanImport, PlanDraft, AutomationRule, AutomationExecution } from "../models/workspaceModel.js";
import { importProjectPlan } from "../utils/importPlan.js";
import { executeProjectRules } from "../utils/automation.js";
import { guardedCompletion } from "../utils/aiGateway.js";
import { assertTaskUnblocked } from "../utils/planning.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomUUID();
delete process.env.OPENAI_API_KEY;
delete process.env.AI_API_KEY;
let server, base, manager, employee, client, outsider, project, first, second;
const request = async (user, path = "", method = "GET", body) => {
  const response = await fetch(`${base}/api/project/${project._id}/workspace${path}`, {
    method,
    headers: { "Content-Type": "application/json", Cookie: `token=${jwt.sign({ userId: String(user._id), pv: 0 }, process.env.JWT_SECRET)}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
};
before(async () => {
  await mongoose.connect(testDatabase("workspace"));
  await AiBudget.init();
  await PlanImport.init();
  await PlanDraft.init();
  await AutomationExecution.init();
  await Task.init();
  const makeUser = (role, name) => User.create({ name, email: `${name}@example.test`, password: "test-password-123", systemRole: role, role: "Developer", title: "Developer", isActive: true });
  manager = await makeUser("manager", "manager");
  employee = await makeUser("employee", "employee");
  client = await makeUser("client", "client");
  outsider = await makeUser("employee", "outsider");
  project = await Project.create({ name: "Workspace test", owner: manager._id, manager: manager._id, members: [employee._id], clients: [client._id] });
  first = await Task.create({ title: "First", project: project._id, team: [employee._id] });
  second = await Task.create({ title: "Second", project: project._id, team: [employee._id] });
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("workspace hides the project from non-participants", async () => {
  assert.equal((await request(outsider)).status, 404);
  assert.equal((await request(employee)).status, 200);
});

test("only a manager can change the plan; legacy version zero works once", async () => {
  await Project.collection.updateOne({ _id: project._id }, { $unset: { planningVersion: "" } });
  const body = { version: 0, entries: [{ task: String(second._id), dependencies: [String(first._id)], criteria: "Tests pass" }] };
  assert.equal((await request(employee, "/plan", "PUT", body)).status, 403);
  const saved = await request(manager, "/plan", "PUT", body);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.version, 1);
  assert.equal((await request(manager, "/plan", "PUT", body)).status, 409);
});

test("unfinished dependencies prevent stage advancement", async () => {
  await assert.rejects(assertTaskUnblocked(second, "in progress"));
  await Task.updateOne({ _id: first._id }, { $set: { stage: "completed" } });
  await assertTaskUnblocked(second, "in progress");
});

test("clients cannot read internal documents or earlier private revisions", async () => {
  const internal = await KnowledgeDocument.create({ project: project._id, title: "Internal", content: "Private", visibility: "team", createdBy: manager._id, updatedBy: manager._id });
  assert.equal((await request(client, `/documents/${internal._id}`)).status, 404);
  assert.equal((await request(employee, `/documents/${internal._id}`)).status, 200);
  await KnowledgeDocument.updateOne({ _id: internal._id }, { $set: { visibility: "project" } });
  const visible = await request(client, `/documents/${internal._id}`);
  assert.equal(visible.status, 200);
  assert.equal(visible.data.revisions, undefined);
});

test("availability is editable by its owner, not another employee", async () => {
  const body = { userId: String(manager._id), weeklyCapacityHours: 32, workDays: [1, 2, 3, 4], timeOff: [] };
  assert.equal((await request(employee, "/availability", "PUT", body)).status, 403);
  body.userId = String(employee._id);
  assert.equal((await request(employee, "/availability", "PUT", body)).status, 200);
});

test("a customer change must be assessed and approved by the customer", async () => {
  const created = await request(client, "/changes", "POST", { title: "Export", description: "Add CSV export" });
  assert.equal(created.status, 201);
  const path = `/changes/${created.data._id}`;
  const assessment = { action: "assess", version: 1, note: "One working day", hours: 8, budgetDelta: 0, daysDelta: 1 };
  assert.equal((await request(client, path, "PUT", assessment)).status, 403);
  assert.equal((await request(manager, path, "PUT", assessment)).status, 200);
  assert.equal((await request(manager, path, "PUT", { action: "approve", version: 2 })).status, 403);
  assert.equal((await request(client, path, "PUT", { action: "approve", version: 2 })).status, 200);
  const result = await request(manager, path, "PUT", { action: "implement", version: 3, assignee: String(employee._id) });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(result.data.status, "implemented");
  assert.equal(await Task.countDocuments({ sourceKey: `change:${created.data._id}` }), 1);
});

test("AI planning does not silently create tasks", async () => {
  const count = await Task.countDocuments({ project: project._id });
  const result = await request(manager, "/analyze", "POST", { operation: "plan", input: "Create export\nAdd tests" });
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(await Task.countDocuments({ project: project._id }), count);
  assert.equal((await request(client, "/analyze", "POST", { operation: "plan", input: "Create export" })).status, 403);
});

test("AI gateway checks access and consent before calling the provider", async () => {
  let calls = 0;
  const provider = { chat: { completions: { create: async () => { calls++; return {}; } } } };
  const params = { model: "test-model", messages: [{ role: "user", content: "Test" }] };
  await assert.rejects(guardedCompletion(provider, params, { actor: outsider._id, project: project._id }));
  await assert.rejects(guardedCompletion(provider, params, { actor: manager._id, project: project._id }));
  delete process.env.AI_GLOBAL_ENABLED;
  await assert.rejects(guardedCompletion(provider, params, { actor: manager._id }));
  assert.equal(calls, 0);
});

test("AI gateway redacts content, caches responses and enforces the project limit", async () => {
  await Project.updateOne({ _id: project._id }, { $set: { aiSettings: { enabled: true, dailyLimit: 1 } } });
  let calls = 0;
  const provider = { chat: { completions: { create: async (payload) => {
    calls++;
    assert.equal(payload.store, false);
    assert.equal(payload.messages[0].content, "password=[SECRET]");
    return { choices: [{ finish_reason: "stop", message: { content: "Test response" } }], usage: { prompt_tokens: 10, completion_tokens: 5 } };
  } } } };
  const params = { model: "test-model", messages: [{ role: "user", content: "password=private-value" }] };
  const context = { actor: manager._id, project: project._id, operation: "test" };
  const first = await guardedCompletion(provider, params, context);
  const cached = await guardedCompletion(provider, params, context);
  assert.equal(cached.gateway.cached, true);
  assert.equal(calls, 1);
  await assert.rejects(guardedCompletion(provider, { ...params, messages: [{ role: "user", content: "Different request" }] }, context));
  assert.equal(calls, 1);
  const log = await AiRun.findById(first.gateway.runId);
  assert.equal(log.inputTokens, 10);
  assert.equal(log.estimatedCost, undefined);
});

const importBody = async () => ({
  requestId: randomUUID(), assignee: String(employee._id),
  version: (await Project.findById(project._id)).planningVersion,
  items: [
    { title: "Import first", description: "First step", estimateHours: 4, criteria: "Tests pass", dependencies: [] },
    { title: "Import second", description: "Second step", estimateHours: 2, criteria: "Reviewed", dependencies: [0] },
  ],
});

test("drafts are private and stale updates cannot overwrite saved work", async () => {
  const base = await importBody();
  const body = { requestId: base.requestId, version: 0, assignee: base.assignee, items: base.items.map((item) => ({ ...item, selected: true })) };
  const saved = await request(manager, "/drafts", "PUT", body);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal(saved.data.draft.version, 1);
  assert.equal((await request(manager, "/drafts", "PUT", body)).status, 409);
  body.version = 1;
  body.items[0].title = "Edited draft";
  assert.equal((await request(manager, "/drafts", "PUT", body)).status, 200);
  assert.equal((await request(manager, "/drafts", "PUT", body)).status, 409);
  const restored = await request(manager, "/drafts");
  assert.equal(restored.data.drafts.find((draft) => draft.requestId === body.requestId).items[0].title, "Edited draft");
  assert.equal((await request(employee, "/drafts")).status, 403);
  assert.equal((await request(outsider, "/drafts")).status, 404);
  const anotherAdmin = await User.create({ name: "Other admin", email: "other-admin@example.test", password: "test-only-password", role: "Admin", title: "Administrator", systemRole: "admin", isAdmin: true, isActive: true });
  assert.deepEqual((await request(anotherAdmin, "/drafts")).data.drafts, []);
  assert.equal((await request(anotherAdmin, "/drafts", "PUT", body)).status, 409);
});

test("completed draft import is hidden and its payload cannot be replaced", async () => {
  const body = await importBody();
  const draft = { requestId: body.requestId, version: 0, assignee: body.assignee, items: body.items.map((item) => ({ ...item, selected: true })) };
  assert.equal((await request(manager, "/drafts", "PUT", draft)).status, 200);
  assert.equal((await request(manager, "/import", "POST", body)).status, 200);
  draft.version = 1;
  assert.equal((await request(manager, "/drafts", "PUT", draft)).status, 200);
  draft.version = 2;
  draft.items[0].title = "Changed after import";
  assert.equal((await request(manager, "/drafts", "PUT", draft)).status, 409);
  assert.ok(!(await request(manager, "/drafts")).data.drafts.some((entry) => entry.requestId === body.requestId));
});

test("import replay returns original tasks and rejects changed content", async () => {
  const body = await importBody();
  const first = await request(manager, "/import", "POST", body);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  const second = await request(manager, "/import", "POST", body);
  assert.equal(second.status, 200, JSON.stringify(second.data));
  assert.equal(second.data.replayed, true);
  assert.deepEqual(second.data.tasks.map((task) => task._id).sort(), first.data.tasks.map((task) => task._id).sort());
  const updated = await Project.findById(project._id);
  assert.equal(updated.planningVersion, body.version + 1);
  assert.equal(updated.appliedPlanImports.filter((id) => id === body.requestId).length, 1);
  body.items[0].title = "Changed request";
  assert.equal((await request(manager, "/import", "POST", body)).status, 409);
});

test("concurrent identical imports create one set of tasks", async () => {
  const body = await importBody();
  const responses = await Promise.all([request(manager, "/import", "POST", body), request(manager, "/import", "POST", body)]);
  for (const response of responses) assert.equal(response.status, 200, JSON.stringify(response.data));
  const record = await PlanImport.findOne({ project: project._id, requestId: body.requestId });
  assert.equal(await Task.countDocuments({ _id: { $in: record.taskIds } }), 2);
  assert.equal((await Project.findById(project._id)).planningVersion, body.version + 1);
});

test("partial import resumes after failure and preserves concurrent plan changes", async (t) => {
  const body = await importBody();
  const original = Task.updateOne.bind(Task);
  let calls = 0;
  const mock = t.mock.method(Task, "updateOne", (...args) => {
    if (++calls === 2) throw new Error("Simulated interruption");
    return original(...args);
  });
  await assert.rejects(importProjectPlan({ project: await Project.findById(project._id), actor: manager._id, body }), /Simulated interruption/);
  mock.mock.restore();
  const record = await PlanImport.findOne({ project: project._id, requestId: body.requestId });
  assert.equal(await Task.countDocuments({ _id: { $in: record.taskIds } }), 1);
  await Project.updateOne({ _id: project._id }, { $inc: { planningVersion: 1 }, $push: { plan: { task: first._id, criteria: "Concurrent edit" } } });
  assert.equal((await request(manager, "/import", "POST", body)).status, 409);
  body.version++;
  assert.equal((await request(manager, "/import", "POST", body)).status, 200);
  const saved = await Project.findById(project._id);
  assert.ok(saved.plan.some((entry) => entry.criteria === "Concurrent edit"));
  assert.equal(await Task.countDocuments({ _id: { $in: record.taskIds } }), 2);
});

test("recurring rules deduplicate execution and recover from unavailable assignee", async () => {
  const now = new Date("2026-09-15T00:00:00Z");
  const rule = await AutomationRule.create({ project: project._id, name: "Daily test", kind: "recurring", intervalDays: 1, nextRunAt: now, taskTitle: "Recurring test", assignee: employee._id, createdBy: manager._id });
  await User.updateOne({ _id: employee._id }, { $set: { isActive: false } });
  await executeProjectRules(await Project.findById(project._id), now);
  assert.equal((await AutomationExecution.findOne({ rule: rule._id })).status, "failed");
  await User.updateOne({ _id: employee._id }, { $set: { isActive: true } });
  const current = await Project.findById(project._id);
  await Promise.all([executeProjectRules(current, now), executeProjectRules(current, now)]);
  await executeProjectRules(current, now);
  assert.equal(await Task.countDocuments({ sourceKey: `recurring:${rule._id}:${now.toISOString()}` }), 1);
  assert.equal((await AutomationExecution.findOne({ rule: rule._id })).status, "done");
  assert.equal((await AutomationRule.findById(rule._id)).nextRunAt.toISOString(), "2026-09-16T00:00:00.000Z");
});

test("automation recovers an expired lease and a completed run before schedule advance", async () => {
  const now = new Date("2026-09-15T00:00:00Z");
  const rule = await AutomationRule.create({ project: project._id, name: "Recovery test", kind: "recurring", intervalDays: 7, nextRunAt: now, taskTitle: "Recovered task", assignee: employee._id, createdBy: manager._id });
  const key = `${rule._id}:${now.toISOString()}`;
  await AutomationExecution.create({ key, project: project._id, rule: rule._id, status: "running", leaseToken: "expired", leaseUntil: new Date(now.getTime() - 1000) });
  await Task.create({ sourceKey: `recurring:${key}`, project: project._id, title: "Recovered task", team: [employee._id] });
  await executeProjectRules(await Project.findById(project._id), now);
  assert.equal(await Task.countDocuments({ sourceKey: `recurring:${key}` }), 1);
  const execution = await AutomationExecution.findOne({ key });
  assert.equal(execution.status, "done");
  assert.notEqual(execution.leaseToken, "expired");
  await AutomationRule.updateOne({ _id: rule._id }, { $set: { nextRunAt: now } });
  await executeProjectRules(await Project.findById(project._id), now);
  assert.equal(await Task.countDocuments({ sourceKey: `recurring:${key}` }), 1);
  assert.equal((await AutomationRule.findById(rule._id)).nextRunAt.toISOString(), "2026-09-22T00:00:00.000Z");
});
