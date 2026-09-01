import assert from "node:assert/strict";
import { describe, test } from "node:test";
import createRateLimit from "../middleware/rateLimitMiddleware.js";
import { getRealtimeStats, publishToUsers } from "../utils/realtime.js";

const makeRes = () => {
  const res = {
    statusCode: null,
    headers: {},
    payload: null,
    set(name, value) {
      res.headers[name] = value;
      return res;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(body) {
      res.payload = body;
      return res;
    },
  };

  return res;
};

const run = (limiter, req) => {
  const res = makeRes();
  let passed = false;

  limiter(req, res, () => {
    passed = true;
  });

  return { passed, res };
};

describe("rate limit middleware", () => {
  test("blocks requests above the limit and reports Retry-After", () => {
    const limiter = createRateLimit({
      keyPrefix: `unit-${Date.now()}`,
      limit: 3,
      windowMs: 60 * 1000,
      message: "Too many requests",
    });
    const req = { ip: "10.0.0.1", headers: {}, socket: {} };
    const results = [1, 2, 3, 4, 5].map(() => run(limiter, req));

    assert.deepEqual(
      results.map((item) => item.passed),
      [true, true, true, false, false]
    );
    assert.equal(results[3].res.statusCode, 429);
    assert.equal(results[3].res.payload.message, "Too many requests");
    assert.ok(Number(results[3].res.headers["Retry-After"]) > 0);
  });

  test("counters are isolated per client", () => {
    const limiter = createRateLimit({
      keyPrefix: `unit-isolated-${Date.now()}`,
      limit: 1,
      windowMs: 60 * 1000,
    });

    assert.equal(run(limiter, { ip: "10.0.0.1", headers: {}, socket: {} }).passed, true);
    assert.equal(run(limiter, { ip: "10.0.0.1", headers: {}, socket: {} }).passed, false);
    assert.equal(run(limiter, { ip: "10.0.0.2", headers: {}, socket: {} }).passed, true);
  });

  test("authenticated users are limited per account, not per IP", () => {
    const limiter = createRateLimit({
      keyPrefix: `unit-user-${Date.now()}`,
      limit: 1,
      windowMs: 60 * 1000,
    });
    const user = { userId: "user-1" };

    assert.equal(run(limiter, { ip: "10.0.0.1", headers: {}, socket: {}, user }).passed, true);
    // Смена IP не должна сбрасывать счетчик того же пользователя.
    assert.equal(run(limiter, { ip: "10.0.0.9", headers: {}, socket: {}, user }).passed, false);
  });

  test("spoofed X-Forwarded-For does not reset the counter", () => {
    const limiter = createRateLimit({
      keyPrefix: `unit-spoof-${Date.now()}`,
      limit: 1,
      windowMs: 60 * 1000,
    });

    assert.equal(
      run(limiter, { ip: "10.0.0.1", headers: { "x-forwarded-for": "1.1.1.1" }, socket: {} })
        .passed,
      true
    );
    assert.equal(
      run(limiter, { ip: "10.0.0.1", headers: { "x-forwarded-for": "2.2.2.2" }, socket: {} })
        .passed,
      false
    );
  });

  test("counter resets after the window expires", async () => {
    const limiter = createRateLimit({
      keyPrefix: `unit-window-${Date.now()}`,
      limit: 1,
      windowMs: 30,
    });
    const req = { ip: "10.0.0.3", headers: {}, socket: {} };

    assert.equal(run(limiter, req).passed, true);
    assert.equal(run(limiter, req).passed, false);

    await new Promise((resolve) => setTimeout(resolve, 45));

    assert.equal(run(limiter, req).passed, true);
  });
});

describe("realtime publisher", () => {
  test("does not throw when websocket server is not started", () => {
    // Тесты поднимают только express-приложение, без http-сервера с ws.
    assert.doesNotThrow(() => publishToUsers(["user-1"], { type: "task:changed" }));
    assert.doesNotThrow(() => publishToUsers([], { type: "task:changed" }));
    assert.doesNotThrow(() => publishToUsers(["user-1"], null));
  });

  test("reports empty stats without connections", () => {
    assert.deepEqual(getRealtimeStats(), { users: 0, sockets: 0 });
  });
});
