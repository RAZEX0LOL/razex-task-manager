import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import OpenAI from "openai";
import AuditLog from "../models/auditLogModel.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import {
  canAccessProject,
  canManageProject,
  isAdminUser,
  normalizeIds,
  toId,
} from "../utils/accessControl.js";
import {
  escapeRegex,
  isNonEmptyString,
  isValidObjectId,
  normalizeObjectIds,
  normalizeOptionalObjectId,
  parseNonNegativeNumber,
  parseOptionalDate,
  sendValidationError,
} from "../utils/validation.js";
import createAuditLog from "../utils/auditLog.js";

const PROJECT_STATUSES = ["planning", "active", "on hold", "completed", "archived"];
const MILESTONE_STATUSES = ["planned", "in progress", "completed", "blocked"];

const normalizeProjectStatus = (value, fallback = "planning") => {
  if (value === undefined || value === null || value === "") return fallback;

  const normalized = value?.toString?.().trim().toLowerCase();
  return PROJECT_STATUSES.includes(normalized) ? normalized : null;
};

const normalizeMilestoneStatus = (value, fallback = "planned") => {
  if (value === undefined || value === null || value === "") return fallback;

  const normalized = value?.toString?.().trim().toLowerCase();
  return MILESTONE_STATUSES.includes(normalized) ? normalized : null;
};

const normalizeMilestones = (milestones = []) => {
  if (!Array.isArray(milestones)) {
    return { error: "Этапы должны быть списком" };
  }

  const normalized = [];

  for (const [index, milestone] of milestones.entries()) {
    if (!isNonEmptyString(milestone?.title)) {
      return { error: `Milestone ${index + 1} title is required` };
    }

    const status = normalizeMilestoneStatus(milestone.status);

    if (!status) {
      return { error: `Invalid milestone status at item ${index + 1}` };
    }

    const parsedDueDate = parseOptionalDate(milestone.dueDate, "milestone dueDate");

    if (parsedDueDate.error) {
      return { error: parsedDueDate.error };
    }

    const parsedCompletedAt = parseOptionalDate(
      milestone.completedAt,
      "milestone completedAt"
    );

    if (parsedCompletedAt.error) {
      return { error: parsedCompletedAt.error };
    }

    const completedAt =
      status === "completed" ? parsedCompletedAt.date || new Date() : undefined;

    normalized.push({
      ...(isValidObjectId(milestone._id) ? { _id: milestone._id } : {}),
      title: milestone.title.trim(),
      description: milestone.description?.toString?.().trim() || "",
      status,
      dueDate: parsedDueDate.date,
      completedAt,
      order: Number.isFinite(Number(milestone.order))
        ? Number(milestone.order)
        : index,
    });
  }

  return { milestones: normalized };
};

const getChangedFields = (before, after, fields) =>
  fields
    .filter((field) => before[field]?.toString?.() !== after[field]?.toString?.())
    .map((field) => ({
      field,
      from: before[field],
      to: after[field],
    }));

const createOpenAIClient = () =>
  process.env.OPENAI_API_KEY
    ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    : null;

const normalizeRecommendations = (recommendations) => {
  if (Array.isArray(recommendations)) {
    return recommendations
      .map((item) => item?.toString?.().trim())
      .filter(Boolean);
  }

  if (typeof recommendations === "string") {
    return recommendations
      .split(/\n|;/)
      .map((item) => item.replace(/^[-\d.)\s]+/, "").trim())
      .filter(Boolean);
  }

  return [];
};

