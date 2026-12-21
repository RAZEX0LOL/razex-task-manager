import "dotenv/config";
import mongoose from "mongoose";
import { createHash, randomBytes } from "node:crypto";
import { appendFile, chmod } from "node:fs/promises";
import { pathToFileURL, fileURLToPath } from "node:url";
import User from "../models/userModel.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import Notice from "../models/notis.js";
import AuditLog from "../models/auditLogModel.js";
import { KnowledgeDocument, ChangeRequest, ProjectTemplate } from "../models/workspaceModel.js";
import { Requirement, CustomerReport } from "../models/governanceModel.js";
import { TeamGoal } from "../models/meetingModel.js";

const NAMESPACE = "task-manager-showcase-v1";
export const demoId = (kind, key) => new mongoose.Types.ObjectId(createHash("sha256").update(`${NAMESPACE}:${kind}:${key}`).digest("hex").slice(0, 24));
const day = (anchor, offset) => new Date(anchor.getTime() + offset * 86400000);
const dateText = (date) => date.toISOString().slice(0, 10);
const projectSpecs = [
  ["SHOP", "Интернет-магазин электроники", "active", "каталог товаров", "корзина", "оплата", "доставка", "личный кабинет"],
  ["HR", "Корпоративный HR-портал", "active", "профиль сотрудника", "отпуска", "адаптация", "обучение", "интеграция с 1С"],
  ["CRM", "CRM для сервисной компании", "active", "клиентская база", "воронка продаж", "коммерческие предложения", "договоры", "уведомления"],
  ["WARE", "Управление складом и доставкой", "active", "остатки", "приёмка товара", "маршруты", "инвентаризация", "штрихкоды"],
  ["LEARN", "Образовательная платформа", "active", "каталог курсов", "видеоуроки", "тестирование", "сертификаты", "кабинет преподавателя"],
  ["MOBILE", "Мобильный кабинет заказчика", "active", "авторизация", "push-уведомления", "список заказов", "чат поддержки", "офлайн-режим"],
  ["DATA", "Витрина управленческой отчётности", "planning", "сбор данных", "дашборд", "фильтры", "экспорт", "контроль качества данных"],
  ["HELP", "Система обработки обращений", "on hold", "регистрация заявок", "SLA", "база знаний", "маршрутизация", "отчётность"],
  ["SITE", "Корпоративный сайт", "completed", "главная страница", "новости", "каталог услуг", "обратная связь", "поиск"],
  ["SYNC", "Интеграция корпоративных систем", "active", "обмен с 1С", "очередь событий", "повтор доставки", "аудит", "мониторинг"],
  ["MEET", "Встречи и интеллектуальные протоколы", "planning", "комнаты встреч", "запись звонка", "распознавание речи", "протокол", "задачи из встречи"],
  ["ARCH", "Архив внедрения системы заявок", "archived", "импорт данных", "формы", "права доступа", "миграция", "приёмка"],
];
const phases = [
  ["Согласовать требования", "Согласовать ожидаемый результат, ограничения и критерии приёмки"],
  ["Подготовить прототип", "Подготовить прототип и согласовать состояния интерфейса"],
  ["Реализовать API", "Реализовать API с валидацией входных данных и проверкой доступа"],
  ["Разработать интерфейс", "Реализовать основной сценарий и обработку ошибок"],
  ["Добавить проверки", "Проверить позитивные и негативные сценарии"],
  ["Проверить доступность", "Проверить клавиатурную навигацию и мобильную ширину"],
  ["Подготовить документацию", "Описать настройки, ограничения и порядок приёмки"],
  ["Провести приёмку", "Провести приёмку результата по согласованным критериям"],
];
const firstNames = ["Алексей", "Мария", "Дмитрий", "Анна", "Илья", "Елена", "Артём", "Ольга", "Максим", "Дарья", "Никита", "Полина", "Сергей", "Виктория", "Андрей", "Алина", "Михаил", "Софья", "Кирилл", "Екатерина", "Роман", "Юлия", "Денис", "Ксения"];
const lastNames = ["Соколов", "Орлова", "Волков", "Морозова", "Кузнецов", "Лебедева", "Новиков", "Павлова", "Козлов", "Смирнова", "Егоров", "Попова", "Васильев", "Фёдорова", "Семёнов", "Белова", "Николаев", "Зайцева", "Петров", "Соловьёва", "Михайлов", "Андреева", "Макаров", "Иванова"];
const specialties = [
  ["Frontend-разработчик", ["React", "TypeScript", "UI", "Accessibility"]],
  ["Backend-разработчик", ["Node.js", "API", "MongoDB", "Integration"]],
  ["Инженер по тестированию", ["QA", "Testing", "Regression", "Acceptance"]],
  ["UX/UI-дизайнер", ["Figma", "UX", "Prototyping", "Design System"]],
  ["Системный аналитик", ["Business Analysis", "Requirements", "Documentation", "SQL"]],
  ["DevOps-инженер", ["Docker", "Linux", "CI/CD", "Monitoring"]],
];

