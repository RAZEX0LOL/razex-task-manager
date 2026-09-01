import "dotenv/config";
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";

const apiBaseUrl = (
  process.env.API_BASE_URL || `http://127.0.0.1:${process.env.PORT || 8800}/api`
).replace(/\/$/, "");

const adminCredentials = {
  email: process.env.TEST_ADMIN_EMAIL || process.env.ADMIN_EMAIL || "admin@example.com",
  password:
    process.env.TEST_ADMIN_PASSWORD ||
    process.env.ADMIN_PASSWORD ||
    "change_me_123",
};

let cookie = "";
let adminUser = null;

const readResponseBody = async (response) => {
  const text = await response.text();

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const request = async (path, options = {}) => {
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(cookie ? { Cookie: cookie } : {}),
    ...options.headers,
  };

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(10000),
  });

  return {
    response,
    body: await readResponseBody(response),
  };
};

describe("API smoke tests", () => {
  before(async () => {
    try {
      const { response, body } = await request("/user/login", {
        method: "POST",
        body: JSON.stringify(adminCredentials),
      });

      assert.equal(
        response.status,
        200,
        `Admin login failed: ${JSON.stringify(body)}`
      );

      const setCookie = response.headers.get("set-cookie");
      assert.ok(setCookie, "Login response must set auth cookie");

      cookie = setCookie.split(";")[0];
      adminUser = body;
    } catch (error) {
      throw new Error(
        `API is not reachable at ${apiBaseUrl}. Start the server before running bun run test:api. ${error.message}`
      );
    }
  });

  test("valid admin login returns sanitized user and system role", () => {
    assert.equal(adminUser.email, adminCredentials.email);
    assert.equal(adminUser.systemRole, "admin");
    assert.equal(adminUser.isAdmin, true);
    assert.equal(adminUser.password, undefined);
  });

  test("login validation rejects missing password", async () => {
    const { response, body } = await request("/user/login", {
      method: "POST",
      body: JSON.stringify({ email: adminCredentials.email }),
    });

    assert.equal(response.status, 400);
    assert.equal(body.status, false);
    assert.match(body.message, /email и пароль/i);
  });

  test("project list is available for authenticated admin", async () => {
    const { response, body } = await request("/project");

    assert.equal(response.status, 200);
    assert.equal(body.status, true);
    assert.ok(Array.isArray(body.projects));

    if (body.projects.length) {
      assert.ok(body.projects[0].metrics);
      assert.equal(typeof body.projects[0].metrics.totalTasks, "number");
      assert.equal(typeof body.projects[0].metrics.completionPercent, "number");
    }
  });

  test("project validation rejects invalid id and status", async () => {
    const invalidId = await request("/project/not-id");
    assert.equal(invalidId.response.status, 400);
    assert.equal(invalidId.body.message, "Некорректный идентификатор проекта");

    const invalidStatus = await request("/project?status=bad");
    assert.equal(invalidStatus.response.status, 400);
    assert.equal(invalidStatus.body.message, "Некорректный статус проекта");
  });

  test("task list is available for authenticated admin", async () => {
    const { response, body } = await request("/task");

    assert.equal(response.status, 200);
    assert.equal(body.status, true);
    assert.ok(Array.isArray(body.tasks));
  });

  test("task validation rejects invalid stage and empty title", async () => {
    const stageResult = await request(
      "/task/change-stage/000000000000000000000000",
      {
        method: "PUT",
        body: JSON.stringify({ stage: "blocked" }),
      }
    );

    assert.equal(stageResult.response.status, 400);
    assert.equal(stageResult.body.message, "Некорректный этап задачи");

    const createResult = await request("/task/create", {
      method: "POST",
      body: JSON.stringify({
        title: "",
        team: [adminUser._id],
      }),
    });

    assert.equal(createResult.response.status, 400);
    assert.equal(createResult.body.message, "Укажите название задачи");
  });

  test("notification validation rejects invalid notification id", async () => {
    const { response, body } = await request("/user/read-noti?id=bad", {
      method: "PUT",
    });

    assert.equal(response.status, 400);
    assert.equal(body.message, "Некорректный идентификатор уведомления");
  });
});