const parseRiskAnalysisContent = (content, fallback) => {
  const text = content?.toString?.().trim() || "";

  if (!text) {
    return {
      summary: fallback.summary,
      recommendations: fallback.recommendations,
    };
  }

  const withoutFence = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const jsonStart = withoutFence.indexOf("{");
  const jsonEnd = withoutFence.lastIndexOf("}");
  const candidate =
    jsonStart >= 0 && jsonEnd > jsonStart
      ? withoutFence.slice(jsonStart, jsonEnd + 1)
      : withoutFence;

  try {
    const parsed = JSON.parse(candidate);
    const recommendations = normalizeRecommendations(parsed.recommendations);

    return {
      summary: parsed.summary?.toString?.().trim() || fallback.summary,
      recommendations: recommendations.length
        ? recommendations
        : fallback.recommendations,
    };
  } catch {
    const looksLikeJson = withoutFence.startsWith("{") || withoutFence.startsWith("[");

    return {
      summary: looksLikeJson ? fallback.summary : withoutFence,
      recommendations: fallback.recommendations,
    };
  }
};

const projectPopulate = [
  { path: "owner", select: "name title role systemRole email" },
  { path: "manager", select: "name title role systemRole email" },
  { path: "members", select: "name title role systemRole email" },
  { path: "clients", select: "name title role systemRole email" },
];

const getProjectVisibilityQuery = (user) => {
  if (isAdminUser(user)) return {};

  const userId = user.userId;
  return {
    $or: [
      { owner: userId },
      { manager: userId },
      { members: userId },
      { clients: userId },
    ],
  };
};

const getProjectMetrics = async (projectIds) => {
  const ids = normalizeIds(projectIds);
  if (!ids.length) return new Map();

  const objectIds = ids.map((id) => new mongoose.Types.ObjectId(id));
  const rows = await Task.aggregate([
    {
      $match: {
        project: { $in: objectIds },
        isTrashed: false,
      },
    },
    {
      $group: {
        _id: { project: "$project", stage: "$stage" },
        total: { $sum: 1 },
      },
    },
  ]);

  const metrics = new Map();

  rows.forEach((row) => {
    const projectId = row._id.project.toString();
    const current = metrics.get(projectId) || {
      totalTasks: 0,
      stages: { todo: 0, "in progress": 0, completed: 0 },
      completionPercent: 0,
    };

    current.totalTasks += row.total;
    current.stages[row._id.stage] = row.total;
    metrics.set(projectId, current);
  });

  metrics.forEach((metric) => {
    metric.completionPercent = metric.totalTasks
      ? Math.round(((metric.stages.completed || 0) / metric.totalTasks) * 100)
      : 0;
  });

  return metrics;
};

const withMetrics = (project, metrics) => {
  const data = project.toObject ? project.toObject() : project;
  data.metrics = metrics.get(toId(project._id)) || {
    totalTasks: 0,
    stages: { todo: 0, "in progress": 0, completed: 0 },
    completionPercent: 0,
  };
  return data;
};

const getReviewCounts = (tasks = []) =>
  tasks.reduce(
    (result, task) => {
      const status = task.clientReview?.status || "not requested";
      result[status] = (result[status] || 0) + 1;
      return result;
    },
    {
      "not requested": 0,
      pending: 0,
      approved: 0,
      "changes requested": 0,
    }
  );

const getMilestoneCounts = (milestones = []) =>
  milestones.reduce(
    (result, milestone) => {
      result[milestone.status] = (result[milestone.status] || 0) + 1;
      return result;
    },
    {
      planned: 0,
      "in progress": 0,
      completed: 0,
      blocked: 0,
    }
  );

const getProjectHealth = ({ completionPercent, dueSoonTasks, overdueTasks, reviewCounts }) => {
  if (overdueTasks > 0 || reviewCounts["changes requested"] > 0) {
    return "critical";
  }

  if (dueSoonTasks > 0 || reviewCounts.pending > 0 || completionPercent < 50) {
    return "attention";
  }

  return "healthy";
};