export const populateShowcase = async ({ owner, password, anchor }) => {
  if (!owner?.isActive || !(owner.isAdmin || owner.systemRole === "admin")) throw new Error("An active administrator is required");
  if (!password || password.length < 16 || !Number.isFinite(anchor.getTime())) throw new Error("Invalid showcase configuration");
  const created = {}, existing = {};
  const ensure = async (Model, key, payload) => {
    const id = demoId(Model.modelName, key);
    const previous = await Model.findById(id);
    if (previous) { existing[Model.modelName] = (existing[Model.modelName] || 0) + 1; return previous; }
    let result;
    try { result = await Model.create({ _id: id, ...payload }); }
    catch (error) { if (error.code !== 11000) throw error; result = await Model.findById(id); if (!result) throw error; }
    created[Model.modelName] = (created[Model.modelName] || 0) + 1;
    return result;
  };
  const managers = [], employees = [], clients = [];
  for (let index = 0; index < 34; index++) {
    const manager = index < 4, client = index >= 28;
    const number = manager ? index + 1 : client ? index - 27 : index - 3;
    const systemRole = manager ? "manager" : client ? "client" : "employee";
    const specialty = specialties[(index - 4 + 24) % specialties.length];
    const title = manager ? "Руководитель проекта" : client ? "Представитель заказчика" : specialty[0];
    const user = await ensure(User, `user-${index}`, {
      name: `${firstNames[index % 24]} ${lastNames[index % 24]} (демо${index >= 24 ? ` ${index + 1}` : ""})`,
      email: `showcase.${systemRole}${String(number).padStart(2, "0")}@example.test`,
      password, title, role: title, systemRole, isAdmin: false, isActive: true,
      capacity: 4 + index % 5, weeklyCapacityHours: index % 7 === 0 ? 24 : 40,
      skills: (manager ? ["Planning", "Project Management", "Communication"] : client ? ["Business Review", "Acceptance"] : specialty[1]).map((name, skill) => ({ name, level: ["middle", "senior", "expert"][(index + skill) % 3] })),
      timeOff: !manager && !client && index % 8 === 0 ? [{ start: day(anchor, 4), end: day(anchor, 9) }] : [],
    });
    (manager ? managers : client ? clients : employees).push(user);
  }
  const ids = [];
  for (let p = 0; p < projectSpecs.length; p++) {
    const [code, name, status, ...modules] = projectSpecs[p];
    const manager = managers[p % managers.length], client = clients[p % clients.length];
    const team = Array.from({ length: 6 }, (_, n) => employees[(p * 2 + n) % employees.length]);
    const members = [owner._id, manager._id, ...team.map((user) => user._id)];
    const completeProject = ["completed", "archived"].includes(status);
    const taskIds = Array.from({ length: 40 }, (_, index) => demoId("Task", `project-${p}-task-${index}`));
    const completeCount = completeProject ? 40 : status === "planning" ? 0 : status === "on hold" ? 12 : 18;
    const activeCount = completeProject || status === "planning" ? 0 : status === "on hold" ? 8 : 12;
    const project = await ensure(Project, `project-${p}`, {
      code: `SHOWCASE-${code}`, name: `ДЕМО · ${name}`, status, owner: owner._id, manager: manager._id, members, clients: [client._id],
      description: `Синтетический проект для демонстрации интерфейса, распределения нагрузки, приёмки и аналитики. Все люди, переписка и результаты в этом наборе являются тестовыми. Направления: ${modules.join(", ")}.`,
      startDate: day(anchor, -95 + p), endDate: day(anchor, completeProject ? -5 : status === "on hold" ? -2 : 30 + p * 3), budget: 350000 + p * 175000, slaDays: [3, 5, 7, 10][p % 4],
      isArchived: status === "archived", aiSettings: { enabled: false, dailyLimit: 20 },
      milestones: [
        { title: "Аналитика и проектирование", status: status === "planning" ? "planned" : "completed", dueDate: day(anchor, -45), completedAt: status === "planning" ? undefined : day(anchor, -46), order: 0 },
        { title: "Разработка и интеграция", status: completeProject ? "completed" : status === "planning" ? "planned" : status === "on hold" ? "blocked" : "in progress", dueDate: day(anchor, completeProject ? -20 : 14), completedAt: completeProject ? day(anchor, -22) : undefined, order: 1 },
        { title: "Приёмка и запуск", status: completeProject ? "completed" : "planned", dueDate: day(anchor, completeProject ? -5 : 35), completedAt: completeProject ? day(anchor, -6) : undefined, order: 2 },
      ],
      plan: taskIds.map((task, index) => ({ task, dependencies: index === 0 ? [] : index < completeCount ? [taskIds[index - 1]] : index % 6 === 0 && index > completeCount + activeCount ? [taskIds[completeCount]] : completeCount ? [taskIds[index % completeCount]] : [], criteria: "Основной сценарий работает; права доступа проверены; замечания приёмки устранены.", earliestStart: day(anchor, -60 + index) })),
      createdAt: day(anchor, -100 + p), updatedAt: day(anchor, -p % 5),
    });
    ids.push(project._id);
    await ensure(TeamGoal, `goals-${p}`, { project: project._id, onTimePercent: 85 + p % 4 * 3, completionCount: 15 + p % 5 * 5, updatedBy: manager._id });
    const tasks = [];
    for (let index = 0; index < 40; index++) {
      const completed = index < completeCount;
      const stage = completed ? "completed" : index < completeCount + activeCount ? "in progress" : "todo";
      const completedAt = completed ? day(anchor, -Math.max(1, 70 - Math.floor(index * (completeProject ? 1.6 : 3.8)) - p % 4)) : undefined;
      const createdAt = completed ? day(completedAt, -8 - index % 9) : day(anchor, -25 + index % 15);
      const dueDate = completed ? day(completedAt, index % 4 === 0 ? -2 : 2) : index % 7 === 0 ? undefined : day(anchor, index % 5 === 0 ? -3 - index % 8 : 2 + index % 21);
      const person = team[index % team.length];
      const estimate = [2, 4, 8, 12, 16, 24][index % 6];
      const approved = completed && index % 5 !== 0;
      const rework = stage === "in progress" && index % 4 === 0;
      const title = `${phases[index % phases.length][0]}: ${modules[Math.floor(index / phases.length)]}`;
      const task = await ensure(Task, `project-${p}-task-${index}`, {
        sourceKey: `${NAMESPACE}:${p}:${index}`, title,
        description: `${phases[index % phases.length][1]} для модуля «${modules[Math.floor(index / phases.length)]}».
Ожидаемый результат: проверяемый рабочий сценарий с обработкой ошибок и сохранением данных.
Критерии: нет доступа к чужим проектам; интерфейс работает на телефоне; выполнены проверки основного сценария.
Тестовые данные для демонстрации; внешние файлы и реальные персональные данные не используются.`,
        project: project._id, team: index % 9 === 0 ? [person._id, team[(index + 1) % team.length]._id] : [person._id], createdBy: manager._id,
        priority: ["high", "medium", "normal", "normal", "low"][index % 5], stage, dueDate, completedAt,
        estimateHours: estimate, spentHours: completed ? Math.round(estimate * [0.75, 1, 1.25, 1.5][index % 4] * 10) / 10 : stage === "in progress" ? Math.round(estimate * 0.4 * 10) / 10 : 0,
        subTasks: [{ title: "Уточнить критерии", isCompleted: stage !== "todo", tag: "Подготовка" }, { title: "Реализовать основной сценарий", isCompleted: completed, tag: "Разработка" }, { title: "Проверить результат", isCompleted: completed, tag: "Проверка" }],
        clientReview: completed ? { status: approved ? "approved" : "pending", note: approved ? "Демонстрационная приёмка: результат соответствует критериям." : "Тестовый результат ожидает проверки заказчиком.", requestedBy: manager._id, requestedAt: completedAt, reviewedBy: approved ? client._id : undefined, reviewedAt: approved ? day(completedAt, 1) : undefined } : rework ? { status: "changes requested", note: "Тестовое замечание: добавить пустое состояние и пояснение ошибки.", requestedBy: manager._id, requestedAt: day(anchor, -6), reviewedBy: client._id, reviewedAt: day(anchor, -5) } : { status: "not requested" },
        activities: [
          { type: "assigned", activity: "Демонстрационная задача добавлена в план проекта.", by: manager._id, date: createdAt },
          ...(stage !== "todo" ? [{ type: "started", activity: "Начато выполнение по согласованным критериям.", by: person._id, date: day(createdAt, 1) }] : []),
          { type: "commented", activity: "Для приёмки проверяем основной сценарий, ограничения доступа и мобильную версию.", by: manager._id, date: day(createdAt, 2) },
          ...(completed ? [{ type: "completed", activity: "Тестовый результат подготовлен и передан на приёмку.", by: person._id, date: completedAt }] : []),
        ], createdAt, updatedAt: completedAt || day(anchor, -index % 5),
      });
      tasks.push(task);
      if (index % 5 === 0) await ensure(AuditLog, `task-audit-${p}-${index}`, { entityType: "task", entity: task._id, project: project._id, task: task._id, actor: manager._id, action: "task.created", message: `ДЕМО: создана задача «${title}».`, createdAt, updatedAt: createdAt });
    }
    for (let n = 0; n < 3; n++) await ensure(KnowledgeDocument, `document-${p}-${n}`, {
      project: project._id, title: ["Требования и границы проекта", "Критерии приёмки", "Порядок взаимодействия с заказчиком"][n],
      content: `ДЕМО-ДОКУМЕНТ. Проект: ${name}.
Цель: согласованное внедрение модулей ${modules.join(", ")}.
Руководитель: ${manager.name}.
Критерии приёмки: согласованный основной сценарий; обработка ошибок; проверка прав доступа; работа на мобильном экране.
Согласование изменений: описать причину, влияние на сроки и трудоёмкость; получить решение заказчика до реализации.
Приёмка: исполнитель передаёт результат; заказчик подтверждает или фиксирует конкретное замечание.
Все сведения синтетические, документ предназначен для демонстрации функций системы.`, visibility: n === 0 ? "team" : "project", allowAI: false, createdBy: manager._id, updatedBy: manager._id,
    });
    for (let n = 0; n < 2; n++) {
      await ensure(ChangeRequest, `change-${p}-${n}`, { project: project._id, title: n ? "ДЕМО: добавить фильтрацию и экспорт" : "ДЕМО: уточнить сценарий уведомлений", description: "Синтетический запрос заказчика для проверки оценки, согласования и истории изменений.", createdBy: client._id, status: n ? "proposed" : "assessed", assessment: n ? undefined : { note: "Потребуются доработка API, интерфейса и регрессионные проверки.", hours: 12, budgetDelta: 24000, daysDelta: 2 }, assessedBy: n ? undefined : manager._id });
      await ensure(Requirement, `requirement-${p}-${n}`, { project: project._id, actor: manager._id, title: `ДЕМО: ${n ? "Экспорт результатов" : "Разграничение доступа"}`, content: n ? "Экспорт должен учитывать фильтры и содержать только доступные пользователю данные." : "Участник видит только проекты, к которым имеет доступ; недоступные объекты не раскрываются через API.", taskIds: tasks.slice(n * 2, n * 2 + 2).map((task) => task._id), status: "pending", dueAt: day(anchor, 7 + n) });
    }
    await ensure(ProjectTemplate, `template-${p}`, { project: project._id, name: "ДЕМО: типовой цикл разработки", createdBy: manager._id, items: phases.slice(0, 5).map(([title, description]) => ({ title, description, estimateHours: 8, criteria: "Основной сценарий и права доступа проверены." })) });
    await ensure(CustomerReport, `report-${p}`, { project: project._id, actor: manager._id, start: day(anchor, -14), end: day(anchor, -1), body: `ДЕМОНСТРАЦИОННЫЙ ОТЧЁТ. Проект «${name}».
Текущая учебная выборка: завершено ${completeCount}, в работе ${activeCount}, к выполнению ${40 - completeCount - activeCount} задач.
Это снимок сгенерированного набора, а не доказательство событий за отчётный период.
Следующий шаг: согласовать требования и проверить результаты по критериям приёмки.`, mode: "manual", status: "draft", sources: [] });
    for (let kind = 0; kind < 2; kind++) {
      const participants = kind ? [owner._id, manager._id, client._id] : members;
      const conversationId = demoId("Conversation", `conversation-${p}-${kind}`);
      const texts = [
        `ДЕМО-БЕСЕДА проекта «${name}». Переписка синтетическая и предназначена для проверки интерфейса.`,
        `Предлагаю начать с модуля «${modules[0]}» и подтвердить критерии результата.`,
        "Сначала проверим разграничение доступа и обработку ошибок.",
        "Нужно отдельно проверить мобильную версию и пустые состояния.",
        `Для первого этапа используем тестовые данные модуля «${modules[1]}».`,
        "Добавим проверку недоступного проекта и отсутствия обязательных полей.",
        "Оценку трудоёмкости уточним после согласования требований.",
        "Предлагаю вынести замечания приёмки в отдельные задачи.",
        "В демонстрации покажем плановые и фактические часы отдельно.",
        "Результат принимаем только по конкретным критериям, без автоматического согласования.",
        "Подготовим краткий отчёт со ссылками на доступные задачи.",
        "Осталось согласовать список участников следующей встречи.",
        "Проверим, что повторное действие не создаёт дубликатов.",
        "Добавим понятное сообщение при временной недоступности сервиса.",
        "Запись разговора включаем только после подтверждения участников.",
        "После встречи сначала проверим протокол, затем подтвердим предложенные задачи.",
        "Для тестирования достаточно короткого разговора с одним решением и одной задачей.",
        "Неизвестные сроки и исполнителей в протоколе оставляем для уточнения.",
        "В отчёт добавим ограничения данных и фактический статус результата.",
        "Демонстрационный сценарий готов к проверке в интерфейсе.",
      ];
      const lastDate = day(anchor, -1);
      await ensure(Conversation, `conversation-${p}-${kind}`, { title: `ДЕМО · ${code} · ${kind ? "Согласование с заказчиком" : "Команда проекта"}`, type: "group", participants, createdBy: manager._id, lastMessage: { text: texts.at(-1), sender: manager._id, createdAt: lastDate }, createdAt: day(anchor, -10), updatedAt: lastDate });
      for (let m = 0; m < texts.length; m++) await ensure(Message, `message-${p}-${kind}-${m}`, { conversation: conversationId, sender: participants[m % participants.length], text: texts[m], readBy: participants, createdAt: new Date(lastDate.getTime() - (texts.length - m - 1) * 30 * 60000), updatedAt: lastDate });
    }
    const selectedTask = tasks[completeCount < 40 ? completeCount : 0];
    await ensure(Notice, `notice-${p}`, { sourceKey: `${NAMESPACE}:notice:${p}`, team: [owner._id, manager._id], task: selectedTask._id, notiType: "alert", text: `ДЕМО: проект «${name}» готов для проверки задач, приёмки и аналитики.`, isRead: [owner._id] });
  }
  return { created, existing, projectIds: ids.map(String), anchorDate: dateText(anchor) };
};

