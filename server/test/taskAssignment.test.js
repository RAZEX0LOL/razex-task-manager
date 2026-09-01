import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  buildDuplicateFilters,
  calculateLoadScore,
  classifyTaskByKeywords,
  escapeRegex,
  normalizeRecommendedRole,
} from "../services/taskAssignment.js";

describe("task assignment helpers", () => {
  test("escapes user input before creating regular expressions", () => {
    assert.equal(escapeRegex("API (v2)+"), "API \\(v2\\)\\+");
    const filters = buildDuplicateFilters("API (v2)+", "");
    assert.equal(filters.length, 2);
    assert.equal(filters[0].title.$regex.test("Implement API (v2)+"), true);
  });

  test("filters empty duplicate-search values", () => {
    assert.deepEqual(buildDuplicateFilters(" ", ""), []);
  });

  test("normalizes only supported roles", () => {
    assert.equal(normalizeRecommendedRole(" frontend "), "Frontend");
    assert.equal(normalizeRecommendedRole("manager"), null);
  });

  test("provides deterministic keyword fallbacks", () => {
    assert.equal(classifyTaskByKeywords("Build a React settings screen"), "Frontend");
    assert.equal(classifyTaskByKeywords("Configure Docker and nginx"), "DevOps");
    assert.equal(classifyTaskByKeywords("Write regression tests"), "QA");
    assert.equal(classifyTaskByKeywords("General meeting"), null);
  });

  test("scores normalized priorities and discounts overdue tasks", () => {
    const now = new Date("2026-01-10T00:00:00Z");
    const score = calculateLoadScore(
      [
        { priority: "high", date: "2026-01-11T00:00:00Z" },
        { priority: "MEDIUM", date: "2026-01-09T00:00:00Z" },
        { priority: "low" },
      ],
      now
    );
    assert.equal(score, 5);
  });
});
