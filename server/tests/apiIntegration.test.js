import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import mongoose from "mongoose";
import AuditLog from "../models/auditLogModel.js";
import Conversation from "../models/conversationModel.js";
import Message from "../models/messageModel.js";
import Notice from "../models/notis.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";
import { parseRiskAnalysisContent } from "../controllers/projectController.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret";

const testMongoUri =
  process.env.TEST_MONGODB_URI ||
  process.env.MONGODB_TEST_URI ||
  "mongodb://127.0.0.1:27017/task_manager_test";

const assertSafeTestDatabase = (uri) => {
  if (!/test/i.test(uri)) {
    throw new Error(
      "Refusing to run integration tests against a database URI without 'test' in its name"
    );
  }
};

let server;
let apiBaseUrl;
let realtimeBaseUrl;
let fixtures;
const cookies = new Map();

// Собирает события сокета, чтобы тест мог дождаться нужного типа.
const openRealtimeClient = async (cookieHeader) => {
  const { default: WebSocket } = await import("ws");
  const socket = new WebSocket(realtimeBaseUrl, { headers: { Cookie: cookieHeader } });
  const received = [];
  const waiters = [];

  socket.on("message", (raw) => {
    const event = JSON.parse(raw.toString());

    received.push(event);
    waiters
      .filter((waiter) => waiter.type === event.type)
      .forEach((waiter) => waiter.resolve(event));
  });

  await new Promise((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  });

  return {
    received,
    clear: () => {
      received.length = 0;
    },
    close: () => socket.close(),
    // Событие могло прийти до того, как его начали ждать.
    waitFor: (type, timeoutMs = 3000) => {
      const alreadyReceived = received.find((event) => event.type === type);

      if (alreadyReceived) return Promise.resolve(alreadyReceived);

      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Событие ${type} не пришло за ${timeoutMs} мс`)),
          timeoutMs
        );

        waiters.push({
          type,
          resolve: (event) => {
            clearTimeout(timer);
            resolve(event);
          },
        });
      });
    },
  };
};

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
  // rawBody уходит как есть (FormData сама проставит Content-Type с boundary).
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.cookie ? { Cookie: options.cookie } : {}),
    ...options.headers,
  };

  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: options.method || "GET",
    body: options.rawBody ?? (options.body ? JSON.stringify(options.body) : undefined),
    headers,
    signal: AbortSignal.timeout(10000),
  });

  return {
    response,
    body: await readResponseBody(response),
  };
};

const loginAs = async (email, password = "password123") => {
  const { response, body } = await request("/user/login", {
    method: "POST",
    body: { email, password },
  });

  assert.equal(response.status, 200, JSON.stringify(body));

  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie, "Login response must set auth cookie");

  const cookie = setCookie.split(";")[0];
  cookies.set(email, cookie);

  return { cookie, user: body };
};

const seedUser = (overrides) =>
  User.create({
    name: overrides.name,
    email: overrides.email,
    password: "password123",
    title: overrides.title || overrides.role,
    role: overrides.role,
    skills: (overrides.skills || []).map((name) => ({ name })),
    capacity: overrides.capacity || 5,
    systemRole: overrides.systemRole,
    isAdmin: overrides.systemRole === "admin",
    isActive: true,
  });

const seedDatabase = async () => {
  const [admin, manager, employee, client, outsider, deliveryLead] =
    await Promise.all([
      seedUser({
        name: "Admin User",
        email: "admin.integration@example.com",
        role: "Admin",
        systemRole: "admin",
      }),
      seedUser({
        name: "Manager User",
        email: "manager.integration@example.com",
        role: "Backend",
        skills: ["Node.js", "API", "MongoDB"],
        title: "Project Manager",
        systemRole: "manager",
      }),
      seedUser({
        name: "Employee User",
        email: "employee.integration@example.com",
        role: "Frontend",
        capacity: 8,
        skills: ["React", "UI", "CSS"],
        title: "Frontend Developer",
        systemRole: "employee",
      }),
      seedUser({
        name: "Client User",
        email: "client.integration@example.com",
        role: "Client",
        title: "Customer",
        systemRole: "client",
      }),
      seedUser({
        name: "Outside User",
        email: "outside.integration@example.com",
        role: "QA",
        skills: ["Testing", "Regression"],
        title: "QA Engineer",
        systemRole: "employee",
      }),
      seedUser({
        name: "Delivery Lead",
        email: "delivery.integration@example.com",
        role: "Delivery",
        skills: ["Planning", "Risk", "Stakeholders"],
        title: "Delivery Lead",
        systemRole: "manager",
      }),
    ]);

  const project = await Project.create({
    name: "Integration Project",
    code: "ITEST",
    description: "Project created by integration fixture",
    status: "active",
    owner: admin._id,
    manager: manager._id,
    members: [admin._id, manager._id, employee._id],
    clients: [client._id],
    budget: 50000,
  });

  const task = await Task.create({
    title: "Integration Task",
    description: "Task created by integration fixture",
    team: [employee._id],
    project: project._id,
    stage: "todo",
    priority: "high",
    dueDate: new Date("2026-06-10"),
    activities: [
      {
        type: "assigned",
        activity: "Initial assignment",
        by: admin._id,
      },
    ],
  });

  await Notice.create({
    team: [employee._id],
    text: "Integration notice",
    task: task._id,
  });

  return { admin, manager, employee, client, outsider, deliveryLead, project, task };
};

describe("API integration tests with isolated database", () => {
  before(async () => {
    assertSafeTestDatabase(testMongoUri);
    await mongoose.connect(testMongoUri);
    await mongoose.connection.dropDatabase();
    fixtures = await seedDatabase();

    const { default: createApp } = await import("../app.js");
    const app = createApp();

    server = await new Promise((resolve) => {
      const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    });

    // Без этого сокет-события молча теряются, и регрессии в доставке
    // уведомлений тесты бы не заметили.
    const { initRealtime } = await import("../utils/realtime.js");
    initRealtime(server);

    const address = server.address();
    apiBaseUrl = `http://127.0.0.1:${address.port}/api`;
    realtimeBaseUrl = `ws://127.0.0.1:${address.port}/ws`;

    await Promise.all([
      loginAs(fixtures.admin.email),
      loginAs(fixtures.manager.email),
      loginAs(fixtures.employee.email),
      loginAs(fixtures.client.email),
      loginAs(fixtures.outsider.email),
      loginAs(fixtures.deliveryLead.email),
    ]);
  });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }

    if (mongoose.connection.readyState) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  test("admin can create a project with members, clients, dates and budget", async () => {
    const { response, body } = await request("/project", {
      method: "POST",
      cookie: cookies.get(fixtures.admin.email),
      body: {
        name: "Customer Portal",
        code: "CP",
        description: "External customer view",
        status: "planning",
        manager: fixtures.deliveryLead._id,
        members: [fixtures.employee._id],
        clients: [fixtures.client._id],
        startDate: "2026-06-01",
        endDate: "2026-08-01",
        budget: 125000,
      },
    });

    assert.equal(response.status, 201, JSON.stringify(body));
    assert.equal(body.status, true);
    assert.equal(body.project.name, "Customer Portal");
    assert.equal(body.project.code, "CP");
    assert.equal(body.project.budget, 125000);
    assert.equal(body.project.manager._id, fixtures.deliveryLead.id);
    assert.ok(body.project.members.some((user) => user._id === fixtures.deliveryLead.id));
    assert.ok(body.project.members.some((user) => user._id === fixtures.employee.id));
    assert.ok(body.project.clients.some((user) => user._id === fixtures.client.id));

    const deliveryLeadProjects = await request("/project", {
      cookie: cookies.get(fixtures.deliveryLead.email),
    });
    assert.equal(deliveryLeadProjects.response.status, 200);

    const deliveryLeadProjectIds = deliveryLeadProjects.body.projects.map(
      (item) => item._id
    );

    assert.ok(deliveryLeadProjectIds.includes(body.project._id));
    assert.ok(!deliveryLeadProjectIds.includes(fixtures.project.id));

    const outsiderProjects = await request("/project", {
      cookie: cookies.get(fixtures.outsider.email),
    });
    assert.equal(outsiderProjects.response.status, 200);

    const outsiderProjectIds = outsiderProjects.body.projects.map((item) => item._id);

    assert.ok(!outsiderProjectIds.includes(body.project._id));
    assert.ok(!outsiderProjectIds.includes(fixtures.project.id));
  });

  test("project validation rejects bad date range and negative budget", async () => {
    const dateResult = await request("/project", {
      method: "POST",
      cookie: cookies.get(fixtures.admin.email),
      body: {
        name: "Invalid Date Project",
        startDate: "2026-09-01",
        endDate: "2026-08-01",
      },
    });

    assert.equal(dateResult.response.status, 400);
    assert.equal(dateResult.body.message, "Дата начала не может быть позже даты завершения");

    const budgetResult = await request("/project", {
      method: "POST",
      cookie: cookies.get(fixtures.admin.email),
      body: {
        name: "Invalid Budget Project",
        budget: -1,
      },
    });

    assert.equal(budgetResult.response.status, 400);
    assert.equal(budgetResult.body.message, "Поле budget должно быть неотрицательным числом");
  });

  test("project access follows role and membership rules", async () => {
    const clientResult = await request(`/project/${fixtures.project.id}`, {
      cookie: cookies.get(fixtures.client.email),
    });

    assert.equal(clientResult.response.status, 200);
    assert.equal(clientResult.body.project._id, fixtures.project.id);

    const outsiderResult = await request(`/project/${fixtures.project.id}`, {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(outsiderResult.response.status, 403);

    const employeeUpdate = await request(`/project/${fixtures.project.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: { name: "Forbidden update" },
    });

    assert.equal(employeeUpdate.response.status, 403);
  });

  test("non-admin managers cannot assign another project head", async () => {
    const updateResult = await request(`/project/${fixtures.project.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: { manager: fixtures.deliveryLead._id },
    });

    assert.equal(updateResult.response.status, 403);

    const createResult = await request("/project", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        name: "Unauthorized handoff",
        manager: fixtures.deliveryLead._id,
      },
    });

    assert.equal(createResult.response.status, 403);
  });

  test("user profile returns skills, capacity and personal workload", async () => {
    const { response, body } = await request("/user/profile", {
      cookie: cookies.get(fixtures.employee.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(body.status, true);
    assert.equal(body.user.email, fixtures.employee.email);
    assert.equal(body.user.capacity, 8);
    assert.ok(Array.isArray(body.user.skills));
    assert.ok(body.user.skills.some((skill) => skill.name === "React"));
    assert.equal(body.profile.summary.totalTasks, 1);
    assert.equal(body.profile.summary.activeTasks, 1);
    assert.ok(Array.isArray(body.profile.tasks));
  });

  test("manager can inspect team member profile and status list is sanitized", async () => {
    const profileResult = await request(
      `/user/team/${fixtures.employee.id}/profile`,
      {
        cookie: cookies.get(fixtures.manager.email),
      }
    );

    assert.equal(profileResult.response.status, 200, JSON.stringify(profileResult.body));
    assert.equal(profileResult.body.user.email, fixtures.employee.email);
    assert.equal(profileResult.body.user.password, undefined);
    assert.equal(profileResult.body.profile.summary.activeTasks, 1);

    const statusResult = await request("/user/get-status", {
      cookie: cookies.get(fixtures.manager.email),
    });

    assert.equal(statusResult.response.status, 200, JSON.stringify(statusResult.body));
    assert.ok(Array.isArray(statusResult.body));
    assert.equal(statusResult.body[0].password, undefined);
    assert.ok(statusResult.body.some((item) => item._id === fixtures.employee.id));
  });

  test("admin can run employee AI analysis with heuristic fallback", async () => {
    const originalOpenAIKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const { response, body } = await request(
        `/user/team/${fixtures.employee.id}/ai-analysis`,
        {
          method: "POST",
          cookie: cookies.get(fixtures.admin.email),
        }
      );

      assert.equal(response.status, 200, JSON.stringify(body));
      assert.equal(body.status, true);
      assert.equal(body.analysis.source, "heuristic");
      assert.equal(typeof body.analysis.summary, "string");
      assert.ok(Array.isArray(body.analysis.strengths));
      assert.ok(Array.isArray(body.analysis.risks));
      assert.ok(Array.isArray(body.analysis.recommendations));
      assert.ok(Array.isArray(body.analysis.focusAreas));
    } finally {
      if (originalOpenAIKey) {
        process.env.OPENAI_API_KEY = originalOpenAIKey;
      }
    }
  });

  test("manager cannot run employee AI analysis", async () => {
    const { response } = await request(
      `/user/team/${fixtures.employee.id}/ai-analysis`,
      {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
      }
    );

    assert.equal(response.status, 401);
  });

  test("manager can update project milestones and portfolio exposes project health", async () => {
    const milestoneResult = await request(`/project/${fixtures.project.id}/milestones`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        milestones: [
          {
            title: "Prototype",
            status: "completed",
            dueDate: "2026-06-05",
          },
          {
            title: "Customer pilot",
            status: "in progress",
            dueDate: "2026-07-01",
          },
        ],
      },
    });

    assert.equal(milestoneResult.response.status, 200, JSON.stringify(milestoneResult.body));
    assert.equal(milestoneResult.body.project.milestones.length, 2);

    const audit = await request(`/project/${fixtures.project.id}/audit`, {
      cookie: cookies.get(fixtures.manager.email),
    });

    assert.equal(audit.response.status, 200);
    assert.ok(
      audit.body.audit.some((item) => item.action === "project.milestones.updated")
    );

    const portfolio = await request("/project/portfolio/summary", {
      cookie: cookies.get(fixtures.manager.email),
    });

    assert.equal(portfolio.response.status, 200, JSON.stringify(portfolio.body));
    assert.ok(Array.isArray(portfolio.body.projects));
    assert.ok(portfolio.body.summary.totalProjects >= 1);
    assert.ok(
      portfolio.body.projects.some(
        (project) =>
          project._id === fixtures.project.id &&
          project.portfolio.milestoneCounts.completed === 1
      )
    );

    const auditLog = await AuditLog.findOne({
      project: fixtures.project._id,
      action: "project.milestones.updated",
    });
    assert.ok(auditLog);
  });

  test("risk analysis parser extracts structured AI response", () => {
    const fallback = {
      summary: "Fallback summary",
      recommendations: ["Fallback recommendation"],
    };
    const parsed = parseRiskAnalysisContent(
      '```json\n{"summary":"Высокий риск по срокам","recommendations":["Пересмотреть дедлайн","Назначить ответственного"]}\n```',
      fallback
    );

    assert.equal(parsed.summary, "Высокий риск по срокам");
    assert.deepEqual(parsed.recommendations, [
      "Пересмотреть дедлайн",
      "Назначить ответственного",
    ]);
  });

  test("risk analysis endpoint returns structured fallback without OpenAI key", async () => {
    const originalOpenAIKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const { response, body } = await request(
        `/project/${fixtures.project.id}/risk-analysis`,
        {
          method: "POST",
          cookie: cookies.get(fixtures.manager.email),
        }
      );

      assert.equal(response.status, 200, JSON.stringify(body));
      assert.equal(body.status, true);
      assert.equal(body.analysis.source, "heuristic");
      assert.equal(typeof body.analysis.summary, "string");
      assert.ok(!body.analysis.summary.trim().startsWith("{"));
      assert.ok(Array.isArray(body.analysis.recommendations));
    } finally {
      if (originalOpenAIKey) {
        process.env.OPENAI_API_KEY = originalOpenAIKey;
      }
    }
  });

  test("manager receives explainable assignee recommendations for a task", async () => {
    const originalOpenAIKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const { response, body } = await request("/task/suggest", {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: {
          title: "Build React customer dashboard",
          description: "Create UI for customer portal with status widgets",
          priority: "medium",
          project: fixtures.project.id,
        },
      });

      assert.equal(response.status, 200, JSON.stringify(body));
      assert.equal(body.recommendedRole, "Frontend");
      assert.ok(body.assignmentAnalysis.reason);
      assert.ok(Array.isArray(body.requiredSkills));
      assert.ok(Array.isArray(body.assigneeSuggestions));

      const employeeSuggestion = body.assigneeSuggestions.find(
        (item) => item._id === fixtures.employee.id
      );
      assert.ok(employeeSuggestion);
      assert.equal(employeeSuggestion.workload.active, 1);
      assert.ok(employeeSuggestion.match.score > 0);
      assert.ok(employeeSuggestion.match.reason);
    } finally {
      if (originalOpenAIKey) {
        process.env.OPENAI_API_KEY = originalOpenAIKey;
      }
    }
  });

  test("employees cannot request assignee recommendations", async () => {
    const { response } = await request("/task/suggest", {
      method: "POST",
      cookie: cookies.get(fixtures.employee.email),
      body: {
        title: "Try to suggest assignment",
      },
    });

    assert.equal(response.status, 403);
  });

  test("manager can create task in managed project and employee receives it", async () => {
    const { response, body } = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        title: "Implement customer dashboard",
        description: "Create customer-facing status dashboard",
        project: fixtures.project._id,
        team: [fixtures.employee._id],
        stage: "todo",
        priority: "medium",
        dueDate: "2026-06-15",
      },
    });

    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(body.status, true);
    assert.equal(body.task.project, fixtures.project.id);

    const employeeTasks = await request("/task", {
      cookie: cookies.get(fixtures.employee.email),
    });

    assert.equal(employeeTasks.response.status, 200);
    assert.ok(
      employeeTasks.body.tasks.some((task) => task._id === body.task._id),
      "assigned employee should see the created task"
    );

    const assignedTask = await Task.findById(body.task._id).select("team");
    assert.ok(assignedTask.team.map(String).includes(fixtures.employee.id));

    const notice = await Notice.findOne({ task: body.task._id });
    assert.ok(notice);
    assert.ok(notice.team.map(String).includes(fixtures.employee.id));
  });

  test("users can create conversations and exchange messages", async () => {
    const contactsResult = await request("/conversation/contacts", {
      cookie: cookies.get(fixtures.manager.email),
    });

    assert.equal(contactsResult.response.status, 200, JSON.stringify(contactsResult.body));
    assert.ok(
      contactsResult.body.contacts.some((contact) => contact._id === fixtures.employee.id)
    );

    const createResult = await request("/conversation", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        participantIds: [fixtures.employee.id],
        message: "Проверь, пожалуйста, новую задачу.",
      },
    });

    assert.equal(createResult.response.status, 201, JSON.stringify(createResult.body));
    assert.equal(createResult.body.status, true);
    assert.equal(createResult.body.conversation.type, "direct");

    const conversationId = createResult.body.conversation._id;
    const savedConversation = await Conversation.findById(conversationId);
    assert.ok(savedConversation);

    const employeeList = await request("/conversation", {
      cookie: cookies.get(fixtures.employee.email),
    });

    assert.equal(employeeList.response.status, 200, JSON.stringify(employeeList.body));
    const employeeConversation = employeeList.body.conversations.find(
      (conversation) => conversation._id === conversationId
    );
    assert.ok(employeeConversation);
    assert.equal(employeeConversation.unreadCount, 1);

    const messagesResult = await request(`/conversation/${conversationId}/messages`, {
      cookie: cookies.get(fixtures.employee.email),
    });

    assert.equal(messagesResult.response.status, 200, JSON.stringify(messagesResult.body));
    assert.equal(messagesResult.body.messages.length, 1);
    assert.equal(messagesResult.body.messages[0].text, "Проверь, пожалуйста, новую задачу.");

    const replyResult = await request(`/conversation/${conversationId}/messages`, {
      method: "POST",
      cookie: cookies.get(fixtures.employee.email),
      body: {
        text: "Принял, посмотрю сегодня.",
      },
    });

    assert.equal(replyResult.response.status, 201, JSON.stringify(replyResult.body));
    assert.equal(replyResult.body.message.text, "Принял, посмотрю сегодня.");

    const outsiderResult = await request(`/conversation/${conversationId}/messages`, {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(outsiderResult.response.status, 403);

    const messageCount = await Message.countDocuments({ conversation: conversationId });
    assert.equal(messageCount, 2);
  });

  test("employees and clients still cannot manage other people's work", async () => {
    // Задачи создавать можно всем, а вот чужую трогать — нет.
    const employeeUpdatesForeign = await request(`/task/update/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: { title: "Forbidden rename" },
    });

    assert.equal(employeeUpdatesForeign.response.status, 403);

    const clientUpdatesForeign = await request(`/task/update/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.client.email),
      body: { title: "Forbidden rename" },
    });

    assert.equal(clientUpdatesForeign.response.status, 403);

    // Проекты по-прежнему заводит только менеджер.
    const clientCreateProject = await request("/project", {
      method: "POST",
      cookie: cookies.get(fixtures.client.email),
      body: {
        name: "Forbidden project",
      },
    });

    assert.equal(clientCreateProject.response.status, 403);
  });

  test("task update without team payload preserves team links", async () => {
    const updateResult = await request(`/task/update/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        title: "Integration Task Updated",
        priority: "normal",
      },
    });

    assert.equal(updateResult.response.status, 200, JSON.stringify(updateResult.body));

    const task = await Task.findById(fixtures.task._id);
    assert.equal(task.title, "Integration Task Updated");
    assert.deepEqual(task.team.map(String), [fixtures.employee.id]);

    const stillAssigned = await Task.findById(fixtures.task._id).select("team");
    assert.ok(stillAssigned.team.map(String).includes(fixtures.employee.id));
  });

  test("client can read project task, outsider cannot", async () => {
    const clientTask = await request(`/task/${fixtures.task.id}`, {
      cookie: cookies.get(fixtures.client.email),
    });

    assert.equal(clientTask.response.status, 200);
    assert.equal(clientTask.body.task._id, fixtures.task.id);

    const outsiderTask = await request(`/task/${fixtures.task.id}`, {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(outsiderTask.response.status, 403);
  });

  test("assigned employee can change task stage, client cannot", async () => {
    const employeeStage = await request(`/task/change-stage/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: { stage: "in progress" },
    });

    assert.equal(employeeStage.response.status, 200, JSON.stringify(employeeStage.body));

    const clientStage = await request(`/task/change-stage/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.client.email),
      body: { stage: "completed" },
    });

    assert.equal(clientStage.response.status, 403);

    const task = await Task.findById(fixtures.task._id).select("stage");
    assert.equal(task.stage, "in progress");
  });

  test("clients can comment on tasks but cannot post workflow activity", async () => {
    const commentResult = await request(`/task/activity/${fixtures.task.id}`, {
      method: "POST",
      cookie: cookies.get(fixtures.client.email),
      body: {
        type: "commented",
        activity: "Client asks for a delivery update",
      },
    });

    assert.equal(commentResult.response.status, 200, JSON.stringify(commentResult.body));

    const workflowResult = await request(`/task/activity/${fixtures.task.id}`, {
      method: "POST",
      cookie: cookies.get(fixtures.client.email),
      body: {
        type: "completed",
        activity: "Client tries to close task",
      },
    });

    assert.equal(workflowResult.response.status, 403);
    assert.equal(
      workflowResult.body.message,
      "Менять ход работы могут только исполнители и руководители"
    );

    const task = await Task.findById(fixtures.task._id).select("activities");
    const clientActivities = task.activities.filter(
      (activity) => activity.by.toString() === fixtures.client.id
    );

    assert.equal(clientActivities.length, 1);
    assert.equal(clientActivities[0].type, "commented");
  });

  test("assigned employee can request client review and client can approve it", async () => {
    await Task.findByIdAndUpdate(fixtures.task._id, {
      stage: "completed",
      clientReview: {
        status: "not requested",
        note: "",
      },
    });

    const requestReview = await request(`/task/review/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: {
        status: "pending",
        note: "Ready for customer acceptance",
      },
    });

    assert.equal(requestReview.response.status, 200, JSON.stringify(requestReview.body));
    assert.equal(requestReview.body.clientReview.status, "pending");

    const pendingNotice = await Notice.findOne({
      task: fixtures.task._id,
      text: /отправлена на клиентскую приемку/,
    });
    assert.ok(pendingNotice);
    assert.ok(pendingNotice.team.map(String).includes(fixtures.client.id));

    const outsiderReview = await request(`/task/review/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.outsider.email),
      body: {
        status: "approved",
        note: "Trying to approve outside project scope",
      },
    });

    assert.equal(outsiderReview.response.status, 403);

    const approveReview = await request(`/task/review/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.client.email),
      body: {
        status: "approved",
        note: "Accepted by customer",
      },
    });

    assert.equal(approveReview.response.status, 200, JSON.stringify(approveReview.body));
    assert.equal(approveReview.body.clientReview.status, "approved");

    const task = await Task.findById(fixtures.task._id).select("clientReview activities");
    const approvedNotice = await Notice.findOne({
      task: fixtures.task._id,
      text: /Клиент принял задачу/,
    });

    assert.ok(approvedNotice);
    assert.ok(approvedNotice.team.map(String).includes(fixtures.manager.id));
    assert.ok(approvedNotice.team.map(String).includes(fixtures.employee.id));
    assert.equal(task.clientReview.status, "approved");
    assert.equal(task.clientReview.requestedBy.toString(), fixtures.employee.id);
    assert.equal(task.clientReview.reviewedBy.toString(), fixtures.client.id);
    assert.ok(
      task.activities.some((activity) =>
        activity.activity.includes("Клиент подтвердил приемку задачи")
      )
    );
  });

  test("clients and deactivated users cannot be assigned to tasks", async () => {
    const clientAssignment = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        title: "Task for a client",
        team: [fixtures.client._id],
        project: fixtures.project.id,
      },
    });

    assert.equal(clientAssignment.response.status, 400, JSON.stringify(clientAssignment.body));
    assert.match(clientAssignment.body.message, /Клиента нельзя назначить исполнителем/);

    await User.findByIdAndUpdate(fixtures.employee._id, { isActive: false });

    try {
      const inactiveAssignment = await request("/task/create", {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: {
          title: "Task for a deactivated user",
          team: [fixtures.employee._id],
          project: fixtures.project.id,
        },
      });

      assert.equal(
        inactiveAssignment.response.status,
        400,
        JSON.stringify(inactiveAssignment.body)
      );
      assert.match(inactiveAssignment.body.message, /Аккаунт исполнителя отключен/);
    } finally {
      await User.findByIdAndUpdate(fixtures.employee._id, { isActive: true });
    }
  });

  test("workload status ignores trashed tasks", async () => {
    const trashedTask = await Task.create({
      title: "Trashed workload task",
      team: [fixtures.employee._id],
      project: fixtures.project._id,
      stage: "todo",
      isTrashed: true,
    });
    try {
      const { response, body } = await request("/user/get-status", {
        cookie: cookies.get(fixtures.manager.email),
      });

      assert.equal(response.status, 200, JSON.stringify(body));

      const employeeStatus = body.find((item) => item._id === fixtures.employee.id);

      assert.ok(employeeStatus);
      assert.equal(
        employeeStatus.tasks.some((task) => task._id === trashedTask._id.toString()),
        false
      );
    } finally {
      await Task.findByIdAndDelete(trashedTask._id);
    }
  });

  test("hard delete cleans up task references", async () => {
    const disposableTask = await Task.create({
      title: "Disposable task",
      team: [fixtures.employee._id],
      project: fixtures.project._id,
      isTrashed: true,
    });
    await Notice.create({
      team: [fixtures.employee._id],
      text: "Disposable notice",
      task: disposableTask._id,
    });

    const { response, body } = await request(
      `/task/delete-restore/${disposableTask._id}?actionType=delete`,
      {
        method: "DELETE",
        cookie: cookies.get(fixtures.admin.email),
      }
    );

    assert.equal(response.status, 200, JSON.stringify(body));

    const orphanNotices = await Notice.countDocuments({ task: disposableTask._id });
    const deletedTask = await Task.findById(disposableTask._id);

    assert.equal(deletedTask, null);
    assert.equal(orphanNotices, 0, "уведомления удалённой задачи не должны оставаться");
  });

  test("duplicate hints do not hide assignee recommendations", async () => {
    const originalOpenAIKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const { response, body } = await request("/task/suggest", {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: {
          title: fixtures.task.title,
          description: "Same title as an existing task",
          project: fixtures.project.id,
        },
      });

      assert.equal(response.status, 200, JSON.stringify(body));
      assert.ok(body.duplicates.length > 0, "ожидались найденные дубликаты");
      assert.ok(
        Array.isArray(body.assigneeSuggestions) && body.assigneeSuggestions.length > 0,
        "рекомендации должны приходить вместе с дубликатами"
      );
    } finally {
      if (originalOpenAIKey) {
        process.env.OPENAI_API_KEY = originalOpenAIKey;
      }
    }
  });

  test("duplicate search does not leak tasks from foreign projects", async () => {
    const originalOpenAIKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const { response, body } = await request("/task/suggest", {
        method: "POST",
        cookie: cookies.get(fixtures.deliveryLead.email),
        body: {
          title: fixtures.task.title,
          description: "Probing a project the user has no access to",
        },
      });

      assert.equal(response.status, 200, JSON.stringify(body));
      assert.equal(
        body.duplicates.some((item) => item._id === fixtures.task.id),
        false,
        "задача из чужого проекта не должна попадать в дубликаты"
      );
    } finally {
      if (originalOpenAIKey) {
        process.env.OPENAI_API_KEY = originalOpenAIKey;
      }
    }
  });

  test("conversation returns the most recent messages in chronological order", async () => {
    const conversationResult = await request("/conversation", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        participantIds: [fixtures.employee._id],
        message: "message-0",
      },
    });

    assert.equal(conversationResult.response.status, 201, JSON.stringify(conversationResult.body));

    const conversationId = conversationResult.body.conversation._id;

    for (let index = 1; index <= 3; index += 1) {
      const sent = await request(`/conversation/${conversationId}/messages`, {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: { text: `message-${index}` },
      });

      assert.equal(sent.response.status, 201, JSON.stringify(sent.body));
    }

    const { response, body } = await request(`/conversation/${conversationId}/messages`, {
      cookie: cookies.get(fixtures.employee.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));

    const texts = body.messages.map((message) => message.text);

    // Беседа может уже существовать (direct-беседы дедуплицируются), поэтому
    // проверяем хвост: свежие сообщения обязаны быть в конце и по возрастанию.
    assert.deepEqual(texts.slice(-4), [
      "message-0",
      "message-1",
      "message-2",
      "message-3",
    ]);

    const timestamps = body.messages.map((message) => new Date(message.createdAt).getTime());
    assert.deepEqual(
      timestamps,
      [...timestamps].sort((a, b) => a - b),
      "сообщения должны приходить в хронологическом порядке"
    );
  });

  test("security headers are present on API responses", async () => {
    const { response } = await request("/project", {
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.match(
      response.headers.get("content-security-policy") || "",
      /frame-ancestors 'none'/
    );
    assert.equal(response.headers.get("x-powered-by"), null);
  });

  test("clients only see contacts from their own projects", async () => {
    const { response, body } = await request("/conversation/contacts", {
      cookie: cookies.get(fixtures.client.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));

    const contactIds = body.contacts.map((contact) => contact._id);

    assert.ok(contactIds.includes(fixtures.manager.id), "менеджер проекта должен быть виден");
    assert.equal(
      contactIds.includes(fixtures.outsider.id),
      false,
      "сотрудник вне проектов клиента не должен попадать в его контакты"
    );
    assert.equal(contactIds.includes(fixtures.client.id), false);

    const adminContacts = await request("/conversation/contacts", {
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.ok(
      adminContacts.body.contacts.length > body.contacts.length,
      "у администратора справочник шире, чем у клиента"
    );
  });

  test("temporary password blocks work until it is replaced", async () => {
    const email = `force.change.${Date.now()}@example.com`;
    const created = await request("/user/register", {
      method: "POST",
      cookie: cookies.get(fixtures.admin.email),
      body: {
        name: "Временный Пользователь",
        email,
        password: "temporary123",
        role: "QA",
        title: "QA",
        systemRole: "employee",
      },
    });

    assert.equal(created.response.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.user.mustChangePassword, true);

    const login = await request("/user/login", {
      method: "POST",
      body: { email, password: "temporary123" },
    });

    assert.equal(login.response.status, 200);
    assert.equal(login.body.mustChangePassword, true, "клиент узнаёт о требовании");

    const cookie = login.response.headers.get("set-cookie").split(";")[0];

    // Рабочие эндпоинты закрыты, даже если обращаться к API мимо интерфейса.
    for (const path of ["/task", "/project", "/user/notifications"]) {
      const blocked = await request(path, { cookie });

      assert.equal(blocked.response.status, 403, `${path} должен быть закрыт`);
      assert.equal(blocked.body.code, "PASSWORD_CHANGE_REQUIRED");
    }

    // Профиль и смена пароля остаются доступными, иначе смена невозможна.
    const profile = await request("/user/profile", { cookie });
    assert.equal(profile.response.status, 200);

    const changed = await request("/user/change-password", {
      method: "PUT",
      cookie,
      body: { currentPassword: "temporary123", password: "permanent12345" },
    });

    assert.equal(changed.response.status, 200, JSON.stringify(changed.body));

    const rotatedCookie = changed.response.headers.get("set-cookie").split(";")[0];
    const unblocked = await request("/task", { cookie: rotatedCookie });

    assert.equal(unblocked.response.status, 200, "после смены работа доступна");

    const relogin = await request("/user/login", {
      method: "POST",
      body: { email, password: "permanent12345" },
    });

    assert.equal(relogin.body.mustChangePassword, false, "флаг снимается насовсем");

    await User.deleteOne({ email });
  });

  test("password change revokes previously issued tokens", async () => {
    const victim = await seedUser({
      name: "Rotating Password User",
      email: "rotating.integration@example.com",
      role: "Backend",
      systemRole: "employee",
    });

    const { cookie } = await loginAs(victim.email);

    const beforeChange = await request("/user/profile", { cookie });
    assert.equal(beforeChange.response.status, 200);

    const changeResult = await request("/user/change-password", {
      method: "PUT",
      cookie,
      body: { currentPassword: "password123", password: "password456" },
    });

    assert.equal(changeResult.response.status, 200, JSON.stringify(changeResult.body));

    // Старая кука должна перестать работать, а свежая из ответа - работать.
    const afterChange = await request("/user/profile", { cookie });

    assert.equal(afterChange.response.status, 401);
    assert.match(afterChange.body.message, /Пароль был изменен/);

    const rotatedCookie = changeResult.response.headers
      .get("set-cookie")
      ?.split(";")[0];

    const withNewCookie = await request("/user/profile", { cookie: rotatedCookie });
    assert.equal(withNewCookie.response.status, 200);

    await User.findByIdAndDelete(victim._id);
  });

  test("last active administrator cannot be deleted", async () => {
    const deletableAdmin = await seedUser({
      name: "Spare Admin",
      email: "spare.admin.integration@example.com",
      role: "Admin",
      systemRole: "admin",
    });

    const removeSpare = await request(`/user/${deletableAdmin._id}`, {
      method: "DELETE",
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.equal(removeSpare.response.status, 200, JSON.stringify(removeSpare.body));

    const selfDelete = await request(`/user/${fixtures.admin._id}`, {
      method: "DELETE",
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.equal(selfDelete.response.status, 400);
    assert.match(selfDelete.body.message, /Нельзя удалить собственный аккаунт/);
  });

  test("deleting a user cleans up references and protects project owners", async () => {
    const ownerAttempt = await request(`/user/${fixtures.manager._id}`, {
      method: "DELETE",
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.equal(ownerAttempt.response.status, 400, JSON.stringify(ownerAttempt.body));
    assert.match(ownerAttempt.body.message, /владеет проектами или руководит ими/);

    const disposable = await seedUser({
      name: "Disposable Member",
      email: "disposable.integration@example.com",
      role: "Frontend",
      systemRole: "employee",
    });

    const task = await Task.create({
      title: "Task of a disposable member",
      team: [disposable._id, fixtures.employee._id],
      project: fixtures.project._id,
    });
    await Project.findByIdAndUpdate(fixtures.project._id, {
      $addToSet: { members: disposable._id },
    });

    const { response, body } = await request(`/user/${disposable._id}`, {
      method: "DELETE",
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));

    const updatedTask = await Task.findById(task._id).select("team");
    const updatedProject = await Project.findById(fixtures.project._id).select("members");

    assert.equal(updatedTask.team.map(String).includes(disposable._id.toString()), false);
    assert.ok(updatedTask.team.map(String).includes(fixtures.employee.id));
    assert.equal(
      updatedProject.members.map(String).includes(disposable._id.toString()),
      false
    );

    await Task.findByIdAndDelete(task._id);
  });

  test("assignment suggestions are scored against real decisions", async () => {
    const originalOpenAIKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const createdTasks = [];

    const suggest = async (title) => {
      const { body } = await request("/task/suggest", {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: { title, project: fixtures.project.id },
      });

      return body;
    };

    const createWith = async (title, assigneeId, suggestionId) => {
      const { body } = await request("/task/create", {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: {
          title,
          team: [assigneeId],
          project: fixtures.project.id,
          suggestionId,
        },
      });

      createdTasks.push(body.task._id);
      return body;
    };

    try {
      // 1. Взяли первого кандидата.
      const first = await suggest("Сверстать интерфейс на React");
      assert.ok(first.suggestionId, "рекомендация должна логироваться");
      await createWith("Решение: топ", first.assigneeSuggestions[0]._id, first.suggestionId);

      // 2. Взяли кого-то из списка, но не первого.
      const second = await suggest("Настроить деплой сервиса");
      const listed =
        second.assigneeSuggestions[1] || second.assigneeSuggestions[0];
      await createWith("Решение: из списка", listed._id, second.suggestionId);

      const stats = await request("/task/suggestions/stats", {
        cookie: cookies.get(fixtures.manager.email),
      });

      assert.equal(stats.response.status, 200, JSON.stringify(stats.body));
      assert.ok(stats.body.stats.decided >= 2);
      assert.ok(stats.body.stats.outcomes.top >= 1, "попадание в топ-1 засчитано");
      assert.equal(typeof stats.body.stats.acceptanceRate, "number");
      assert.ok(
        stats.body.stats.bySource.some((row) => row.source === "heuristic"),
        "источник рекомендации фиксируется"
      );

      // Метрики — инструмент руководителя, рядовому сотруднику они закрыты.
      const employeeView = await request("/task/suggestions/stats", {
        cookie: cookies.get(fixtures.employee.email),
      });

      assert.equal(employeeView.response.status, 403);
    } finally {
      if (originalOpenAIKey) process.env.OPENAI_API_KEY = originalOpenAIKey;
      await Task.deleteMany({ _id: { $in: createdTasks } });
      await AuditLog.deleteMany({ task: { $in: createdTasks } });
    }
  });

  test("task export returns filtered csv", async () => {
    // Хелпер request уже вычитывает тело, а тут нужны сырые байты.
    const response = await fetch(`${apiBaseUrl}/task/export`, {
      headers: { Cookie: cookies.get(fixtures.admin.email) },
    });

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/csv/);
    assert.match(response.headers.get("content-disposition"), /attachment; filename=/);

    const buffer = Buffer.from(await response.arrayBuffer());

    // BOM обязателен, иначе Excel показывает кириллицу мохибейком.
    assert.deepEqual([...buffer.subarray(0, 3)], [0xef, 0xbb, 0xbf]);

    const rows = buffer.toString("utf8").replace(/^﻿/, "").split("\r\n");

    assert.match(rows[0], /"Название";"Проект"/);
    assert.ok(rows.length > 1, "в выгрузке есть данные");
    assert.ok(
      rows.some((row) => row.includes(fixtures.task.title)),
      "фикстурная задача попадает в выгрузку"
    );

    // Фильтры выгрузки те же, что и у списка.
    const filtered = await fetch(`${apiBaseUrl}/task/export?priority=high`, {
      headers: { Cookie: cookies.get(fixtures.admin.email) },
    });
    const filteredRows = (await filtered.text())
      .replace(/^﻿/, "")
      .split("\r\n")
      .slice(1)
      .filter(Boolean);

    assert.ok(filteredRows.every((row) => row.includes("Высокий")));

    const anonymous = await request("/task/export");
    assert.equal(anonymous.response.status, 401);
  });

  test("comment mentions notify only people with access", async () => {
    const before = await Notice.countDocuments({
      team: fixtures.employee._id,
      isRead: { $nin: [fixtures.employee._id] },
    });

    const mentioned = await request(`/task/activity/${fixtures.task.id}`, {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        type: "commented",
        activity: `Привет @${fixtures.employee.name}, посмотри пожалуйста`,
        mentions: [fixtures.employee._id],
      },
    });

    assert.equal(mentioned.response.status, 200, JSON.stringify(mentioned.body));

    const after = await Notice.countDocuments({
      team: fixtures.employee._id,
      isRead: { $nin: [fixtures.employee._id] },
    });

    assert.equal(after, before + 1, "упомянутый получает уведомление");

    const notice = await Notice.findOne({
      team: fixtures.employee._id,
      text: /упомянул вас/,
    });
    assert.ok(notice);

    const task = await Task.findById(fixtures.task._id).select("activities");
    const activity = task.activities.at(-1);

    assert.deepEqual(
      activity.mentions.map(String),
      [fixtures.employee.id],
      "упоминания сохраняются в активности"
    );

    // Постороннего упомянуть нельзя - иначе комментарий утечёт мимо доступа.
    const leak = await request(`/task/activity/${fixtures.task.id}`, {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        type: "commented",
        activity: `@${fixtures.outsider.name} глянь`,
        mentions: [fixtures.outsider._id],
      },
    });

    assert.equal(leak.response.status, 400);
    assert.match(leak.body.message, /только участников задачи или проекта/);
  });

  test("task hours drive workload calculation", async () => {
    const created = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        title: "Задача с трудоёмкостью",
        team: [fixtures.outsider._id],
        project: fixtures.project.id,
        estimateHours: 12.3,
      },
    });

    assert.equal(created.response.status, 200, JSON.stringify(created.body));

    const taskId = created.body.task._id;
    const stored = await Task.findById(taskId).select("estimateHours spentHours");

    // Учёт ведётся с шагом в четверть часа.
    assert.equal(stored.estimateHours, 12.25);
    assert.equal(stored.spentHours, 0);

    const negative = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        title: "Отрицательная оценка",
        team: [fixtures.outsider._id],
        estimateHours: -3,
      },
    });

    assert.equal(negative.response.status, 400);
    assert.match(negative.body.message, /Оценка в часах/);

    await request(`/task/update/${taskId}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: { spentHours: 5.5 },
    });

    const profile = await request(`/user/team/${fixtures.outsider._id}/profile`, {
      cookie: cookies.get(fixtures.manager.email),
    });

    const summary = profile.body.profile.summary;

    assert.equal(summary.estimatedHours, 12.25);
    assert.equal(summary.spentHours, 5.5);
    // При заполненных оценках загрузка считается часами, а не числом задач.
    assert.equal(summary.utilizationBasis, "hours");
    assert.equal(
      summary.utilization,
      Math.round((12.25 / summary.weeklyCapacityHours) * 100)
    );

    await Task.findByIdAndDelete(taskId);
    await AuditLog.deleteMany({ task: taskId });
  });

  test("task history records field changes with actor", async () => {
    const created = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        title: "Задача для истории",
        team: [fixtures.employee._id],
        project: fixtures.project.id,
        priority: "normal",
      },
    });

    const taskId = created.body.task._id;

    await request(`/task/update/${taskId}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: { priority: "high", dueDate: "2026-12-01" },
    });

    await request(`/task/change-stage/${taskId}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: { stage: "in progress" },
    });

    const { response, body } = await request(`/task/${taskId}/audit`, {
      cookie: cookies.get(fixtures.manager.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));

    const actions = body.audit.map((entry) => entry.action);

    assert.ok(actions.includes("task.created"));
    assert.ok(actions.includes("task.updated"));
    assert.ok(actions.includes("task.stage.changed"));

    const updated = body.audit.find((entry) => entry.action === "task.updated");
    const changedFields = updated.changes.map((change) => change.field);

    assert.ok(changedFields.includes("priority"), "правка приоритета попадает в историю");
    assert.ok(changedFields.includes("dueDate"), "сдвиг срока попадает в историю");
    assert.equal(
      updated.changes.find((change) => change.field === "priority").to,
      "high"
    );

    // Кто менял этап - тоже видно.
    const stageEntry = body.audit.find((entry) => entry.action === "task.stage.changed");
    assert.equal(stageEntry.actor._id, fixtures.employee.id);

    const outsiderView = await request(`/task/${taskId}/audit`, {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(outsiderView.response.status, 403);

    await Task.findByIdAndDelete(taskId);
    await AuditLog.deleteMany({ task: taskId });
  });

  test("client can list tasks awaiting acceptance", async () => {
    const waiting = await Task.create({
      title: "Ожидает приемки клиентом",
      team: [fixtures.employee._id],
      project: fixtures.project._id,
      stage: "completed",
      clientReview: {
        status: "pending",
        note: "Готово к проверке",
        requestedBy: fixtures.employee._id,
        requestedAt: new Date(),
      },
    });

    try {
      const { response, body } = await request("/task?review=pending", {
        cookie: cookies.get(fixtures.client.email),
      });

      assert.equal(response.status, 200, JSON.stringify(body));
      assert.ok(body.tasks.some((task) => task._id === waiting._id.toString()));
      assert.ok(
        body.tasks.every((task) => task.clientReview.status === "pending"),
        "в выборке только ожидающие приемки"
      );

      // Посторонний не должен видеть чужую приемку.
      const outsiderView = await request("/task?review=pending", {
        cookie: cookies.get(fixtures.outsider.email),
      });

      assert.equal(
        outsiderView.body.tasks.some((task) => task._id === waiting._id.toString()),
        false
      );

      const badStatus = await request("/task?review=whatever", {
        cookie: cookies.get(fixtures.client.email),
      });

      assert.equal(badStatus.response.status, 400);
    } finally {
      await Task.findByIdAndDelete(waiting._id);
    }
  });

  test("chat messages create one deduplicated notification per conversation", async () => {
    const created = await request("/conversation", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        participantIds: [fixtures.outsider._id],
        message: "Первое сообщение",
      },
    });

    assert.equal(created.response.status, 201, JSON.stringify(created.body));

    const conversationId = created.body.conversation._id;

    for (const text of ["Второе", "Третье"]) {
      await request(`/conversation/${conversationId}/messages`, {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: { text },
      });
    }

    const unread = await request("/user/notifications", {
      cookie: cookies.get(fixtures.outsider.email),
    });

    const chatNotices = unread.body.notifications.filter(
      (item) => item.conversation?._id === conversationId
    );

    // Три сообщения не должны превращаться в три уведомления.
    assert.equal(chatNotices.length, 1, "уведомление по беседе должно быть одно");
    assert.match(chatNotices[0].text, /Третье/, "показываем последнее сообщение");
    assert.equal(chatNotices[0].notiType, "message");

    // Отправитель не уведомляет сам себя.
    const senderInbox = await request("/user/notifications", {
      cookie: cookies.get(fixtures.manager.email),
    });
    assert.equal(
      senderInbox.body.notifications.some(
        (item) => item.conversation?._id === conversationId
      ),
      false
    );

    // Загрузка сообщений сама по себе уведомление не гасит: список
    // перезапрашивается и в фоне, когда человек на вкладку не смотрит.
    await request(`/conversation/${conversationId}/messages`, {
      cookie: cookies.get(fixtures.outsider.email),
    });

    const afterFetch = await request("/user/notifications", {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(
      afterFetch.body.notifications.some(
        (item) => item.conversation?._id === conversationId
      ),
      true,
      "уведомление держится, пока о прочтении не сообщили явно"
    );

    // Гасит его явная отметка о прочтении.
    await request(`/conversation/${conversationId}/read`, {
      method: "PUT",
      cookie: cookies.get(fixtures.outsider.email),
      body: {},
    });

    const afterRead = await request("/user/notifications", {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(
      afterRead.body.notifications.some(
        (item) => item.conversation?._id === conversationId
      ),
      false
    );

    const all = await request("/user/notifications?filter=all", {
      cookie: cookies.get(fixtures.outsider.email),
    });

    const readNotice = all.body.notifications.find(
      (item) => item.conversation?._id === conversationId
    );

    assert.ok(readNotice, "в общем списке прочитанное уведомление остаётся");
    assert.equal(readNotice.isReadByMe, true);
  });

  test("employees create tasks for themselves and may edit their own", async () => {
    const created = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.employee.email),
      body: {
        title: "Задача, заведённая сотрудником",
        description: "Проверка прав",
        priority: "high",
        project: fixtures.project._id,
        // Назначить кого-то другого сотрудник не может — сервер это игнорирует.
        team: [fixtures.outsider._id],
      },
    });

    assert.equal(created.response.status, 200, JSON.stringify(created.body));

    const task = await Task.findOne({ title: "Задача, заведённая сотрудником" });

    assert.ok(task, "задача должна быть создана");
    assert.equal(task.createdBy.toString(), fixtures.employee._id.toString());
    assert.equal(task.source, "internal");
    assert.deepEqual(
      task.team.map((id) => id.toString()),
      [fixtures.employee._id.toString()],
      "исполнителем становится сам автор, а не переданный чужой пользователь"
    );
    assert.equal(task.priority, "high", "приоритет сотруднику доступен");

    // Свою задачу автор правит.
    const edited = await request(`/task/update/${task._id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: { title: "Задача сотрудника, исправленная" },
    });

    assert.equal(edited.response.status, 200, JSON.stringify(edited.body));

    // Но состав исполнителей всё равно остаётся за менеджером.
    await request(`/task/update/${task._id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: { team: [fixtures.outsider._id] },
    });

    const afterTeamAttempt = await Task.findById(task._id);

    assert.deepEqual(
      afterTeamAttempt.team.map((id) => id.toString()),
      [fixtures.employee._id.toString()],
      "сотрудник не переназначает задачу на других"
    );

    // Чужую задачу — нет.
    const foreign = await request(`/task/update/${fixtures.task._id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.employee.email),
      body: { title: "Попытка править чужое" },
    });

    assert.equal(foreign.response.status, 403, JSON.stringify(foreign.body));
  });

  test("clients file requests into their own projects only", async () => {
    const created = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.client.email),
      body: {
        title: "Заявка от заказчика",
        description: "Нужна доработка отчёта",
        priority: "high",
        stage: "completed",
        project: fixtures.project._id,
      },
    });

    assert.equal(created.response.status, 200, JSON.stringify(created.body));

    const task = await Task.findOne({ title: "Заявка от заказчика" });

    assert.ok(task);
    assert.equal(task.source, "client", "заявка помечена как клиентская");
    assert.equal(task.team.length, 0, "исполнителей назначит менеджер");
    assert.equal(task.priority, "normal", "приоритет заказчик не выставляет");
    assert.equal(task.stage, "todo", "этап заказчик не выставляет");

    // Без проекта заявка не принимается.
    const noProject = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.client.email),
      body: { title: "Заявка без проекта" },
    });

    assert.equal(noProject.response.status, 400, JSON.stringify(noProject.body));

    // В чужой проект — тоже.
    const foreignProject = await Project.create({
      name: "Чужой проект",
      code: "FOREIGN",
      owner: fixtures.manager._id,
      manager: fixtures.manager._id,
    });

    const intoForeign = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.client.email),
      body: { title: "Заявка в чужой проект", project: foreignProject._id },
    });

    assert.equal(intoForeign.response.status, 403, JSON.stringify(intoForeign.body));

    // Пока заявку не взяли в работу, заказчик её правит.
    const edited = await request(`/task/update/${task._id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.client.email),
      body: { description: "Уточнение к заявке" },
    });

    assert.equal(edited.response.status, 200, JSON.stringify(edited.body));

    // После старта работы — уже нет.
    await Task.findByIdAndUpdate(task._id, { stage: "in progress" });

    const lateEdit = await request(`/task/update/${task._id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.client.email),
      body: { description: "Поздняя правка" },
    });

    assert.equal(lateEdit.response.status, 403, JSON.stringify(lateEdit.body));
  });

  test("chat messages carry attachments and reject forged links", async () => {
    const created = await request("/conversation", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        participantIds: [fixtures.employee._id],
        message: "Беседа с файлами",
      },
    });

    const conversationId = created.body.conversation._id;

    // Файл сначала проходит через обычную загрузку.
    const form = new FormData();
    form.append(
      "files",
      new Blob([Buffer.from("hello")], { type: "text/plain" }),
      "заметка.txt"
    );

    const uploaded = await request("/upload", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      rawBody: form,
    });

    assert.equal(uploaded.response.status, 201, JSON.stringify(uploaded.body));

    const file = uploaded.body.files[0];

    assert.equal(file.name, "заметка.txt", "кириллица в имени не должна ломаться");

    // Сообщение без текста, но с файлом — допустимо.
    const withFile = await request(`/conversation/${conversationId}/messages`, {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: { attachments: [file] },
    });

    assert.equal(withFile.response.status, 201, JSON.stringify(withFile.body));
    assert.equal(withFile.body.message.attachments.length, 1);
    assert.equal(withFile.body.message.attachments[0].name, "заметка.txt");
    assert.equal(withFile.body.message.text, "");

    // В списке бесед пустой текст заменяется описанием вложения.
    const list = await request("/conversation", {
      cookie: cookies.get(fixtures.manager.email),
    });
    const listed = list.body.conversations.find(
      (conversation) => conversation._id === conversationId
    );

    assert.match(listed.lastMessage.text, /заметка\.txt/);

    // Совсем пустое сообщение отправить нельзя.
    const empty = await request(`/conversation/${conversationId}/messages`, {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: { text: "   " },
    });

    assert.equal(empty.response.status, 400, JSON.stringify(empty.body));

    // Ссылку мимо каталога загрузок подсунуть нельзя.
    const forged = await request(`/conversation/${conversationId}/messages`, {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        text: "Смотри",
        attachments: [
          {
            name: "evil",
            url: "https://example.com/evil.png",
            size: 10,
            mimeType: "image/png",
          },
        ],
      },
    });

    assert.equal(forged.response.status, 400, JSON.stringify(forged.body));

    // И выйти за пределы каталога через ../ тоже нельзя.
    const traversal = await request(`/conversation/${conversationId}/messages`, {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        text: "Смотри",
        attachments: [
          {
            name: "passwd",
            url: "/uploads/../../../etc/passwd",
            size: 10,
            mimeType: "text/plain",
          },
        ],
      },
    });

    assert.equal(traversal.response.status, 400, JSON.stringify(traversal.body));

    // Тип вне белого списка отклоняется, даже если файл лежит у нас.
    const badType = await request(`/conversation/${conversationId}/messages`, {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        text: "Смотри",
        attachments: [{ ...file, mimeType: "application/x-msdownload" }],
      },
    });

    assert.equal(badType.response.status, 400, JSON.stringify(badType.body));
  });

  test("background tab does not silently clear chat notifications", async () => {
    const created = await request("/conversation", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        participantIds: [fixtures.outsider._id],
        message: "Сообщение в свёрнутую вкладку",
      },
    });

    const conversationId = created.body.conversation._id;

    // Так ведёт себя открытая, но свёрнутая вкладка получателя: по сокет-
    // событию она перезапрашивает ленту, хотя человек её не читает.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await request(`/conversation/${conversationId}/messages`, {
        cookie: cookies.get(fixtures.outsider.email),
      });
    }

    const inbox = await request("/user/notifications", {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(
      inbox.body.notifications.some(
        (item) => item.conversation?._id === conversationId
      ),
      true,
      "уведомление обязано пережить фоновые перезапросы ленты"
    );

    // Непрочитанные сообщения тоже остаются непрочитанными.
    const list = await request("/conversation", {
      cookie: cookies.get(fixtures.outsider.email),
    });
    const listed = list.body.conversations.find(
      (conversation) => conversation._id === conversationId
    );

    assert.equal(listed.unreadCount, 1);
  });

  test("task events reach the assignee in real time", async () => {
    const listener = await openRealtimeClient(cookies.get(fixtures.outsider.email));

    try {
      const created = await request("/task/create", {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: {
          title: "Задача с живым уведомлением",
          project: fixtures.project._id,
          team: [fixtures.outsider._id],
        },
      });

      assert.equal(created.response.status, 200, JSON.stringify(created.body));

      // Назначение задачи обязано и разбудить колокольчик, и обновить доску.
      await listener.waitFor("notification:new");
      await listener.waitFor("task:changed");

      const inbox = await request("/user/notifications", {
        cookie: cookies.get(fixtures.outsider.email),
      });

      const task = await Task.findOne({ title: "Задача с живым уведомлением" });
      const notice = inbox.body.notifications.find(
        (item) => item.task?._id === task._id.toString()
      );

      assert.ok(notice, "исполнителю приходит уведомление о новой задаче");

      // Пометка прочитанным убирает уведомление из непрочитанных.
      const read = await request(`/user/read-noti?id=${notice._id}`, {
        method: "PUT",
        cookie: cookies.get(fixtures.outsider.email),
        body: {},
      });

      assert.equal(read.response.status, 201, JSON.stringify(read.body));

      const afterRead = await request("/user/notifications", {
        cookie: cookies.get(fixtures.outsider.email),
      });

      assert.equal(
        afterRead.body.notifications.some((item) => item._id === notice._id),
        false,
        "прочитанное уведомление уходит из списка непрочитанных"
      );
    } finally {
      listener.close();
    }
  });

  test("conversation created without a message behaves correctly", async () => {
    const listener = await openRealtimeClient(cookies.get(fixtures.deliveryLead.email));

    try {
      // Беседу можно завести заранее, ничего не написав.
      const created = await request("/conversation", {
        method: "POST",
        cookie: cookies.get(fixtures.admin.email),
        body: { participantIds: [fixtures.deliveryLead._id] },
      });

      assert.equal(created.response.status, 201, JSON.stringify(created.body));

      const conversationId = created.body.conversation._id;

      assert.ok(
        !created.body.conversation.lastMessage?.text,
        "у пустой беседы не должно быть последнего сообщения"
      );

      // Она видна обоим и не считается непрочитанной.
      const inbox = await request("/conversation", {
        cookie: cookies.get(fixtures.deliveryLead.email),
      });
      const listed = inbox.body.conversations.find(
        (conversation) => conversation._id === conversationId
      );

      assert.ok(listed, "пустая беседа видна собеседнику");
      assert.equal(listed.unreadCount, 0);

      // Собеседник должен увидеть новую беседу сразу, а не после перезагрузки.
      await listener.waitFor("conversation:created");

      // Пустая беседа открывается без ошибок.
      const opened = await request(`/conversation/${conversationId}/messages`, {
        cookie: cookies.get(fixtures.deliveryLead.email),
      });

      assert.equal(opened.response.status, 200, JSON.stringify(opened.body));
      assert.deepEqual(opened.body.messages, []);

      // Повторное создание не плодит дубль, а пишет в ту же беседу.
      const again = await request("/conversation", {
        method: "POST",
        cookie: cookies.get(fixtures.admin.email),
        body: {
          participantIds: [fixtures.deliveryLead._id],
          message: "Первое сообщение в заранее созданной беседе",
        },
      });

      assert.equal(again.body.conversation._id, conversationId, "беседа не дублируется");

      const duplicates = await Conversation.countDocuments({
        type: "direct",
        participants: { $all: [fixtures.admin._id, fixtures.deliveryLead._id], $size: 2 },
      });

      assert.equal(duplicates, 1);

      // Первое сообщение обязано разбудить колокольчик собеседника.
      await listener.waitFor("notification:new");

      const afterFirst = await request("/user/notifications", {
        cookie: cookies.get(fixtures.deliveryLead.email),
      });

      const notice = afterFirst.body.notifications.find(
        (item) => item.conversation?._id === conversationId
      );

      assert.ok(notice, "о первом сообщении в пустой беседе приходит уведомление");
      assert.match(notice.text, /Первое сообщение/);

      // И в списке бесед она поднимается с непрочитанным.
      const inboxAfter = await request("/conversation", {
        cookie: cookies.get(fixtures.deliveryLead.email),
      });
      const listedAfter = inboxAfter.body.conversations.find(
        (conversation) => conversation._id === conversationId
      );

      assert.equal(listedAfter.unreadCount, 1);
      assert.match(listedAfter.lastMessage.text, /Первое сообщение/);
    } finally {
      listener.close();
    }
  });

  test("bell reacts to chat activity over the socket, without a page reload", async () => {
    const listener = await openRealtimeClient(cookies.get(fixtures.outsider.email));

    try {
      const created = await request("/conversation", {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: {
          participantIds: [fixtures.outsider._id],
          message: "Сигнальное первое",
        },
      });

      assert.equal(created.response.status, 201, JSON.stringify(created.body));

      const conversationId = created.body.conversation._id;

      await listener.waitFor("notification:new");

      // Второе сообщение только обновляет существующее уведомление — сигнал
      // всё равно обязан прийти, иначе колокольчик замирает до перезагрузки.
      listener.clear();

      await request(`/conversation/${conversationId}/messages`, {
        method: "POST",
        cookie: cookies.get(fixtures.manager.email),
        body: { text: "Сигнальное второе" },
      });

      await listener.waitFor("notification:new");

      // Отметка о прочтении гасит уведомление — читателю нужен встречный
      // сигнал, чтобы счётчик погас и в других его вкладках.
      listener.clear();

      await request(`/conversation/${conversationId}/read`, {
        method: "PUT",
        cookie: cookies.get(fixtures.outsider.email),
        body: {},
      });

      await listener.waitFor("notification:read");

      const afterRead = await request("/user/notifications", {
        cookie: cookies.get(fixtures.outsider.email),
      });

      assert.equal(
        afterRead.body.notifications.some(
          (item) => item.conversation?._id === conversationId
        ),
        false,
        "после прочтения беседы её уведомление не висит в колокольчике"
      );
    } finally {
      listener.close();
    }
  });

  test("task list supports priority, assignee and due-date filters", async () => {
    const extra = await Task.create([
      {
        title: "Фильтр: низкий приоритет без срока",
        team: [fixtures.outsider._id],
        project: fixtures.project._id,
        priority: "low",
        stage: "todo",
      },
      {
        title: "Фильтр: срок на этой неделе",
        team: [fixtures.employee._id],
        project: fixtures.project._id,
        priority: "medium",
        stage: "todo",
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      },
    ]);

    const list = async (query) => {
      const { response, body } = await request(`/task?${query}`, {
        cookie: cookies.get(fixtures.admin.email),
      });

      assert.equal(response.status, 200, JSON.stringify(body));
      return body.tasks;
    };

    const lowPriority = await list("priority=low");
    assert.ok(lowPriority.every((task) => task.priority === "low"));
    assert.ok(lowPriority.some((task) => task._id === extra[0]._id.toString()));

    const dueThisWeek = await list("due=week");
    assert.ok(dueThisWeek.some((task) => task._id === extra[1]._id.toString()));
    assert.equal(
      dueThisWeek.some((task) => task._id === extra[0]._id.toString()),
      false,
      "задача без срока не попадает в фильтр по неделе"
    );

    const withoutDue = await list("due=none");
    assert.ok(withoutDue.every((task) => !task.dueDate));

    const overdue = await list("due=overdue");
    assert.ok(
      overdue.every((task) => task.stage !== "completed" && new Date(task.dueDate) < new Date())
    );

    const byAssignee = await list(`assignee=${fixtures.outsider._id}`);
    assert.ok(
      byAssignee.every((task) =>
        task.team.some((member) => member._id === fixtures.outsider.id)
      )
    );

    // "me" подставляет пользователя из сессии.
    const mine = await request("/task?assignee=me", {
      cookie: cookies.get(fixtures.employee.email),
    });
    assert.ok(
      mine.body.tasks.every((task) =>
        task.team.some((member) => member._id === fixtures.employee.id)
      )
    );

    const badPriority = await request("/task?priority=urgent", {
      cookie: cookies.get(fixtures.admin.email),
    });
    assert.equal(badPriority.response.status, 400);

    const badDue = await request("/task?due=tomorrow", {
      cookie: cookies.get(fixtures.admin.email),
    });
    assert.equal(badDue.response.status, 400);

    await Task.deleteMany({ _id: { $in: extra.map((task) => task._id) } });
  });

  test("task search covers description, project code and assignee", async () => {
    const search = async (query) => {
      const { body } = await request(`/task?search=${encodeURIComponent(query)}`, {
        cookie: cookies.get(fixtures.admin.email),
      });

      return body.tasks.map((task) => task._id);
    };

    const taskId = fixtures.task.id;

    // Раньше искалось только по названию, этапу и приоритету.
    assert.ok((await search("integration fixture")).includes(taskId), "по описанию");
    assert.ok((await search("ITEST")).includes(taskId), "по коду проекта");
    assert.ok((await search("Integration Project")).includes(taskId), "по имени проекта");
    assert.ok((await search("Employee User")).includes(taskId), "по имени исполнителя");
    assert.ok((await search("Integration Task")).includes(taskId), "по названию");
    assert.equal((await search("несуществующийзапрос")).length, 0);
  });

  test("tasks without a project show up as a virtual portfolio entry", async () => {
    const orphan = await Task.create({
      title: "Задача вне проектов",
      team: [fixtures.employee._id],
      stage: "todo",
      priority: "high",
      dueDate: new Date("2020-01-01"),
    });

    try {
      const { response, body } = await request("/project/portfolio/summary", {
        cookie: cookies.get(fixtures.admin.email),
      });

      assert.equal(response.status, 200, JSON.stringify(body));

      const virtual = body.projects.find((project) => project.isVirtual);

      assert.ok(virtual, "виртуальная строка должна появиться");
      assert.equal(virtual.name, "Без проекта");
      assert.equal(virtual.metrics.totalTasks, 1);
      assert.equal(virtual.portfolio.overdueTasks, 1);
      // Виртуальная строка не проект и не должна раздувать счётчик проектов.
      assert.equal(
        body.summary.totalProjects,
        body.projects.filter((project) => !project.isVirtual).length
      );

      const list = await request("/task?project=none", {
        cookie: cookies.get(fixtures.admin.email),
      });

      assert.equal(list.response.status, 200);
      assert.ok(list.body.tasks.some((task) => task._id === orphan._id.toString()));
      assert.ok(
        list.body.tasks.every((task) => !task.project),
        "в выборке не должно быть задач с проектом"
      );

      // Посторонний не должен видеть чужие задачи вне проектов.
      const outsiderList = await request("/task?project=none", {
        cookie: cookies.get(fixtures.outsider.email),
      });

      assert.equal(
        outsiderList.body.tasks.some((task) => task._id === orphan._id.toString()),
        false
      );
    } finally {
      await Task.findByIdAndDelete(orphan._id);
    }
  });

  test("task due date is optional and can be cleared", async () => {
    const created = await request("/task/create", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      body: {
        title: "Задача без срока",
        team: [fixtures.employee._id],
        project: fixtures.project.id,
      },
    });

    assert.equal(created.response.status, 200, JSON.stringify(created.body));

    const withoutDue = await Task.findById(created.body.task._id).select(
      "dueDate createdAt"
    );

    // Раньше сюда молча подставлялась текущая дата, и задача сразу «имела срок».
    assert.equal(withoutDue.dueDate, undefined);
    assert.ok(withoutDue.createdAt, "дата создания проставляется всегда");

    const withDue = await request(`/task/update/${created.body.task._id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: { dueDate: "2026-09-01" },
    });

    assert.equal(withDue.response.status, 200, JSON.stringify(withDue.body));
    assert.equal(
      (await Task.findById(created.body.task._id)).dueDate.toISOString().slice(0, 10),
      "2026-09-01"
    );

    const cleared = await request(`/task/update/${created.body.task._id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: { dueDate: "" },
    });

    assert.equal(cleared.response.status, 200, JSON.stringify(cleared.body));
    assert.equal(
      (await Task.findById(created.body.task._id)).dueDate,
      undefined,
      "пустое значение должно очищать срок"
    );

    await Task.findByIdAndDelete(created.body.task._id);
  });

  test("uploads accept whitelisted files and reject the rest", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64"
    );
    const form = new FormData();
    form.append("files", new Blob([png], { type: "image/png" }), "отчёт.png");

    const { response, body } = await request("/upload", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      headers: {},
      rawBody: form,
    });

    assert.equal(response.status, 201, JSON.stringify(body));
    assert.equal(body.files.length, 1);
    // Имя не должно превратиться в мохибейк из-за latin1 в multer.
    assert.equal(body.files[0].name, "отчёт.png");
    assert.match(body.files[0].url, /^\/uploads\/[\w-]+\.png$/);

    const executableForm = new FormData();
    executableForm.append(
      "files",
      new Blob([Buffer.from("MZ")], { type: "application/x-msdownload" }),
      "payload.exe"
    );

    const rejected = await request("/upload", {
      method: "POST",
      cookie: cookies.get(fixtures.manager.email),
      headers: {},
      rawBody: executableForm,
    });

    assert.equal(rejected.response.status, 400);
    assert.match(rejected.body.message, /Недопустимый тип файла/);

    const anonymous = await request("/upload", {
      method: "POST",
      headers: {},
      rawBody: new FormData(),
    });

    assert.equal(anonymous.response.status, 401);

    // Уборка: файл нужен только на время проверки.
    const { removeLocalUpload } = await import("../utils/uploads.js");
    await removeLocalUpload(body.files[0].url);
  });

  test("task rejects attachment links that are not uploads or http urls", async () => {
    const { response, body } = await request(`/task/update/${fixtures.task.id}`, {
      method: "PUT",
      cookie: cookies.get(fixtures.manager.email),
      body: { assets: ["javascript:alert(1)"] },
    });

    assert.equal(response.status, 400, JSON.stringify(body));
    assert.match(body.message, /Недопустимая ссылка на вложение/);
  });

  test("project risks are computed on the server for everyone with access", async () => {
    const { response, body } = await request(`/project/${fixtures.project.id}/risks`, {
      cookie: cookies.get(fixtures.manager.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));
    assert.ok(Array.isArray(body.risks) && body.risks.length > 0);
    assert.ok(body.risks.every((risk) => risk.tone && risk.title && risk.text));
    assert.equal(typeof body.counters.openTasks, "number");
    assert.equal(typeof body.counters.overdueTasks, "number");
    assert.equal(typeof body.reviewCounts.pending, "number");

    const outsiderResult = await request(`/project/${fixtures.project.id}/risks`, {
      cookie: cookies.get(fixtures.outsider.email),
    });

    assert.equal(outsiderResult.response.status, 403);
  });

  test("task list is paginated and reports totals", async () => {
    const extraTasks = await Task.insertMany(
      Array.from({ length: 5 }, (_, index) => ({
        title: `Pagination task ${index}`,
        team: [fixtures.employee._id],
        project: fixtures.project._id,
        stage: "todo",
      }))
    );

    try {
      const firstPage = await request("/task?limit=2&page=1", {
        cookie: cookies.get(fixtures.admin.email),
      });

      assert.equal(firstPage.response.status, 200, JSON.stringify(firstPage.body));
      assert.equal(firstPage.body.tasks.length, 2);
      assert.equal(firstPage.body.limit, 2);
      assert.equal(firstPage.body.page, 1);
      assert.ok(firstPage.body.total >= 6);
      assert.equal(firstPage.body.hasMore, true);

      const secondPage = await request("/task?limit=2&page=2", {
        cookie: cookies.get(fixtures.admin.email),
      });

      const firstIds = firstPage.body.tasks.map((task) => task._id);
      const secondIds = secondPage.body.tasks.map((task) => task._id);

      assert.equal(secondPage.body.page, 2);
      assert.equal(
        firstIds.some((id) => secondIds.includes(id)),
        false,
        "страницы не должны пересекаться"
      );

      const lastPage = await request(
        `/task?limit=100&page=${Math.ceil(firstPage.body.total / 100)}`,
        { cookie: cookies.get(fixtures.admin.email) }
      );

      assert.equal(lastPage.body.hasMore, false);

      const badLimit = await request("/task?limit=5000", {
        cookie: cookies.get(fixtures.admin.email),
      });

      assert.equal(badLimit.response.status, 400);
      assert.match(badLimit.body.message, /Размер страницы/);
    } finally {
      await Task.deleteMany({ _id: { $in: extraTasks.map((task) => task._id) } });
    }
  });

  test("team list is paginated and keeps the total count", async () => {
    const { response, body } = await request("/user/get-team?limit=2&page=1", {
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));
    assert.ok(Array.isArray(body.users));
    assert.equal(body.users.length, 2);
    assert.ok(body.total >= 6, "total должен считать всю команду, а не страницу");
    assert.equal(body.users[0].password, undefined);
  });

  test("dashboard aggregates match the underlying task data", async () => {
    const { response, body } = await request("/task/dashboard", {
      cookie: cookies.get(fixtures.admin.email),
    });

    assert.equal(response.status, 200, JSON.stringify(body));

    const tasks = await Task.find({ isTrashed: false }).select(
      "stage priority dueDate clientReview"
    );
    const expectedByStage = tasks.reduce((result, task) => {
      result[task.stage] = (result[task.stage] || 0) + 1;
      return result;
    }, {});

    assert.equal(body.totalTasks, tasks.length);
    assert.deepEqual(body.tasks, expectedByStage);
    assert.equal(body.last10Task.length, Math.min(10, tasks.length));
    // График приходит по всем приоритетам, включая нулевые.
    assert.deepEqual(
      body.graphData.map((item) => item.name).sort(),
      ["high", "low", "medium", "normal"]
    );
    assert.equal(
      body.graphData.reduce((sum, item) => sum + item.total, 0),
      tasks.length
    );

    const expectedOverdue = tasks.filter(
      (task) => task.stage !== "completed" && task.dueDate && task.dueDate < new Date()
    ).length;

    assert.equal(body.analytics.overdueTasks, expectedOverdue);
    assert.equal(
      body.analytics.clientReview["not requested"] +
        body.analytics.clientReview.pending +
        body.analytics.clientReview.approved +
        body.analytics.clientReview["changes requested"],
      tasks.length
    );
  });

  test("expensive AI endpoints are rate limited", async () => {
    const originalOpenAIKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const statuses = [];

      for (let attempt = 0; attempt < 12; attempt += 1) {
        const { response } = await request(`/project/${fixtures.project.id}/risk-analysis`, {
          method: "POST",
          cookie: cookies.get(fixtures.admin.email),
        });

        statuses.push(response.status);
      }

      assert.equal(statuses.filter((status) => status === 200).length, 10);
      assert.ok(statuses.includes(429), "после лимита должен приходить 429");
    } finally {
      if (originalOpenAIKey) {
        process.env.OPENAI_API_KEY = originalOpenAIKey;
      }
    }
  });
});
