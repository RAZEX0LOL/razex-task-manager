import assert from "node:assert/strict";
import test from "node:test";
import { materializeProtocol, transcriptFragments } from "../utils/meetingProtocol.js";
import { resolveRecording } from "../utils/meetingWorker.js";

const text = "Первый вопрос закрыт. Договорились подготовить отчёт.";
const fragments = transcriptFragments(text);
const empty = { summary: "Итоги", decisions: [], questions: [], risks: [], tasks: [] };
test("protocol stores original evidence and discards unquoted assignees and dates", () => {
  const task = { fragment: 2, title: "Подготовить отчёт", assignee: "Алексей", dueDate: "2026-12-10" };
  const result = materializeProtocol({ ...empty, tasks: [task] }, fragments).tasks[0];
  assert.deepEqual(result, { title: task.title, source: "Договорились подготовить отчёт.", assignee: "", dueDate: "" });
});
test("protocol rejects invented fragments, invalid structure and accepts no tasks", () => {
  assert.throws(() => materializeProtocol({ ...empty, risks: [{ text: "Риск", fragment: 99 }] }, fragments), /отсутствующий/);
  assert.throws(() => materializeProtocol({ summary: "Итоги" }, fragments), /формат/);
  assert.deepEqual(materializeProtocol(empty, []), empty);
});
test("quoted placeholders do not become assignments or deadlines", () => {
  const source = "Исполнители и срок пока не определены.";
  const tasks = [{ title: "Подготовить отчёт", fragment: 1, assignee: "Исполнители", dueDate: "пока не определены" }];
  const [task] = materializeProtocol({ ...empty, tasks }, [source], ["Ирина Смирнова"]).tasks;
  assert.equal(task.assignee, "");
  assert.equal(task.dueDate, "");
});
test("keeps a unique quoted name and deadline but omits an ambiguous first name", () => {
  const source = "Ирина подготовит отчёт до пятницы.";
  const draft = { ...empty, tasks: [{ title: "Отчёт", fragment: 1, assignee: "Ирина", dueDate: "до пятницы" }] };
  const [task] = materializeProtocol(draft, [source], ["Ирина Смирнова"]).tasks;
  assert.equal(task.assignee, "Ирина");
  assert.equal(task.dueDate, "до пятницы");
  assert.equal(materializeProtocol(draft, [source], ["Ирина Смирнова", "Ирина Волкова"]).tasks[0].assignee, "");
});
test("long unpunctuated speech still produces bounded verbatim citations", () => {
  const long = "обсуждение ".repeat(500);
  const parts = transcriptFragments(long);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((part) => part.length <= 951 && long.includes(part)));
});
test("a Whisper line wrap does not cut an action in half or change the cited words", () => {
  const action = "Договорились подготовить\r\n отчёт.";
  assert.deepEqual(transcriptFragments(`Первый вопрос закрыт. ${action}\n\nНовая тема`),
    ["Первый вопрос закрыт.", action, "Новая тема"]);
});
test("recording waits for a nonempty file but never hangs forever", async () => {
  const meeting = { _id: "123456789012345678901234", endedAt: new Date(0), recording: { egressId: "test" } };
  const state = async () => "ready";
  assert.equal(await resolveRecording(meeting, { state, fileStat: async () => ({ size: 0 }), now: 1000 }), "waiting");
  assert.equal(await resolveRecording(meeting, { state, fileStat: async () => ({ size: 1 }), now: 1000 }), "ready");
  assert.equal(await resolveRecording(meeting, { state, fileStat: async () => { throw Error("ENOENT"); }, now: 300000 }), "failed");
  assert.equal(await resolveRecording(meeting, { state: async () => "failed", now: 1000 }), "failed");
});