const enrichProjectsForPortfolio = async (projects) => {
  const projectIds = projects.map((project) => project._id);
  const metrics = await getProjectMetrics(projectIds);
  const tasks = await Task.find({
    project: { $in: projectIds },
    isTrashed: false,
  }).select("project stage priority dueDate clientReview");
  const now = new Date();
  const nextWeek = new Date(now);
  nextWeek.setDate(now.getDate() + 7);
  const tasksByProject = new Map();

  tasks.forEach((task) => {
    const projectId = task.project?.toString();
    const list = tasksByProject.get(projectId) || [];
    list.push(task);
    tasksByProject.set(projectId, list);
  });

  return projects.map((project) => {
    const projectTasks = tasksByProject.get(project._id.toString()) || [];
    const projectMetrics = metrics.get(project._id.toString()) || {
      totalTasks: 0,
      stages: { todo: 0, "in progress": 0, completed: 0 },
      completionPercent: 0,
    };
    const openTasks = projectTasks.filter((task) => task.stage !== "completed");
    const overdueTasks = openTasks.filter(
      (task) => task.dueDate && task.dueDate < now
    ).length;
    const dueSoonTasks = openTasks.filter(
      (task) => task.dueDate && task.dueDate >= now && task.dueDate <= nextWeek
    ).length;
    const reviewCounts = getReviewCounts(projectTasks);
    const milestoneCounts = getMilestoneCounts(project.milestones || []);

    return {
      ...withMetrics(project, metrics),
      portfolio: {
        dueSoonTasks,
        health: getProjectHealth({
          completionPercent: projectMetrics.completionPercent,
          dueSoonTasks,
          overdueTasks,
          reviewCounts,
        }),
        milestoneCounts,
        overdueTasks,
        reviewCounts,
      },
    };
  });
};

// Задачи без проекта иначе не попадают ни в один разрез: ни в портфель,
// ни в метрики. Собираем их в отдельную виртуальную строку.
const buildUnassignedPortfolioEntry = async (user) => {
  const query = { project: { $in: [null, undefined] }, isTrashed: false };

  if (!isAdminUser(user)) {
    query.team = user.userId;
  }

  const tasks = await Task.find(query).select("stage priority dueDate clientReview");

  if (!tasks.length) return null;

  const now = new Date();
  const nextWeek = new Date(now);
  nextWeek.setDate(now.getDate() + 7);

  const stages = { todo: 0, "in progress": 0, completed: 0 };
  tasks.forEach((task) => {
    stages[task.stage] = (stages[task.stage] || 0) + 1;
  });

  const openTasks = tasks.filter((task) => task.stage !== "completed");
  const overdueTasks = openTasks.filter(
    (task) => task.dueDate && task.dueDate < now
  ).length;
  const dueSoonTasks = openTasks.filter(
    (task) => task.dueDate && task.dueDate >= now && task.dueDate <= nextWeek
  ).length;
  const reviewCounts = getReviewCounts(tasks);
  const completionPercent = tasks.length
    ? Math.round((stages.completed / tasks.length) * 100)
    : 0;

  return {
    _id: "unassigned",
    isVirtual: true,
    name: "Без проекта",
    code: "",
    description: "Задачи, не привязанные ни к одному проекту",
    status: "active",
    members: [],
    clients: [],
    milestones: [],
    metrics: { totalTasks: tasks.length, stages, completionPercent },
    portfolio: {
      dueSoonTasks,
      health: getProjectHealth({
        completionPercent,
        dueSoonTasks,
        overdueTasks,
        reviewCounts,
      }),
      milestoneCounts: getMilestoneCounts([]),
      overdueTasks,
      reviewCounts,
    },
  };
};

