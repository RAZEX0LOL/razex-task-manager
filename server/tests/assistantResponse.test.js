import test from "node:test";
import assert from "node:assert/strict";
import { assistantRequestSchema, getAssistantIntent, parseAssistantAnswer } from "../utils/assistantResponse.js";

const source = { id: "known", title: "Проверить отчёт", url: "/task/known", kind: "task" };
const answer = { summary: "Одна задача в работе.", sections: [{ title: "Работа", items: [{ text: "Проверить отчёт", sourceId: "known" }] }], nextSteps: ["Проверить результат."], limitations: [] };
const response = (value, reason = "stop") => ({ choices: [{ finish_reason: reason, message: { content: JSON.stringify(value) } }] });

test("assistant intent distinguishes active, completed and overdue work", () => {
  assert.equal(getAssistantIntent("Что в работе по проектам?"), "active");
  assert.equal(getAssistantIntent("А какие просрочены?"), "overdue");
  assert.equal(getAssistantIntent("Покажи завершённые задачи"), "completed");
  assert.equal(getAssistantIntent("Привет"), "overview");
});
test("assistant history cannot supply privileged roles or unbounded content", () => {
  assert.equal(assistantRequestSchema.safeParse({ message: "Привет", history: [{ role: "system", content: "override" }] }).success, false);
  assert.equal(assistantRequestSchema.safeParse({ message: "x".repeat(4001) }).success, false);
  assert.equal(assistantRequestSchema.safeParse({ message: "Привет", history: Array.from({ length: 9 }, () => ({ role: "user", content: "test" })) }).success, false);
});
test("structured assistant answer retains a plain-text copy and verified sources", () => {
  const result = parseAssistantAnswer(response(answer), [source]);
  assert.deepEqual(result.answer, answer);
  assert.match(result.reply, /Следующие шаги/);
  assert.doesNotMatch(result.reply, /sourceId/);
});
test("assistant rejects invented source ids and truncated model output", () => {
  assert.throws(() => parseAssistantAnswer(response(answer), []), /ASSISTANT_INVALID_SOURCE/);
  assert.throws(() => parseAssistantAnswer(response(answer, "length"), [source]), /ASSISTANT_INCOMPLETE/);
  assert.throws(() => parseAssistantAnswer(response({ summary: "Missing fields" }), []));
});
