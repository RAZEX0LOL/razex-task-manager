import test from "node:test";
import assert from "node:assert/strict";
import { buildSchedule, validatePlan } from "../utils/planning.js";
import { planningVersionFilter } from "../utils/planningVersion.js";
import { redactSecrets } from "../utils/aiGateway.js";

const user = { _id: "u", isActive: true, weeklyCapacityHours: 40, workDays: [1, 2, 3, 4, 5] };
const task = (id, extra = {}) => ({ _id: id, title: id, team: ["u"], stage: "todo", estimateHours: 8, ...extra });
const schedule = (extra = {}) => buildSchedule({ tasks: [task("a")], users: [user], startDate: "2026-09-18", ...extra });

test("plan rejects cycles, self links, foreign and duplicate dependencies", () => {
  const tasks = [task("a"), task("b")];
  for (const entries of [
    [{ task: "a", dependencies: ["a"] }],
    [{ task: "a", dependencies: ["b"] }, { task: "b", dependencies: ["a"] }],
    [{ task: "a", dependencies: ["outside"] }],
    [{ task: "a", dependencies: ["b", "b"] }],
    [{ task: "a" }, { task: "a" }],
  ]) assert.throws(() => validatePlan(entries, tasks));
  assert.deepEqual(validatePlan([{ task: "b", dependencies: ["a"] }], tasks), ["a", "b"]);
});

test("dependency waits through weekend and employee time off", () => {
  const result = schedule({ tasks: [task("a"), task("b")], entries: [{ task: "b", dependencies: ["a"] }], users: [{ ...user, timeOff: [{ start: "2026-09-21", end: "2026-09-21" }] }] });
  assert.equal(result.rows.find((row) => row.id === "a").end, "2026-09-18");
  assert.equal(result.rows.find((row) => row.id === "b").start, "2026-09-22");
});

test("external workload reserves only the participant's share", () => {
  const result = schedule({ externalTasks: [task("external", { team: ["u", "outside"], estimateHours: 16 })] });
  assert.deepEqual(result.externalHours, { u: 8 });
  assert.equal(result.rows[0].start, "2026-09-21");
  assert.equal(JSON.stringify(result).includes("external"), true);
  assert.equal(JSON.stringify(result.rows).includes("outside"), false);
});

test("zero capacity and an empty work week do not default to full availability", () => {
  for (const extra of [{ weeklyCapacityHours: 0 }, { workDays: [] }, { isActive: false }]) {
    assert.equal(schedule({ users: [{ ...user, ...extra }] }).rows[0].end, null);
  }
});

test("failed multi-person allocation does not reserve hours for following tasks", () => {
  const result = schedule({ tasks: [task("a", { team: ["u", "missing"] }), task("b")], entries: [{ task: "b" }, { task: "a" }] });
  assert.equal(result.rows.find((row) => row.id === "a").end, null);
  assert.equal(result.rows.find((row) => row.id === "b").end, "2026-09-18");
});

test("absence scenario does not mutate source calendars", () => {
  const users = [{ ...user }];
  const result = schedule({ users, absence: { userId: "u", start: "2026-09-18", end: "2026-09-21" } });
  assert.equal(result.rows[0].start, "2026-09-22");
  assert.equal(users[0].timeOff, undefined);
});

test("initial version supports legacy documents without weakening later checks", () => {
  assert.deepEqual(planningVersionFilter(0), { $or: [{ planningVersion: 0 }, { planningVersion: { $exists: false } }] });
  assert.deepEqual(planningVersionFilter(3), { planningVersion: 3 });
});

test("redaction removes credentials in JSON and plain text", () => {
  const source = '{"password":"private-value","api_key":"private-key","token":"abc\\\"def"}';
  const output = JSON.parse(redactSecrets(source));
  assert.deepEqual(output, { password: "[SECRET]", api_key: "[SECRET]", token: "[SECRET]" });
  assert.equal(redactSecrets("password=secret-value"), "password=[SECRET]");
  assert.equal(redactSecrets("Bearer abc.def.ghi"), "Bearer [SECRET]");
  assert.equal(redactSecrets("test@example.com"), "[EMAIL]");
});