const createProject = asyncHandler(async (req, res) => {
  const {
    name,
    code,
    description,
    status,
    manager,
    members,
    clients,
    startDate,
    endDate,
    budget,
    slaDays,
    milestones,
  } = req.body;

  if (!isNonEmptyString(name)) {
    return sendValidationError(res, "Укажите название проекта");
  }

  const projectStatus = normalizeProjectStatus(status);

  if (!projectStatus) {
    return sendValidationError(res, "Некорректный статус проекта");
  }

  const managerResult = normalizeOptionalObjectId(
    manager || req.user.userId,
    "manager"
  );
  const membersResult = normalizeObjectIds(members, "members");
  const clientsResult = normalizeObjectIds(clients, "clients");
  const parsedStartDate = parseOptionalDate(startDate, "startDate");
  const parsedEndDate = parseOptionalDate(endDate, "endDate");
  const parsedBudget = parseNonNegativeNumber(budget, "budget");
  const parsedSlaDays = parseNonNegativeNumber(slaDays, "slaDays");
  const milestonesResult =
    milestones !== undefined ? normalizeMilestones(milestones) : { milestones: [] };

  const validationError =
    managerResult.error ||
    membersResult.error ||
    clientsResult.error ||
    parsedStartDate.error ||
    parsedEndDate.error ||
    parsedBudget.error ||
    parsedSlaDays.error ||
    milestonesResult.error;

  if (validationError) {
    return sendValidationError(res, validationError);
  }

  if (parsedSlaDays.value !== undefined && parsedSlaDays.value < 1) {
    return sendValidationError(res, "SLA должен быть больше нуля");
  }

  if (
    parsedStartDate.date &&
    parsedEndDate.date &&
    parsedStartDate.date > parsedEndDate.date
  ) {
    return sendValidationError(res, "Дата начала не может быть позже даты завершения");
  }

  const managerId = managerResult.id || req.user.userId;

  if (!isAdminUser(req.user) && managerId !== toId(req.user.userId)) {
    return res.status(403).json({
      status: false,
      message: "Назначать руководителя проекта может только администратор",
    });
  }

  const memberIds = normalizeIds([membersResult.ids, managerId, req.user.userId]);

  const project = await Project.create({
    name: name.trim(),
    code: isNonEmptyString(code) ? code.trim() : code,
    description,
    status: projectStatus,
    owner: req.user.userId,
    manager: managerId,
    members: memberIds,
    clients: clientsResult.ids,
    startDate: parsedStartDate.date,
    endDate: parsedEndDate.date,
    budget: parsedBudget.value ?? 0,
    slaDays: parsedSlaDays.value ?? 7,
    milestones: milestonesResult.milestones,
  });

  await createAuditLog({
    action: "project.created",
    actor: req.user.userId,
    entity: project._id,
    entityType: "project",
    message: `Проект "${project.name}" создан`,
    project: project._id,
  });

  const populatedProject = await Project.findById(project._id).populate(projectPopulate);
  const metrics = await getProjectMetrics([project._id]);

  res.status(201).json({
    status: true,
    message: "Проект создан",
    project: withMetrics(populatedProject, metrics),
  });
});

const getProjects = asyncHandler(async (req, res) => {
  const { status, search, includeArchived } = req.query;
  const conditions = [];

  if (includeArchived !== "true") {
    conditions.push({ isArchived: false });
  }

  if (status) {
    const projectStatus = normalizeProjectStatus(status);

    if (!projectStatus) {
      return sendValidationError(res, "Некорректный статус проекта");
    }

    conditions.push({ status: projectStatus });
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search.toString().trim()), "i");
    conditions.push({
      $or: [{ name: regex }, { code: regex }, { description: regex }],
    });
  }

  const visibilityQuery = getProjectVisibilityQuery(req.user);
  if (Object.keys(visibilityQuery).length) {
    conditions.push(visibilityQuery);
  }

  const query = conditions.length ? { $and: conditions } : {};
  const projects = await Project.find(query)
    .populate(projectPopulate)
    .sort({ updatedAt: -1 });
  const metrics = await getProjectMetrics(projects.map((project) => project._id));

  res.status(200).json({
    status: true,
    projects: projects.map((project) => withMetrics(project, metrics)),
  });
});

