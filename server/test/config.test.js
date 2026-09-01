import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getServerConfig, parseAllowedOrigins } from "../config.js";

describe("parseAllowedOrigins", () => {
  test("uses the local client by default", () => {
    assert.deepEqual(parseAllowedOrigins(), ["http://localhost:3000"]);
  });

  test("normalizes, deduplicates and filters origins", () => {
    assert.deepEqual(
      parseAllowedOrigins(
        " https://app.example.com, http://localhost:3000, https://app.example.com "
      ),
      ["https://app.example.com", "http://localhost:3000"]
    );
  });
});

describe("getServerConfig", () => {
  test("returns validated runtime configuration", () => {
    assert.deepEqual(
      getServerConfig({
        MONGODB_URI: "mongodb://localhost/tasks",
        JWT_SECRET: "test-secret",
        PORT: "9000",
        CLIENT_ORIGINS: "https://tasks.example.com",
      }),
      {
        allowedOrigins: ["https://tasks.example.com"],
        mongodbUri: "mongodb://localhost/tasks",
        port: 9000,
      }
    );
  });

  test("rejects missing secrets and invalid ports", () => {
    assert.throws(() => getServerConfig({}), /MONGODB_URI, JWT_SECRET/);
    assert.throws(
      () =>
        getServerConfig({
          MONGODB_URI: "mongodb://localhost/tasks",
          JWT_SECRET: "test-secret",
          PORT: "invalid",
        }),
      /PORT must be an integer/
    );
  });
});
