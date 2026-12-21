import test from "node:test";
import assert from "node:assert/strict";
import {
  criticalPath,
  compareBaseline,
  readiness,
  summarizeExperiments,
} from "../utils/projectGovernance.js";

const task = (id, hours) => ({
  _id: id,
  title: id,
  stage: "todo",
  estimateHours: hours,
  spentHours: 0,
});
test("critical path identifies branching slack and rejects cycles", () => {
  const tasks = [task("a", 4), task("b", 8), task("c", 2), task("d", 3)];
  const entries = [
    { task: "b", dependencies: ["a"] },
    { task: "c", dependencies: ["a"] },
    { task: "d", dependencies: ["b", "c"] },
  ];
  const result = criticalPath(tasks, entries);
  assert.equal(result.duration, 15);
  assert.equal(result.rows.find((row) => row.id === "c").slack, 6);
  assert.deepEqual(
    result.rows
      .filter((row) => row.critical)
      .map((row) => row.id)
      .sort(),
    ["a", "b", "d"],
  );
  assert.throws(() =>
    criticalPath(tasks, [...entries, { task: "a", dependencies: ["d"] }]),
  );
  assert.equal(criticalPath([], []).duration, 0);
});
test("baseline distinguishes changed scope and unknown actual completion", () => {
  const before = {
    tasks: [{ ...task("a", 8), dueDate: "2026-09-01" }, task("deleted", 2)],
    budget: 100,
  };
  const after = [
    { ...task("a", 12), dueDate: "2026-09-03", stage: "completed" },
    task("new", 1),
  ];
  const result = compareBaseline(before, after, { budget: 200 });
  assert.equal(result.rows[0].dateDelta, 2);
  assert.equal(result.rows[0].completedAt, null);
  assert.equal(
    result.rows.find((row) => row.id === "deleted").status,
    "removed",
  );
  assert.equal(result.rows.find((row) => row.id === "new").status, "added");
  assert.equal(before.tasks[0].estimateHours, 8);
});
test("readiness never treats missing dependencies or missing evidence as success", () => {
  const item = {
    ...task("a", 2),
    stage: "completed",
    links: ["https://example.test/result"],
  };
  const entries = [
    { task: "a", criteria: "Acceptance test", dependencies: ["gone"] },
  ];
  assert.equal(readiness(item, entries, [item]).ready, false);
  entries[0].dependencies = [];
  assert.equal(readiness(item, entries, [item]).ready, true);
  assert.equal(readiness({ ...item, links: [] }, entries, [item]).ready, false);
});
test("experiment metrics exclude running sessions and retain missing data", () => {
  const result = summarizeExperiments([
    { method: "ai", status: "running" },
    ...[10, 20].map((seconds) => ({
      method: "manual",
      status: "finished",
      createdAt: "2026-09-01T00:00:00Z",
      finishedAt: `2026-09-01T00:00:${seconds}Z`,
      accepted: 1,
      edited: 0,
      rejected: 0,
    })),
  ]);
  assert.equal(result[0].medianSeconds, 15);
  assert.equal(result[0].accepted, 2);
  assert.equal(result[2].count, 0);
  assert.equal(result[2].medianSeconds, null);
});
