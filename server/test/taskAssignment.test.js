import { describe, expect, test } from 'bun:test';

import {
  buildDuplicateFilters,
  calculateLoadScore,
  classifyTaskByKeywords,
  escapeRegex,
  normalizeRecommendedRole,
} from '../services/taskAssignment.js';

describe('task assignment helpers', () => {
  test('escapes user input before creating regular expressions', () => {
    expect(escapeRegex('API (v2)+')).toBe('API \\(v2\\)\\+');
    const filters = buildDuplicateFilters('API (v2)+', '');
    expect(filters).toHaveLength(2);
    expect(filters[0].title.$regex.test('Implement API (v2)+')).toBeTrue();
  });

  test('filters empty duplicate-search values', () => {
    expect(buildDuplicateFilters(' ', '')).toEqual([]);
  });

  test('normalizes only supported roles', () => {
    expect(normalizeRecommendedRole(' frontend ')).toBe('Frontend');
    expect(normalizeRecommendedRole('manager')).toBeNull();
  });

  test('provides deterministic keyword fallbacks', () => {
    expect(classifyTaskByKeywords('Build a React settings screen')).toBe('Frontend');
    expect(classifyTaskByKeywords('Configure Docker and nginx')).toBe('DevOps');
    expect(classifyTaskByKeywords('Write regression tests')).toBe('QA');
    expect(classifyTaskByKeywords('General meeting')).toBeNull();
  });

  test('scores normalized priorities and discounts overdue tasks', () => {
    const now = new Date('2026-01-10T00:00:00Z');
    const score = calculateLoadScore([
      { priority: 'high', date: '2026-01-11T00:00:00Z' },
      { priority: 'MEDIUM', date: '2026-01-09T00:00:00Z' },
      { priority: 'low' },
    ], now);
    expect(score).toBe(5);
  });
});