const getPortfolio = asyncHandler(async (req, res) => {
  const visibilityQuery = getProjectVisibilityQuery(req.user);
  const query = {
    isArchived: false,
    ...(Object.keys(visibilityQuery).length ? visibilityQuery : {}),
  };
  const projects = await Project.find(query)
    .populate(projectPopulate)
    .sort({ updatedAt: -1 });
  const portfolioProjects = await enrichProjectsForPortfolio(projects);
  const unassigned = await buildUnassignedPortfolioEntry(req.user);

  if (unassigned) {
    portfolioProjects.push(unassigned);
  }

  const summary = portfolioProjects.reduce(
    (result, project) => {
      // Виртуальная строка не должна раздувать количество проектов.
      if (!project.isVirtual) result.totalProjects += 1;
      result.totalTasks += project.metrics.totalTasks || 0;
      result.overdueTasks += project.portfolio.overdueTasks || 0;
      result.pendingReview += project.portfolio.reviewCounts.pending || 0;
      result.changesRequested +=
        project.portfolio.reviewCounts["changes requested"] || 0;
      result.health[project.portfolio.health] += 1;
      return result;
    },
    {
      totalProjects: 0,
      totalTasks: 0,
      overdueTasks: 0,
      pendingReview: 0,
      changesRequested: 0,
      health: { healthy: 0, attention: 0, critical: 0 },
    }
  );

  res.status(200).json({
    status: true,
    projects: portfolioProjects,
    summary,
  });
});

const getProject = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return sendValidationError(res, "Некорректный идентификатор проекта");
  }

  const project = await Project.findById(req.params.id).populate(projectPopulate);

  if (!project) {
    return res.status(404).json({ status: false, message: "Проект не найден" });
  }

  if (!canAccessProject(project, req.user)) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const metrics = await getProjectMetrics([project._id]);

  res.status(200).json({
    status: true,
    project: withMetrics(project, metrics),
  });
});

const updateProject = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return sendValidationError(res, "Некорректный идентификатор проекта");
  }

  const project = await Project.findById(req.params.id);

  if (!project) {
    return res.status(404).json({ status: false, message: "Проект не найден" });
  }

  if (!canManageProject(project, req.user)) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const {
    name,
    code,
    description,
    status,
    manager,
    members,
    clients,
    startDate,
    endDate,
    budget,
    slaDays,
    milestones,
  } = req.body;
  const before = project.toObject();

  if (name !== undefined) {
    if (!isNonEmptyString(name)) {
      return sendValidationError(res, "Укажите название проекта");
    }

    project.name = name.trim();
  }

  project.code = code !== undefined && code !== null ? code.trim?.() || code : project.code;
  project.description = description ?? project.description;

  if (status !== undefined) {
    const projectStatus = normalizeProjectStatus(status, project.status);

    if (!projectStatus) {
      return sendValidationError(res, "Некорректный статус проекта");
    }

    project.status = projectStatus;
    project.isArchived = projectStatus === "archived" ? true : project.isArchived;
  }

  const parsedStartDate = parseOptionalDate(startDate, "startDate");
  const parsedEndDate = parseOptionalDate(endDate, "endDate");
  const parsedBudget = parseNonNegativeNumber(budget, "budget");
  const parsedSlaDays = parseNonNegativeNumber(slaDays, "slaDays");
  const milestonesResult =
    milestones !== undefined ? normalizeMilestones(milestones) : {};
  const validationError =
    parsedStartDate.error ||
    parsedEndDate.error ||
    parsedBudget.error ||
    parsedSlaDays.error ||
    milestonesResult.error;

  if (validationError) {
    return sendValidationError(res, validationError);
  }

  if (parsedSlaDays.value !== undefined && parsedSlaDays.value < 1) {
    return sendValidationError(res, "SLA должен быть больше нуля");
  }

  const candidateStartDate = parsedStartDate.date || project.startDate;
  const candidateEndDate = parsedEndDate.date || project.endDate;

  if (
    candidateStartDate &&
    candidateEndDate &&
    candidateStartDate > candidateEndDate
  ) {
    return sendValidationError(res, "Дата начала не может быть позже даты завершения");
  }

  project.startDate = parsedStartDate.date || project.startDate;
  project.endDate = parsedEndDate.date || project.endDate;
  project.budget = parsedBudget.value ?? project.budget;
  project.slaDays = parsedSlaDays.value ?? project.slaDays;

  if (manager !== undefined) {
    const managerResult = normalizeOptionalObjectId(manager, "manager");

    if (managerResult.error) {
      return sendValidationError(res, managerResult.error);
    }

    if (!isAdminUser(req.user) && managerResult.id !== toId(req.user.userId)) {
      return res.status(403).json({
        status: false,
        message: "Назначать руководителя проекта может только администратор",
      });
    }

    project.manager = managerResult.id || undefined;
    project.members = normalizeIds([
      project.members,
      project.owner,
      project.manager,
    ]);
  }

  if (members !== undefined) {
    const membersResult = normalizeObjectIds(members, "members");

    if (membersResult.error) {
      return sendValidationError(res, membersResult.error);
    }

    project.members = normalizeIds([
      membersResult.ids,
      project.owner,
      project.manager,
    ]);
  }

  if (clients !== undefined) {
    const clientsResult = normalizeObjectIds(clients, "clients");

    if (clientsResult.error) {
      return sendValidationError(res, clientsResult.error);
    }

    project.clients = clientsResult.ids;
  }

  if (milestones !== undefined) {
    project.milestones = milestonesResult.milestones;
  }

  await project.save();

  const changes = getChangedFields(before, project.toObject(), [
    "name",
    "code",
    "description",
    "status",
    "startDate",
    "endDate",
    "budget",
    "slaDays",
    "manager",
    "members",
    "clients",
  ]);

  if (milestones !== undefined) {
    changes.push({
      field: "milestones",
      from: before.milestones,
      to: project.milestones,
    });
  }

  if (changes.length) {
    await createAuditLog({
      action: "project.updated",
      actor: req.user.userId,
      changes,
      entity: project._id,
      entityType: "project",
      message: `Проект "${project.name}" обновлен`,
      project: project._id,
    });
  }

  const populatedProject = await Project.findById(project._id).populate(projectPopulate);
  const metrics = await getProjectMetrics([project._id]);

  res.status(200).json({
    status: true,
    message: "Проект обновлен",
    project: withMetrics(populatedProject, metrics),
  });
});

