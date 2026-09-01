import { describe, expect, test } from 'bun:test';

import { buildTaskAccessFilter } from '../services/taskAccess.js';

describe('task access helpers', () => {
  test('allows administrators to query a task by id', () => {
    expect(buildTaskAccessFilter('task-id', { userId: 'admin-id', isAdmin: true })).toEqual({
      _id: 'task-id',
    });
  });

  test('limits regular users to tasks assigned to them', () => {
    expect(buildTaskAccessFilter('task-id', { userId: 'user-id', isAdmin: false })).toEqual({
      _id: 'task-id',
      team: 'user-id',
    });
  });
});
