import assert from "node:assert/strict";
import test from "node:test";
import OpenAI from "openai";
import { getAssistantConnectionError } from "../utils/openaiClient.js";

test("SDK timeout with generic Error name returns a timeout response", () => {
  const error = new OpenAI.APIConnectionTimeoutError();
  assert.equal(error.name, "Error");
  const response = getAssistantConnectionError(error);
  assert.equal(response.status, 504);
  assert.match(response.error, /45 секунд/);
});

test("connection failures return an actionable response without internal details", () => {
  const error = new OpenAI.APIConnectionError({ message: "private upstream details" });
  const response = getAssistantConnectionError(error);
  assert.equal(response.status, 503);
  assert.match(response.error, /соединиться/);
  assert.doesNotMatch(response.error, /private/);
});

test("unrelated failures are not misclassified as connection failures", () => {
  assert.equal(getAssistantConnectionError(new Error("Дневной лимит AI исчерпан")), null);
});