const updateProjectMilestones = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return sendValidationError(res, "Некорректный идентификатор проекта");
  }

  const project = await Project.findById(req.params.id);

  if (!project) {
    return res.status(404).json({ status: false, message: "Проект не найден" });
  }

  if (!canManageProject(project, req.user)) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const milestonesResult = normalizeMilestones(req.body.milestones || []);

  if (milestonesResult.error) {
    return sendValidationError(res, milestonesResult.error);
  }

  const before = project.toObject();
  project.milestones = milestonesResult.milestones;
  await project.save();

  await createAuditLog({
    action: "project.milestones.updated",
    actor: req.user.userId,
    changes: [
      {
        field: "milestones",
        from: before.milestones,
        to: project.milestones,
      },
    ],
    entity: project._id,
    entityType: "project",
    message: `Этапы проекта "${project.name}" обновлены`,
    project: project._id,
  });

  const populatedProject = await Project.findById(project._id).populate(projectPopulate);
  const metrics = await getProjectMetrics([project._id]);

  res.status(200).json({
    status: true,
    message: "Этапы проекта обновлены",
    project: withMetrics(populatedProject, metrics),
  });
});

const getProjectAudit = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return sendValidationError(res, "Некорректный идентификатор проекта");
  }

  const project = await Project.findById(req.params.id);

  if (!project) {
    return res.status(404).json({ status: false, message: "Проект не найден" });
  }

  if (!canAccessProject(project, req.user)) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const audit = await AuditLog.find({ project: project._id })
    .populate({ path: "actor", select: "name title email systemRole" })
    .populate({ path: "task", select: "title stage priority" })
    .sort({ createdAt: -1 })
    .limit(100);

  res.status(200).json({
    status: true,
    audit,
  });
});

