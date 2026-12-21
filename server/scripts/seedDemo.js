import "dotenv/config";
import mongoose from "mongoose";
import AuditLog from "../models/auditLogModel.js";
import Notice from "../models/notis.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";

const DEMO_PASSWORD = process.env.DEMO_PASSWORD;
if (process.env.NODE_ENV === "production" || !DEMO_PASSWORD || DEMO_PASSWORD.length < 16) {
  throw new Error("Use a development database and set DEMO_PASSWORD (at least 16 characters) in server/.env");
}

const ensureUser = async ({
  capacity = 5,
  email,
  name,
  role,
  skills = [],
  systemRole,
  title,
}) => {
  const existing = await User.findOne({ email });

  if (existing) {
    existing.capacity = capacity;
    existing.name = name;
    existing.role = role;
    existing.skills = skills.map((name) => ({ name }));
    existing.systemRole = systemRole;
    existing.title = title;
    existing.isAdmin = systemRole === "admin";
    existing.isActive = true;
    await existing.save();
    return existing;
  }

  return User.create({
    email,
    isAdmin: systemRole === "admin",
    name,
    password: DEMO_PASSWORD,
    capacity,
    role,
    skills: skills.map((name) => ({ name })),
    systemRole,
    title,
  });
};

const createTask = (payload) => Task.create(payload);

if (!process.env.MONGODB_URI) {
  console.error("Missing MONGODB_URI");
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URI);

  const [admin, manager, employee, qa, client] = await Promise.all([
    ensureUser({
      email: "demo.admin@example.com",
      name: "Demo Admin",
      role: "Admin",
      skills: ["Project Management", "Risk Analysis", "Delivery"],
      systemRole: "admin",
      title: "System Administrator",
    }),
    ensureUser({
      email: "demo.manager@example.com",
      name: "Demo Manager",
      role: "Manager",
      skills: ["Backend", "Node.js", "Planning", "Client Communication"],
      systemRole: "manager",
      title: "Project Manager",
    }),
    ensureUser({
      email: "demo.employee@example.com",
      name: "Demo Developer",
      role: "Frontend",
      skills: ["React", "UI", "Tailwind", "Customer Portal"],
      systemRole: "employee",
      title: "Frontend Developer",
    }),
    ensureUser({
      email: "demo.qa@example.com",
      name: "Demo QA",
      role: "QA",
      skills: ["QA", "Testing", "Acceptance", "Regression"],
      systemRole: "employee",
      title: "QA Engineer",
    }),
    ensureUser({
      email: "demo.client@example.com",
      name: "Demo Client",
      role: "Client",
      skills: ["Acceptance", "Business Review"],
      systemRole: "client",
      title: "Customer",
    }),
  ]);

  const oldProjects = await Project.find({ code: /^DEMO/ }).select("_id");
  const oldProjectIds = oldProjects.map((project) => project._id);

  if (oldProjectIds.length) {
    const oldTasks = await Task.find({ project: { $in: oldProjectIds } }).select("_id");
    const oldTaskIds = oldTasks.map((task) => task._id);
    await Promise.all([
      Task.deleteMany({ project: { $in: oldProjectIds } }),
      Project.deleteMany({ _id: { $in: oldProjectIds } }),
      Notice.deleteMany({ task: { $in: oldTaskIds } }),
      AuditLog.deleteMany({ project: { $in: oldProjectIds } }),
    ]);
  }

  const project = await Project.create({
    name: "Demo Customer Portal",
    code: "DEMO-PORTAL",
    description: "Демонстрационный проект с клиентской приемкой, рисками и этапами.",
    status: "active",
    owner: admin._id,
    manager: manager._id,
    members: [admin._id, manager._id, employee._id, qa._id],
    clients: [client._id],
    startDate: new Date("2026-05-01"),
    endDate: new Date("2026-07-15"),
    budget: 950000,
    slaDays: 5,
    milestones: [
      {
        title: "Аналитика и прототип",
        status: "completed",
        dueDate: new Date("2026-05-20"),
        completedAt: new Date("2026-05-18"),
        order: 0,
      },
      {
        title: "Кабинет заказчика",
        status: "in progress",
        dueDate: new Date("2026-06-15"),
        order: 1,
      },
      {
        title: "Приемка и отчетность",
        status: "planned",
        dueDate: new Date("2026-07-01"),
        order: 2,
      },
    ],
  });

  const [acceptedTask, reviewTask, reworkTask, overdueTask] = await Promise.all([
    createTask({
      title: "Согласовать структуру клиентского отчета",
      description: "Подготовить PDF-ready отчет с ключевыми метриками.",
      project: project._id,
      team: [employee._id],
      stage: "completed",
      priority: "medium",
      dueDate: new Date("2026-05-20"),
      clientReview: {
        status: "approved",
        note: "Отчет принят заказчиком.",
        requestedBy: manager._id,
        requestedAt: new Date("2026-05-21"),
        reviewedBy: client._id,
        reviewedAt: new Date("2026-05-22"),
      },
    }),
    createTask({
      title: "Проверить форму клиентской приемки",
      description: "Клиент должен подтвердить задачу или запросить доработки.",
      project: project._id,
      team: [qa._id],
      stage: "completed",
      priority: "high",
      dueDate: new Date("2026-06-03"),
      clientReview: {
        status: "pending",
        note: "Готово к проверке заказчиком.",
        requestedBy: manager._id,
        requestedAt: new Date("2026-06-04"),
      },
    }),
    createTask({
      title: "Доработать SLA-индикаторы",
      description: "Добавить пояснения по просрочкам и задачам в зоне риска.",
      project: project._id,
      team: [employee._id],
      stage: "in progress",
      priority: "high",
      dueDate: new Date("2026-06-01"),
      clientReview: {
        status: "changes requested",
        note: "Нужно понятнее показать причины риска.",
        requestedBy: manager._id,
        requestedAt: new Date("2026-06-01"),
        reviewedBy: client._id,
        reviewedAt: new Date("2026-06-02"),
      },
    }),
    createTask({
      title: "Настроить демо-данные для защиты",
      description: "Создать сценарий с проектом, клиентом, приемкой и рисками.",
      project: project._id,
      team: [qa._id],
      stage: "todo",
      priority: "normal",
      dueDate: new Date("2026-05-10"),
    }),
  ]);

  await Notice.create({
    team: [manager._id, employee._id],
    text: `Клиент запросил доработки по задаче "${reworkTask.title}".`,
    task: reworkTask._id,
    notiType: "alert",
  });

  await AuditLog.create([
    {
      action: "project.created",
      actor: admin._id,
      entity: project._id,
      entityType: "project",
      message: `Демо-проект "${project.name}" создан`,
      project: project._id,
    },
    {
      action: "task.clientReview.updated",
      actor: client._id,
      entity: acceptedTask._id,
      entityType: "task",
      message: `Клиент принял задачу "${acceptedTask.title}"`,
      project: project._id,
      task: acceptedTask._id,
    },
    {
      action: "task.clientReview.updated",
      actor: client._id,
      entity: reworkTask._id,
      entityType: "task",
      message: `Клиент запросил доработки по задаче "${reworkTask.title}"`,
      project: project._id,
      task: reworkTask._id,
    },
    {
      action: "task.created",
      actor: manager._id,
      entity: overdueTask._id,
      entityType: "task",
      message: `Создана задача "${overdueTask.title}"`,
      project: project._id,
      task: overdueTask._id,
    },
  ]);

  console.log("Demo data created.");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
