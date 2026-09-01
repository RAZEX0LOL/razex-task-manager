import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { buildTaskAccessFilter } from "../services/taskAccess.js";

describe("task access helpers", () => {
  test("allows administrators to query a task by id", () => {
    assert.deepEqual(
      buildTaskAccessFilter("task-id", { userId: "admin-id", isAdmin: true }),
      { _id: "task-id" }
    );
  });

  test("limits regular users to tasks assigned to them", () => {
    assert.deepEqual(
      buildTaskAccessFilter("task-id", { userId: "user-id", isAdmin: false }),
      {
        _id: "task-id",
        team: "user-id",
      }
    );
  });
});