// Единственная модель рисков проекта. Раньше та же логика была продублирована
// на клиенте в ProjectDetail, и две версии успели разойтись.
const buildProjectRiskModel = (project, tasks, metrics = {}) => {
  const now = new Date();
  const nextWeek = new Date(now);
  nextWeek.setDate(now.getDate() + 7);

  const openTasks = tasks.filter((task) => task.stage !== "completed");
  const overdueTasks = openTasks.filter((task) => task.dueDate && task.dueDate < now);
  const dueSoonTasks = openTasks.filter(
    (task) => task.dueDate && task.dueDate >= now && task.dueDate <= nextWeek
  );
  const highPriorityOpenTasks = openTasks.filter((task) => task.priority === "high");
  const changesRequested = tasks.filter(
    (task) => task.clientReview?.status === "changes requested"
  );
  const blockedMilestones = (project.milestones || []).filter(
    (milestone) => milestone.status === "blocked"
  );
  const endDate = project.endDate ? new Date(project.endDate) : null;
  const daysLeft = endDate
    ? Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    : null;
  const completionPercent = metrics.completionPercent || 0;
  const deadlinePressure =
    daysLeft !== null &&
    daysLeft <= 14 &&
    completionPercent < 80 &&
    project.status !== "completed";

  const risks = [];

  if (overdueTasks.length) {
    risks.push({
      tone: "danger",
      title: "Просроченные задачи",
      text: `${overdueTasks.length} открытых задач требуют пересмотра сроков или приоритетов.`,
      recommendation: "Пересмотреть сроки просроченных задач.",
    });
  }

  if (deadlinePressure) {
    risks.push({
      tone: "warning",
      title: "Близкий срок завершения",
      text: `До плановой даты осталось ${Math.max(
        daysLeft,
        0
      )} дней при прогрессе ${completionPercent}%.`,
      recommendation: "Согласовать объем работ или сдвинуть плановую дату.",
    });
  }

  if (highPriorityOpenTasks.length) {
    risks.push({
      tone: "warning",
      title: "Открыты задачи высокого приоритета",
      text: `${highPriorityOpenTasks.length} задач высокого приоритета еще не закрыты.`,
      recommendation: "Проверить владельцев задач высокого приоритета.",
    });
  }

  if (changesRequested.length) {
    risks.push({
      tone: "danger",
      title: "Клиент запросил доработки",
      text: `Доработки запрошены по ${changesRequested.length} задачам.`,
      recommendation: "Согласовать с клиентом план устранения замечаний.",
    });
  }

  if (blockedMilestones.length) {
    risks.push({
      tone: "warning",
      title: "Заблокированы этапы проекта",
      text: `Заблокировано этапов: ${blockedMilestones.length}.`,
      recommendation: "Разблокировать этапы или обновить план проекта.",
    });
  }

  if (!risks.length) {
    risks.push({
      tone: "success",
      title: "Критичных рисков не выявлено",
      text: "По текущим срокам и задачам нет явных просрочек или блокеров.",
    });
  }

  return {
    counters: {
      completionPercent,
      daysLeft,
      dueSoonTasks: dueSoonTasks.length,
      highPriorityOpenTasks: highPriorityOpenTasks.length,
      openTasks: openTasks.length,
      overdueTasks: overdueTasks.length,
      totalTasks: tasks.length,
    },
    reviewCounts: getReviewCounts(tasks),
    risks,
  };
};

const buildHeuristicRiskAnalysis = (project, tasks, metrics) => {
  const model = buildProjectRiskModel(project, tasks, metrics);

  return {
    source: "heuristic",
    summary: model.risks.map((risk) => risk.text).join(" "),
    recommendations: model.risks
      .map((risk) => risk.recommendation)
      .filter(Boolean),
  };
};

const getProjectRisks = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return sendValidationError(res, "Некорректный идентификатор проекта");
  }

  const project = await Project.findById(req.params.id);

  if (!project) {
    return res.status(404).json({ status: false, message: "Проект не найден" });
  }

  if (!canAccessProject(project, req.user)) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const tasks = await Task.find({ project: project._id, isTrashed: false }).select(
    "title stage priority dueDate clientReview"
  );
  const metrics = await getProjectMetrics([project._id]);
  const model = buildProjectRiskModel(
    project,
    tasks,
    metrics.get(project._id.toString())
  );

  res.status(200).json({ status: true, ...model });
});