const main = async () => {
  if (!process.env.MONGODB_URI || process.env.NODE_ENV === "production") throw new Error("Use a configured non-production database for demo data");
  await mongoose.connect(process.env.MONGODB_URI);
  const owner = await User.findOne({ isActive: true, $or: [{ isAdmin: true }, { systemRole: "admin" }] }).sort({ createdAt: 1 });
  if (!owner) throw new Error("Create an administrator before seeding demo data");
  const envPath = fileURLToPath(new URL("../.env", import.meta.url));
  const password = process.env.DEMO_BULK_PASSWORD || randomBytes(24).toString("base64url");
  const anchorText = process.env.DEMO_BULK_ANCHOR_DATE || new Date().toISOString().slice(0, 10);
  const additions = [];
  if (!process.env.DEMO_BULK_PASSWORD) additions.push(`DEMO_BULK_PASSWORD=${password}`);
  if (!process.env.DEMO_BULK_ANCHOR_DATE) additions.push(`DEMO_BULK_ANCHOR_DATE=${anchorText}`);
  if (additions.length) await appendFile(envPath, `\n${additions.join("\n")}\n`, { mode: 0o600 });
  await chmod(envPath, 0o600);
  const result = await populateShowcase({ owner, password, anchor: new Date(`${anchorText}T00:00:00Z`) });
  console.log(JSON.stringify({ ...result, credentials: "New demo users share DEMO_BULK_PASSWORD stored in server/.env; existing accounts were preserved" }, null, 2));
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(); }
  catch (error) { console.error("Showcase seed failed:", error.code || error.name); process.exitCode = 1; }
  finally { await mongoose.disconnect(); }
}
