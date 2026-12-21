import { testDatabase } from "./testDatabase.js";
import { randomUUID } from "node:crypto";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import createApp from "../app.js";
import User from "../models/userModel.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import Notice from "../models/notis.js";
import { KnowledgeDocument } from "../models/workspaceModel.js";
import {
  Baseline,
  Requirement,
  Agreement,
  Experiment,
} from "../models/governanceModel.js";
import { sendGovernanceReminders } from "../utils/governanceReminders.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomUUID();
delete process.env.AI_API_KEY;
delete process.env.OPENAI_API_KEY;
let server, url, manager, client, employee, outsider, project, first, second;
const request = async (user, action, body) => {
  const response = await fetch(
    `${url}/api/project/${project._id}/workspace/governance${action ? `/${action}` : ""}`,
    {
      method: action ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Cookie: `token=${jwt.sign({ userId: String(user._id), pv: 0 }, process.env.JWT_SECRET)}`,
      },
      body: action ? JSON.stringify(body) : undefined,
    },
  );
  return { status: response.status, data: await response.json() };
};
const ok = (response) => {
  assert.equal(response.status, 200, JSON.stringify(response.data));
  return response.data.result;
};
before(async () => {
  await mongoose.connect(
    testDatabase("governance"),
  );
  await Experiment.init();
  await Notice.init();
  const create = (role) =>
    User.create({
      name: role,
      email: `${role}@example.test`,
      password: "test-password-123",
      role: "Developer",
      title: "Developer",
      systemRole: role === "outsider" ? "employee" : role,
      isActive: true,
    });
  manager = await create("manager");
  client = await create("client");
  employee = await create("employee");
  outsider = await create("outsider");
  project = await Project.create({
    name: "Governance",
    owner: manager._id,
    manager: manager._id,
    members: [employee._id],
    clients: [client._id],
    budget: 100,
    endDate: new Date("2026-10-01"),
  });
  first = await Task.create({
    title: "First",
    project: project._id,
    team: [employee._id],
    estimateHours: 4,
    dueDate: new Date("2026-09-01"),
  });
  second = await Task.create({
    title: "Second",
    project: project._id,
    team: [employee._id],
    estimateHours: 8,
  });
  await Project.updateOne(
    { _id: project._id },
    {
      $set: {
        plan: [
          {
            task: second._id,
            dependencies: [first._id],
            criteria: "Tests pass",
          },
        ],
      },
    },
  );
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("governance is project scoped and baseline snapshots remain unchanged", async () => {
  assert.equal((await request(outsider)).status, 404);
  assert.equal(
    (await request(client, "baseline", { reason: "Unauthorized" })).status,
    403,
  );
  const baseline = ok(
    await request(manager, "baseline", { reason: "Initial approval" }),
  );
  await Task.updateOne(
    { _id: first._id },
    { $set: { estimateHours: 10, dueDate: new Date("2026-09-04") } },
  );
  const overview = await request(client);
  assert.equal(overview.status, 200);
  assert.equal(
    overview.data.comparison.rows.find((row) => row.id === String(first._id))
      .dateDelta,
    3,
  );
  assert.equal(
    (await Baseline.findById(baseline._id)).snapshot.tasks.find(
      (task) => String(task._id) === String(first._id),
    ).estimateHours,
    4,
  );
  assert.equal(overview.data.criticalPath.duration, 18);
});

test("requirements preserve approved text and reject stale or unauthorized decisions", async () => {
  const item = ok(
    await request(client, "requirement-save", {
      title: "Export",
      content: "CSV export",
      taskIds: [String(first._id)],
    }),
  );
  assert.equal(
    (
      await request(manager, "requirement-decision", {
        id: item._id,
        version: 1,
        decision: "approved",
      })
    ).status,
    403,
  );
  const approved = ok(
    await request(client, "requirement-decision", {
      id: item._id,
      version: 1,
      decision: "approved",
    }),
  );
  assert.equal(approved.approved.content, "CSV export");
  const changed = ok(
    await request(manager, "requirement-save", {
      id: item._id,
      version: approved.version,
      title: "Export",
      content: "CSV and XLSX export",
      taskIds: [String(first._id)],
    }),
  );
  assert.equal(changed.approved.content, "CSV export");
  assert.equal(changed.status, "pending");
  assert.equal(
    (
      await request(client, "requirement-decision", {
        id: item._id,
        version: 1,
        decision: "approved",
      })
    ).status,
    409,
  );
  const impact = await request(manager, "requirement-impact", { id: item._id });
  assert.equal(impact.status, 200);
  assert.equal(impact.data.tasks.length, 2);
  assert.equal(impact.data.analysis.mode, "local");
  assert.equal(
    (
      await request(employee, "requirement-save", {
        title: "No",
        content: "No",
        taskIds: [],
      })
    ).status,
    403,
  );
});

test("cross-project requirement links and private documents cannot be shared", async () => {
  const other = await Project.create({ name: "Other", owner: manager._id });
  const foreign = await Task.create({ title: "Foreign", project: other._id });
  assert.equal(
    (
      await request(manager, "requirement-save", {
        title: "No",
        content: "No",
        taskIds: [String(foreign._id)],
      })
    ).status,
    400,
  );
  const document = await KnowledgeDocument.create({
    project: project._id,
    title: "Internal",
    content: "Private",
    visibility: "team",
    createdBy: manager._id,
    updatedBy: manager._id,
  });
  assert.equal(
    (
      await request(manager, "agreement-create", {
        kind: "document",
        documentId: String(document._id),
        reason: "Review",
      })
    ).status,
    400,
  );
  await KnowledgeDocument.updateOne(
    { _id: document._id },
    { $set: { visibility: "project" } },
  );
  const agreement = ok(
    await request(manager, "agreement-create", {
      kind: "document",
      documentId: String(document._id),
      reason: "Review",
    }),
  );
  await KnowledgeDocument.updateOne(
    { _id: document._id },
    { $set: { content: "New edition" }, $inc: { version: 1 } },
  );
  assert.equal(
    (await Agreement.findById(agreement._id)).payload.content,
    "Private",
  );
  ok(
    await request(client, "agreement-decision", {
      id: agreement._id,
      version: 1,
      decision: "approved",
    }),
  );
});

test("approved deadline is explicitly applied once and rejects concurrent changes", async () => {
  const first = ok(
    await request(manager, "agreement-create", {
      kind: "deadline",
      date: "2026-10-05",
      reason: "Scope change",
    }),
  );
  assert.equal(
    (await request(manager, "agreement-apply", { id: first._id })).status,
    409,
  );
  ok(
    await request(client, "agreement-decision", {
      id: first._id,
      version: 1,
      decision: "approved",
    }),
  );
  assert.equal(
    (await Project.findById(project._id)).endDate.toISOString().slice(0, 10),
    "2026-10-01",
  );
  ok(await request(manager, "agreement-apply", { id: first._id }));
  ok(await request(manager, "agreement-apply", { id: first._id }));
  assert.equal(
    (await Project.findById(project._id)).appliedDecisions.length,
    1,
  );
  const stale = ok(
    await request(manager, "agreement-create", {
      kind: "deadline",
      date: "2026-10-10",
      reason: "More scope",
    }),
  );
  ok(
    await request(client, "agreement-decision", {
      id: stale._id,
      version: 1,
      decision: "approved",
    }),
  );
  await Project.updateOne(
    { _id: project._id },
    { $set: { endDate: new Date("2026-10-12") } },
  );
  assert.equal(
    (await request(manager, "agreement-apply", { id: stale._id })).status,
    409,
  );
});

test("reports stay private until published and published content is immutable", async () => {
  const report = ok(
    await request(manager, "report-create", {
      start: "2026-09-01",
      end: "2026-09-21",
      useAI: true,
    }),
  );
  assert.equal(report.mode, "local");
  assert.equal((await request(client)).data.reports.length, 0);
  const published = ok(
    await request(manager, "report-publish", {
      id: report._id,
      version: 1,
      body: "Confirmed customer report [1]",
    }),
  );
  assert.equal(published.status, "published");
  assert.equal((await Notice.findOne({ sourceKey: `report:${report._id}` })).projectSection, "reports");
  assert.equal(
    (await request(client)).data.reports[0].body,
    "Confirmed customer report [1]",
  );
  assert.equal(
    (
      await request(manager, "report-save", {
        id: report._id,
        version: published.version,
        body: "Overwrite",
      })
    ).status,
    409,
  );
});

test("experiments record real time, isolate management data and reject duplicate finish", async () => {
  const run = ok(
    await request(manager, "experiment-start", {
      protocol: "Planning A",
      method: "manual",
      taskIds: [String(first._id)],
    }),
  );
  assert.equal(
    (
      await request(manager, "experiment-start", {
        protocol: "Planning A",
        method: "ai",
        taskIds: [String(first._id)],
      })
    ).status,
    409,
  );
  const finished = ok(
    await request(manager, "experiment-finish", {
      id: run._id,
      accepted: 1,
      edited: 2,
      rejected: 0,
      note: "Self-assessed",
    }),
  );
  assert.ok(new Date(finished.finishedAt) >= new Date(finished.createdAt));
  assert.equal(
    (
      await request(manager, "experiment-finish", {
        id: run._id,
        accepted: 1,
        edited: 0,
        rejected: 0,
      })
    ).status,
    409,
  );
  assert.equal((await request(manager)).data.metrics[0].count, 1);
  assert.deepEqual((await request(client)).data.experiments, []);
});

test("overdue approvals send one reminder per project per day", async () => {
  await Requirement.updateMany(
    { project: project._id, status: "pending" },
    { $set: { dueAt: new Date("2026-01-01") } },
  );
  const now = new Date("2026-09-21T10:00:00Z");
  assert.equal(await sendGovernanceReminders(now), 1);
  assert.equal(await sendGovernanceReminders(now), 0);
  const reminder = await Notice.findOne({
    sourceKey: `governance:${project._id}:2026-09-21`,
  });
  assert.deepEqual(reminder.team.map(String), [String(client._id)]);
});

test("cancelled measurement releases the active slot without polluting metrics", async () => {
  const run = ok(await request(manager, "experiment-start", { protocol: "Cancelled", method: "ai", taskIds: [String(first._id)] }));
  assert.equal(ok(await request(manager, "experiment-cancel", { id: run._id, note: "Interrupted" })).status, "cancelled");
  assert.equal((await request(manager)).data.metrics.find((item) => item.method === "ai").count, 0);
  const next = ok(await request(manager, "experiment-start", { protocol: "Resumed", method: "ai", taskIds: [String(first._id)] }));
  assert.equal(next.status, "running");
});