const analyzeProjectRisk = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return sendValidationError(res, "Некорректный идентификатор проекта");
  }

  const project = await Project.findById(req.params.id).populate(projectPopulate);

  if (!project) {
    return res.status(404).json({ status: false, message: "Проект не найден" });
  }

  if (!canAccessProject(project, req.user)) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const tasks = await Task.find({ project: project._id, isTrashed: false }).select(
    "title stage priority dueDate clientReview"
  );
  const metrics = await getProjectMetrics([project._id]);
  const fallback = buildHeuristicRiskAnalysis(
    project,
    tasks,
    metrics.get(project._id.toString())
  );
  const openai = createOpenAIClient();

  if (!openai) {
    return res.status(200).json({ status: true, analysis: fallback });
  }

  try {
    const taskContext = tasks
      .map(
        (task) =>
          `- ${task.title}; статус: ${task.stage}; приоритет: ${task.priority}; срок: ${
            task.dueDate ? task.dueDate.toISOString().slice(0, 10) : "не указан"
          }; приемка: ${task.clientReview?.status || "not requested"}`
      )
      .join("\n");
    const milestoneContext = (project.milestones || [])
      .map(
        (milestone) =>
          `- ${milestone.title}; статус: ${milestone.status}; срок: ${
            milestone.dueDate ? milestone.dueDate.toISOString().slice(0, 10) : "не указан"
          }`
      )
      .join("\n");
    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
      messages: [
        {
          role: "system",
          content:
            'Ты проектный риск-аналитик. Верни только валидный JSON без markdown и пояснений. Схема: {"summary":"краткий вывод","recommendations":["рекомендация"]}. Пиши кратко на русском.',
        },
        {
          role: "user",
          content: `Проект: ${project.name}\nСтатус: ${project.status}\nSLA дней: ${
            project.slaDays
          }\nЭтапы:\n${milestoneContext || "Нет этапов"}\nЗадачи:\n${
            taskContext || "Нет задач"
          }`,
        },
      ],
      max_completion_tokens: 400,
    });
    const content = response.choices[0]?.message?.content?.trim();
    const aiAnalysis = parseRiskAnalysisContent(content, fallback);

    res.status(200).json({
      status: true,
      analysis: {
        ...fallback,
        ...aiAnalysis,
        source: "openai",
      },
    });
  } catch (error) {
    console.warn("OpenAI risk analysis failed, using heuristic fallback", error);
    res.status(200).json({ status: true, analysis: fallback });
  }
});

const archiveProject = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return sendValidationError(res, "Некорректный идентификатор проекта");
  }

  const project = await Project.findById(req.params.id);

  if (!project) {
    return res.status(404).json({ status: false, message: "Проект не найден" });
  }

  if (!canManageProject(project, req.user)) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const shouldArchive =
    typeof req.body.isArchived === "boolean" ? req.body.isArchived : true;

  project.isArchived = shouldArchive;
  project.status = shouldArchive ? "archived" : "active";

  await project.save();

  await createAuditLog({
    action: shouldArchive ? "project.archived" : "project.restored",
    actor: req.user.userId,
    changes: [
      { field: "isArchived", from: !shouldArchive, to: shouldArchive },
      { field: "status", from: shouldArchive ? "active" : "archived", to: project.status },
    ],
    entity: project._id,
    entityType: "project",
    message: shouldArchive
      ? `Проект "${project.name}" отправлен в архив`
      : `Проект "${project.name}" восстановлен из архива`,
    project: project._id,
  });

  res.status(200).json({
    status: true,
    message: shouldArchive
      ? "Проект отправлен в архив"
      : "Проект восстановлен из архива",
  });
});

export {
  analyzeProjectRisk,
  getProjectRisks,
  archiveProject,
  createProject,
  getPortfolio,
  getProject,
  getProjectAudit,
  getProjects,
  parseRiskAnalysisContent,
  updateProjectMilestones,
  updateProject,
};
