import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../app.js');

let server;
let baseUrl;

beforeAll(() => {
  server = createApp().listen(0);
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
});

describe('HTTP application', () => {
  test('exposes a health endpoint without a database connection', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  test('returns a structured 404 response', async () => {
    const response = await fetch(`${baseUrl}/missing`);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ message: 'Route Not Found - /missing' });
  });

  test('does not expose the Express signature header', async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    expect(response.headers.get('x-powered-by')).toBeNull();
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
  });
});
