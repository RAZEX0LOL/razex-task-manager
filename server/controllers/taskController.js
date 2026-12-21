import asyncHandler from "express-async-handler";
import Notice from "../models/notis.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";
import {
  canAccessProject,
  canManageProject,
  canManageWork,
  isAdminUser,
  isClientUser,
  normalizeIds,
  toId,
} from "../utils/accessControl.js";
import {
  escapeRegex,
  isNonEmptyString,
  isValidObjectId,
  normalizeObjectIds,
  normalizeOptionalObjectId,
  parseOptionalDate,
  parsePagination,
  sendValidationError,
} from "../utils/validation.js";
import AssignmentSuggestion from "../models/assignmentSuggestionModel.js";
import AuditLog from "../models/auditLogModel.js";
import createAuditLog from "../utils/auditLog.js";
import { publishToUsers } from "../utils/realtime.js";
import { isLocalUpload, removeLocalUpload } from "../utils/uploads.js";

import { getOpenAIClient } from "../utils/openaiClient.js";
import { assertTaskUnblocked } from "../utils/planning.js";

const TASK_STAGES = ["todo", "in progress", "completed"];
const TASK_PRIORITIES = ["high", "medium", "normal", "low"];
const ACTIVITY_TYPES = [
  "assigned",
  "started",
  "in progress",
  "bug",
  "completed",
  "commented",
];
const CLIENT_REVIEW_STATUSES = [
  "not requested",
  "pending",
  "approved",
  "changes requested",
];
const ASSIGNMENT_ROLES = ["Frontend", "Backend", "DevOps", "Designer", "QA", "General"];
const ROLE_SKILL_HINTS = {
  Frontend: ["frontend", "react", "javascript", "ui", "css"],
  Backend: ["backend", "api", "node.js", "mongodb", "database"],
  DevOps: ["devops", "docker", "ci/cd", "deployment", "infrastructure"],
  Designer: ["design", "ux", "ui", "figma", "prototype"],
  QA: ["qa", "testing", "test cases", "automation", "bug"],
  General: ["coordination", "analysis"],
};
const PRIORITY_WEIGHTS = { high: 3, medium: 2, normal: 1.5, low: 1 };

const hasOwn = (source, key) => Object.prototype.hasOwnProperty.call(source, key);

const normalizeEnum = (value, allowedValues, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;

  const normalized = value.toString().trim().toLowerCase();
  return allowedValues.includes(normalized) ? normalized : null;
};

const createOpenAIClient = () => getOpenAIClient();

const normalizeLinks = (links) => {
  if (!links) return [];
  if (Array.isArray(links)) {
    return links
      .map((link) => link?.toString?.().trim())
      .filter(Boolean);
  }

  return links
    .toString()
    .split(",")
    .map((link) => link.trim())
    .filter(Boolean);
};

const getVisibleProjectIds = async (user) => {
  if (isAdminUser(user)) return [];

  const projects = await Project.find(getVisibleProjectQuery(user)).select("_id");

  return projects.map((project) => project._id);
};

const getVisibleProjectQuery = (user) => ({
  $or: [
    { owner: user.userId },
    { manager: user.userId },
    { members: user.userId },
    { clients: user.userId },
  ],
});

const canAccessTask = async (task, user) => {
  if (!task || !user) return false;
  if (isAdminUser(user)) return true;
  if (normalizeIds(task.team).includes(user.userId)) return true;

  if (!task.project) return false;

  const project =
    task.project.members || task.project.clients
      ? task.project
      : await Project.findById(task.project).select(
          "owner manager members clients"
        );

  return canAccessProject(project, user);
};

const canUpdateTaskProgress = (task, user) =>
  canManageWork(user) ||
  (user?.systemRole === "employee" && normalizeIds(task.team).includes(user.userId));

const getTaskProject = async (task) => {
  if (!task?.project) return null;

  return task.project.clients
    ? task.project
    : await Project.findById(task.project).select("owner manager members clients");
};

const isProjectClient = (project, user) =>
  Boolean(project && user && normalizeIds(project.clients).includes(user.userId));

// Исполнителем может быть только активный сотрудник/менеджер/админ:
// клиент не должен получать рабочие задачи, отключенный аккаунт не сможет их вести.
const validateAssignees = async (teamIds) => {
  const users = await User.find({ _id: { $in: teamIds } }).select(
    "name isActive systemRole isAdmin"
  );

  if (users.length !== teamIds.length) {
    return { error: "Некоторые исполнители не найдены" };
  }

  const inactive = users.filter((user) => !user.isActive);

  if (inactive.length) {
    return {
      error: `Аккаунт исполнителя отключен: ${inactive
        .map((user) => user.name)
        .join(", ")}`,
    };
  }

  const clients = users.filter((user) => isClientUser(user));

  if (clients.length) {
    return {
      error: `Клиента нельзя назначить исполнителем: ${clients
        .map((user) => user.name)
        .join(", ")}`,
    };
  }

  return { users };
};

const parseHours = (value, label, max) => {
  if (value === undefined || value === null || value === "") {
    return { hours: undefined };
  }

  const hours = Number(value);

  if (!Number.isFinite(hours) || hours < 0 || hours > max) {
    return { error: `${label} должно быть числом от 0 до ${max}` };
  }

  // Четверть часа - разумный минимальный шаг для учёта времени.
  return { hours: Math.round(hours * 4) / 4 };
};

const normalizeAssets = (assets) => {
  if (assets === undefined) return { assets: undefined };
  if (!Array.isArray(assets)) {
    return { error: "Вложения должны быть списком ссылок" };
  }

  const normalized = assets
    .map((asset) => asset?.toString?.().trim())
    .filter(Boolean);
  const invalid = normalized.filter(
    (asset) => !isLocalUpload(asset) && !/^https?:\/\//i.test(asset)
  );

  if (invalid.length) {
    return { error: `Недопустимая ссылка на вложение: ${invalid[0]}` };
  }

  return { assets: normalized };
};

// Файл удаляем с диска, только если на него больше не ссылается ни одна задача.
const cleanupOrphanAssets = async (assets = [], excludeTaskId) => {
  const localAssets = assets.filter(isLocalUpload);

  if (!localAssets.length) return;

  await Promise.all(
    localAssets.map(async (asset) => {
      const stillUsed = await Task.countDocuments({
        assets: asset,
        ...(excludeTaskId ? { _id: { $ne: excludeTaskId } } : {}),
      });

      if (!stillUsed) {
        await removeLocalUpload(asset);
      }
    })
  );
};

const TASK_AUDIT_FIELDS = [
  "title",
  "stage",
  "priority",
  "dueDate",
  "estimateHours",
  "spentHours",
  "project",
  "team",
  "description",
];

// История задачи: раньше в AuditLog попадала только клиентская приемка,
// поэтому кто сдвинул срок или сменил исполнителя - было не установить.
const getTaskChanges = (before, after) =>
  TASK_AUDIT_FIELDS.map((field) => {
    const from = before[field];
    const to = after[field];
    const normalize = (value) =>
      Array.isArray(value)
        ? normalizeIds(value).sort().join(",")
        : value instanceof Date
          ? value.toISOString()
          : toId(value) || value?.toString?.() || "";

    return normalize(from) === normalize(to) ? null : { field, from, to };
  }).filter(Boolean);

const logTaskChange = async ({ action, actor, changes = [], message, task }) =>
  createAuditLog({
    action,
    actor,
    changes,
    entity: task._id,
    entityType: "task",
    message,
    project: task.project,
    task: task._id,
  });

// Упомянуть можно только того, кто и так видит задачу: иначе комментарий
// утечёт человеку без доступа к проекту.
const resolveMentions = async ({ mentions, task, authorId }) => {
  if (mentions === undefined) return { ids: [] };

  const result = normalizeObjectIds(mentions, "mentions");

  if (result.error) return { error: result.error };

  const candidates = result.ids.filter((id) => id !== authorId);

  if (!candidates.length) return { ids: [] };

  const users = await User.find({ _id: { $in: candidates }, isActive: true }).select(
    "_id systemRole isAdmin"
  );
  const allowed = [];

  for (const user of users) {
    const canSee = await canAccessTask(task, {
      userId: user._id.toString(),
      systemRole: user.systemRole,
      isAdmin: user.isAdmin,
    });

    if (canSee) allowed.push(user._id.toString());
  }

  if (allowed.length !== candidates.length) {
    return { error: "Упомянуть можно только участников задачи или проекта" };
  }

  return { ids: allowed };
};

const createTaskNotice = async ({ recipients, task, text, type = "message" }) => {
  const team = normalizeIds(recipients);

  if (!team.length) return;

  await Notice.create({
    team,
    text,
    task: task._id,
    notiType: type,
  });

  publishToUsers(team, { type: "notification:new" });
};

// Кому показать, что задача изменилась: исполнители и команда проекта.
const notifyTaskWatchers = async (task) => {
  const watchers = normalizeIds(task.team);

  if (task.project) {
    const project = task.project.members
      ? task.project
      : await Project.findById(task.project).select("owner manager members clients");

    if (project) {
      watchers.push(
        ...normalizeIds([
          project.owner,
          project.manager,
          project.members,
          project.clients,
        ])
      );
    }
  }

  publishToUsers(watchers, { type: "task:changed", taskId: task._id.toString() });
};

// Автор правит свою задачу сам — иначе человек создаёт её и не может
// исправить в ней даже опечатку. Заявку заказчика он редактирует только
// до того, как её взяли в работу: дальше задача принадлежит команде.
const canEditTask = (task, user) => {
  if (canManageWork(user)) return true;

  const authorId = toId(task?.createdBy);

  if (!authorId || authorId !== toId(user?.userId)) return false;
  if (isClientUser(user)) return task.stage === "todo";

  return true;
};

const denyTaskEdit = (res) =>
  res.status(403).json({
    status: false,
    message: "Задачу может изменить её автор или менеджер",
  });

const roundScore = (value) => Math.round(value * 100) / 100;

const normalizeMatchText = (value) =>
  value?.toString?.().trim().toLowerCase().replace(/\s+/g, " ") || "";

const normalizeRoleName = (value) => {
  const text = normalizeMatchText(value);

  if (!text) return "General";
  if (/(front|react|vue|angular|верст|интерфейс|ui)/i.test(text)) return "Frontend";
  if (/(back|api|server|node|database|mongo|база|сервер)/i.test(text)) return "Backend";
  if (/(devops|docker|k8s|ci|cd|deploy|инфра)/i.test(text)) return "DevOps";
  if (/(design|designer|figma|ux|дизайн)/i.test(text)) return "Designer";
  if (/(qa|test|тест|quality|bug)/i.test(text)) return "QA";

  return "General";
};

const normalizeAssignmentRole = (value) => {
  const normalized = normalizeRoleName(value);

  return ASSIGNMENT_ROLES.includes(normalized) ? normalized : "General";
};

const normalizeSkillName = (value) =>
  normalizeMatchText(value).replace(/[^a-zа-я0-9+#./\s-]/gi, "");

const uniqueValues = (values = []) => [
  ...new Set(values.map((value) => value?.toString?.().trim()).filter(Boolean)),
];

const getUserSkillNames = (user) => {
  const explicitSkills = (user.skills || []).map((skill) => skill.name);
  const role = normalizeAssignmentRole(user.role);

  return uniqueValues([
    ...explicitSkills,
    user.role,
    user.title,
    ...(ROLE_SKILL_HINTS[role] || []),
  ]).map(normalizeSkillName);
};

const getTaskAnalysisFallback = ({ title = "", description = "", priority = "normal" }) => {
  const text = normalizeMatchText(`${title}\n${description}`);
  const role = normalizeAssignmentRole(text);
  const requiredSkills = ROLE_SKILL_HINTS[role] || ROLE_SKILL_HINTS.General;
  const complexity =
    /(architecture|integration|security|migration|интеграц|архитект|безопас|миграц)/i.test(text)
      ? "high"
      : /(fix|copy|text|minor|правк|текст|мелк)/i.test(text)
        ? "low"
        : "medium";
  const suggestedPriority =
    /(urgent|critical|blocker|production|сроч|критич|блокер)/i.test(text)
      ? "high"
      : TASK_PRIORITIES.includes(priority?.toString?.().toLowerCase?.())
        ? priority.toString().toLowerCase()
        : "normal";

  return {
    confidence: role === "General" ? 0.35 : 0.58,
    complexity,
    reason:
      role === "General"
        ? "По описанию не удалось уверенно выделить узкую специализацию."
        : `По ключевым признакам задача ближе к направлению ${role}.`,
    recommendedRole: role,
    requiredSkills: requiredSkills.slice(0, 5),
    suggestedPriority,
  };
};

const parseTaskAnalysisContent = (content, fallback) => {
  const text = content?.toString?.().trim() || "";

  if (!text) return fallback;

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
    const confidence = Number(parsed.confidence);
    const complexity = normalizeMatchText(parsed.complexity);
    const suggestedPriority = normalizeMatchText(parsed.suggestedPriority);

    return {
      confidence: Number.isFinite(confidence)
        ? Math.max(0, Math.min(1, confidence))
        : fallback.confidence,
      complexity: ["low", "medium", "high"].includes(complexity)
        ? complexity
        : fallback.complexity,
      reason: parsed.reason?.toString?.().trim() || fallback.reason,
      recommendedRole: normalizeAssignmentRole(parsed.recommendedRole),
      requiredSkills: uniqueValues(
        Array.isArray(parsed.requiredSkills)
          ? parsed.requiredSkills
          : fallback.requiredSkills
      ).slice(0, 8),
      suggestedPriority: TASK_PRIORITIES.includes(suggestedPriority)
        ? suggestedPriority
        : fallback.suggestedPriority,
    };
  } catch {
    return fallback;
  }
};

const analyzeTaskAssignment = async ({ title, description, priority }) => {
  const fallback = getTaskAnalysisFallback({ title, description, priority });
  const openai = createOpenAIClient();

  if (!openai) return fallback;

  try {
    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
      messages: [
        {
          role: "system",
          content:
            'Ты ассистент руководителя проекта. Верни только валидный JSON без markdown. Схема: {"recommendedRole":"Frontend|Backend|DevOps|Designer|QA|General","confidence":0.0,"requiredSkills":["skill"],"complexity":"low|medium|high","suggestedPriority":"low|normal|medium|high","reason":"короткая причина"}.',
        },
        {
          role: "user",
          content: `Название: ${title || "не указано"}\nОписание: ${
            description || "не указано"
          }\nТекущий приоритет: ${priority || "normal"}`,
        },
      ],
      max_completion_tokens: 300,
    });

    return parseTaskAnalysisContent(
      response.choices[0]?.message?.content,
      fallback
    );
  } catch (error) {
    console.warn("OpenAI assignment analysis failed, using fallback", error);
    return fallback;
  }
};

const getWorkloadStats = (tasks = [], capacity = 5, weeklyCapacityHours = 40) => {
  const now = new Date();
  const activeTasks = tasks.filter((task) => task.stage !== "completed");
  const overdueTasks = activeTasks.filter((task) => task.dueDate && new Date(task.dueDate) < now);
  const dueSoonTasks = activeTasks.filter((task) => {
    if (!task.dueDate) return false;
    const daysLeft = (new Date(task.dueDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    return daysLeft >= 0 && daysLeft <= 7;
  });
  const highPriorityTasks = activeTasks.filter((task) => task.priority === "high");
  const weightedLoad = activeTasks.reduce(
    (sum, task) => sum + (PRIORITY_WEIGHTS[task.priority] || 1),
    0
  );
  const estimatedHours = activeTasks.reduce(
    (sum, task) => sum + (Number(task.estimateHours) || 0),
    0
  );
  const spentHours = tasks.reduce(
    (sum, task) => sum + (Number(task.spentHours) || 0),
    0
  );
  const estimatedTasks = activeTasks.filter((task) => Number(task.estimateHours) > 0);
  // Часы точнее штук, но пока оценок нет - считаем как раньше, по количеству.
  const useHours = estimatedTasks.length >= Math.ceil(activeTasks.length / 2) &&
    estimatedHours > 0;
  const utilization = useHours
    ? Math.min(1.5, estimatedHours / (weeklyCapacityHours || 40))
    : capacity
      ? Math.min(1.5, weightedLoad / capacity)
      : 1;

  return {
    active: activeTasks.length,
    capacity,
    dueSoon: dueSoonTasks.length,
    estimatedHours: roundScore(estimatedHours),
    highPriority: highPriorityTasks.length,
    overdue: overdueTasks.length,
    spentHours: roundScore(spentHours),
    total: tasks.length,
    utilization: roundScore(utilization),
    utilizationBasis: useHours ? "hours" : "tasks",
    weeklyCapacityHours: weeklyCapacityHours || 40,
    weightedLoad: roundScore(weightedLoad),
  };
};

const hasSkillMatch = (candidateSkill, requiredSkill) =>
  candidateSkill === requiredSkill ||
  candidateSkill.includes(requiredSkill) ||
  requiredSkill.includes(candidateSkill);

const scoreAssigneeCandidate = (user, analysis) => {
  const candidateSkills = getUserSkillNames(user);
  const requiredSkills = uniqueValues(analysis.requiredSkills || []).map(normalizeSkillName);
  const matchedSkills = requiredSkills.filter((skill) =>
    candidateSkills.some((candidateSkill) => hasSkillMatch(candidateSkill, skill))
  );
  const missingSkills = requiredSkills.filter((skill) => !matchedSkills.includes(skill));
  const role = normalizeAssignmentRole(user.role);
  const roleMatch = analysis.recommendedRole === "General" || role === analysis.recommendedRole;
  const capacity = Number.isFinite(Number(user.capacity)) ? Number(user.capacity) : 5;
  const workload = getWorkloadStats(
    user.tasks || [],
    capacity,
    user.weeklyCapacityHours
  );
  const skillScore = requiredSkills.length ? matchedSkills.length / requiredSkills.length : 0.6;
  const availabilityScore = Math.max(0, 1 - Math.min(workload.utilization, 1));
  const overduePenalty = workload.overdue ? Math.min(0.25, workload.overdue * 0.08) : 0;
  const dueSoonPenalty = workload.dueSoon ? Math.min(0.15, workload.dueSoon * 0.04) : 0;
  const score = Math.max(
    0,
    Math.round(
      (roleMatch ? 22 : 6) +
        skillScore * 38 +
        availabilityScore * 26 +
        analysis.confidence * 10 -
        overduePenalty * 100 -
        dueSoonPenalty * 100
    )
  );
  const reasons = [];
  const warnings = [];

  if (roleMatch && analysis.recommendedRole !== "General") {
    reasons.push(`роль соответствует направлению ${analysis.recommendedRole}`);
  }

  if (matchedSkills.length) {
    reasons.push(`совпали навыки: ${matchedSkills.slice(0, 4).join(", ")}`);
  }

  if (workload.utilization < 0.7) {
    reasons.push("есть свободная рабочая емкость");
  }

  if (!reasons.length) {
    reasons.push("подходит как доступный участник команды");
  }

  if (workload.overdue) {
    warnings.push(`есть просроченные задачи: ${workload.overdue}`);
  }

  if (workload.utilization >= 1) {
    warnings.push("нагрузка выше рабочей емкости");
  }

  return {
    _id: user._id,
    capacity,
    email: user.email,
    match: {
      level: score >= 75 ? "high" : score >= 50 ? "medium" : "low",
      matchedSkills,
      missingSkills,
      reason: reasons.join("; "),
      score,
      warnings,
    },
    name: user.name,
    role: user.role,
    skills: user.skills || [],
    taskCount: workload.active,
    tasks: (user.tasks || [])
      .filter((task) => task.stage !== "completed")
      .slice(0, 5)
      .map((task) => ({
        _id: task._id,
        dueDate: task.dueDate,
        priority: task.priority,
        stage: task.stage,
        title: task.title,
      })),
    title: user.title,
    workload,
  };
};

const createTask = asyncHandler(async (req, res) => {
  try {
    const { userId } = req.user;
    const {
      title,
      team,
      stage,
      dueDate,
      estimateHours,
      priority,
      assets,
      links,
      description,
      project,
    } = req.body;

    if (!isNonEmptyString(title)) {
      return sendValidationError(res, "Укажите название задачи");
    }

    const teamResult = normalizeObjectIds(team, "team");
    const projectResult = normalizeOptionalObjectId(project, "project");
    const parsedDueDate = parseOptionalDate(dueDate, "срок");
    const assetsResult = normalizeAssets(assets);
    const estimateResult = parseHours(estimateHours, "Оценка в часах", 1000);
    const validationError =
      teamResult.error ||
      projectResult.error ||
      parsedDueDate.error ||
      assetsResult.error ||
      estimateResult.error;

    if (validationError) {
      return sendValidationError(res, validationError);
    }

    // Задачи создают все, но распоряжаться чужим временем может только
    // менеджер: сотрудник заводит работу себе, заказчик — заявку без
    // исполнителей, которую менеджер потом распределит.
    const isManager = canManageWork(req.user);
    const isClient = isClientUser(req.user);

    if (isManager && !teamResult.ids.length) {
      return sendValidationError(res, "Выберите хотя бы одного исполнителя");
    }

    const taskStage = isClient ? "todo" : normalizeEnum(stage, TASK_STAGES, "todo");
    const taskPriority = isClient
      ? "normal"
      : normalizeEnum(priority, TASK_PRIORITIES, "normal");

    if (!taskStage) {
      return sendValidationError(res, "Некорректный этап задачи");
    }

    if (!taskPriority) {
      return sendValidationError(res, "Некорректный приоритет задачи");
    }

    // Заказчик исполнителей не выбирает, сотрудник заводит задачу себе.
    let teamIds = teamResult.ids;

    if (isClient) {
      teamIds = [];
    } else if (!isManager) {
      teamIds = [userId];
    }

    const projectId = projectResult.id;

    const assigneesResult = await validateAssignees(teamIds);

    if (assigneesResult.error) {
      return sendValidationError(res, assigneesResult.error);
    }

    // Заявка заказчика без проекта повисла бы в воздухе: непонятно, чья она.
    if (isClient && !projectId) {
      return sendValidationError(res, "Выберите проект, к которому относится заявка");
    }

    let projectDoc = null;

    if (projectId) {
      projectDoc = await Project.findById(projectId);

      if (!projectDoc) {
        return res.status(404).json({ status: false, message: "Проект не найден" });
      }

      // Менеджер задачу в проект ставит, остальным достаточно доступа к нему.
      const allowed = isManager
        ? canManageProject(projectDoc, req.user)
        : canAccessProject(projectDoc, req.user);

      if (!allowed) {
        return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
      }
    }

    //alert users of the task
    let text = isClient
      ? "Новая заявка от заказчика"
      : "Вам назначена новая задача";

    if (!isClient && teamIds.length > 1) {
      text = text + ` и еще ${teamIds.length - 1} человек.`;
    }

    text =
      text +
      ` Приоритет задачи: ${taskPriority}. ${
        parsedDueDate.date
          ? `Срок: ${parsedDueDate.date.toLocaleDateString("ru-RU")}.`
          : "Срок не задан."
      }`;

    const activity = {
      type: "assigned",
      activity: text,
      by: userId,
    };
    const newLinks = normalizeLinks(links);

    const task = await Task.create({
      title: title.trim(),
      team: teamIds,
      stage: taskStage,
      dueDate: parsedDueDate.date,
      completedAt: taskStage === "completed" ? new Date() : undefined,
      estimateHours: estimateResult.hours,
      priority: taskPriority,
      assets: assetsResult.assets || [],
      activities: activity,
      links: newLinks,
      description,
      project: projectId || undefined,
      createdBy: userId,
      source: isClient ? "client" : "internal",
    });

    // Заявку заказчика некому «получить» — о ней узнаёт руководство проекта.
    const noticeRecipients = isClient
      ? normalizeIds([projectDoc?.owner, projectDoc?.manager]).filter(
          (id) => id !== userId.toString()
        )
      : teamIds;

    await createTaskNotice({ recipients: noticeRecipients, task, text });

    await notifyTaskWatchers(task);

    if (req.body.suggestionId) {
      await resolveSuggestionOutcome({
        suggestionId: req.body.suggestionId,
        task,
        userId,
      });
    }

    await logTaskChange({
      action: "task.created",
      actor: userId,
      message: `Задача "${task.title}" создана`,
      task,
    });

    res
      .status(200)
      .json({ status: true, task, message: "Задача успешно создана" });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ status: false, message: error.message });
  }
});

const duplicateTask = asyncHandler(async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.user;

    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    const task = await Task.findById(id);

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    const teamIds = normalizeIds(task.team);

    //alert users of the task
    let text = "Вам назначена новая задача.";
    if (teamIds.length > 1) {
      text = text + ` и еще ${teamIds.length - 1} человек.`;
    }

    text =
      text +
      ` Приоритет задачи установлен как ${
        task.priority
      }, поэтому проверьте и действуйте соответственно. Дата задачи — ${new Date(
        task.date
      ).toDateString()}. Спасибо!!!`;

    const activity = {
      type: "assigned",
      activity: text,
      by: userId,
    };

    const newTask = await Task.create({
      title: "Duplicate - " + task.title,
      team: teamIds,
      subTasks: task.subTasks,
      assets: task.assets,
      links: task.links,
      priority: task.priority,
      stage: task.stage,
      dueDate: task.dueDate,
      activities: [activity],
      description: task.description,
      project: task.project,
    });

    await Notice.create({
      team: teamIds,
      text,
      task: newTask._id,
    });

    res
      .status(200)
      .json({ status: true, message: "Задача была продублирована" });
  } catch (error) {
    return res.status(500).json({ status: false, message: error.message });
  }
});

const updateTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    title,
    dueDate,
    estimateHours,
    spentHours,
    team,
    stage,
    priority,
    assets,
    links,
    description,
    project,
  } = req.body;

  try {
    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    const task = await Task.findById(id);

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    if (!canEditTask(task, req.user)) {
      return denyTaskEdit(res);
    }

    const hasProjectInput = hasOwn(req.body, "project");
    // Состав исполнителей — зона ответственности менеджера, даже если задачу
    // завёл кто-то другой.
    const hasTeamInput = hasOwn(req.body, "team") && canManageWork(req.user);
    const projectResult = hasProjectInput
      ? normalizeOptionalObjectId(project, "project")
      : { id: toId(task.project) };
    const hasDueDateInput = hasOwn(req.body, "dueDate");
    const parsedDueDate = parseOptionalDate(dueDate, "срок");
    const assetsResult = normalizeAssets(assets);
    const estimateResult = parseHours(estimateHours, "Оценка в часах", 1000);
    const spentResult = parseHours(spentHours, "Затраченное время", 10000);
    const validationError =
      projectResult.error ||
      parsedDueDate.error ||
      assetsResult.error ||
      estimateResult.error ||
      spentResult.error;

    if (validationError) {
      return sendValidationError(res, validationError);
    }

    const nextProjectId = projectResult.id;
    // Права на проект проверяем только при переносе задачи: иначе обычная
    // правка описания требовала бы прав на управление проектом.
    const projectChanged = (nextProjectId || "") !== (toId(task.project) || "");

    if (projectChanged && task.project && await Project.exists({ _id: task.project, $or: [{ "plan.task": task._id }, { "plan.dependencies": task._id }] })) {
      return sendValidationError(res, "Перед переносом удалите задачу из календарного плана проекта");
    }

    if (nextProjectId && projectChanged) {
      const projectDoc = await Project.findById(nextProjectId);

      if (!projectDoc) {
        return res.status(404).json({ status: false, message: "Проект не найден" });
      }

      const allowed = canManageWork(req.user)
        ? canManageProject(projectDoc, req.user)
        : canAccessProject(projectDoc, req.user);

      if (!allowed) {
        return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
      }
    }

    const beforeSnapshot = task.toObject();
    const previousTeamIds = normalizeIds(task.team);
    let nextTeamIds = previousTeamIds;

    if (hasTeamInput) {
      const teamResult = normalizeObjectIds(team, "team");

      if (teamResult.error) {
        return sendValidationError(res, teamResult.error);
      }

      if (!teamResult.ids.length) {
        return sendValidationError(res, "Выберите хотя бы одного исполнителя");
      }

      const assigneesResult = await validateAssignees(teamResult.ids);

      if (assigneesResult.error) {
        return sendValidationError(res, assigneesResult.error);
      }

      nextTeamIds = teamResult.ids;
    }

    if (title !== undefined && !isNonEmptyString(title)) {
      return sendValidationError(res, "Укажите название задачи");
    }

    const taskStage =
      stage !== undefined ? normalizeEnum(stage, TASK_STAGES, task.stage) : task.stage;
    const taskPriority =
      priority !== undefined
        ? normalizeEnum(priority, TASK_PRIORITIES, task.priority)
        : task.priority;

    if (!taskStage) {
      return sendValidationError(res, "Некорректный этап задачи");
    }

    if (!taskPriority) {
      return sendValidationError(res, "Некорректный приоритет задачи");
    }

    const newLinks = links !== undefined ? normalizeLinks(links) : task.links;

    try { await assertTaskUnblocked(task, taskStage); }
    catch (error) { return sendValidationError(res, error.message); }

    task.title = title !== undefined ? title.trim() : task.title;
    // Пустое значение очищает срок - раньше убрать дедлайн было нельзя.
    task.dueDate = hasDueDateInput ? parsedDueDate.date : task.dueDate;

    if (hasOwn(req.body, "estimateHours")) {
      task.estimateHours = estimateResult.hours;
    }

    if (hasOwn(req.body, "spentHours")) {
      task.spentHours = spentResult.hours ?? 0;
    }
    task.priority = taskPriority;
    const previousAssets = [...(task.assets || [])];
    task.assets = assetsResult.assets !== undefined ? assetsResult.assets : task.assets;
    if (task.stage !== taskStage) task.completedAt = taskStage === "completed" ? new Date() : undefined;
    task.stage = taskStage;
    task.team = nextTeamIds;
    task.links = newLinks;
    task.description = description ?? task.description;
    task.project = hasProjectInput ? nextProjectId || undefined : task.project;

    await task.save();

    await notifyTaskWatchers(task);

    const changes = getTaskChanges(beforeSnapshot, task.toObject());

    if (changes.length) {
      await logTaskChange({
        action: "task.updated",
        actor: req.user.userId,
        changes,
        message: `Задача "${task.title}" обновлена`,
        task,
      });
    }

    // Файлы, которые убрали из задачи, удаляем с диска.
    const removedAssets = previousAssets.filter(
      (asset) => !(task.assets || []).includes(asset)
    );

    if (removedAssets.length) {
      await cleanupOrphanAssets(removedAssets, task._id);
    }

    res
      .status(200)
      .json({ status: true, message: "Задача успешно обновлена!" });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const updateTaskStage = asyncHandler(async (req, res) => {
  try {
    const { id } = req.params;
    const { stage } = req.body;

    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    const taskStage = normalizeEnum(stage, TASK_STAGES);

    if (!taskStage) {
      return sendValidationError(res, "Некорректный этап задачи");
    }

    const task = await Task.findById(id);

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    if (!canUpdateTaskProgress(task, req.user)) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    const previousStage = task.stage;
    await assertTaskUnblocked(task, taskStage);
    if (previousStage !== taskStage) task.completedAt = taskStage === "completed" ? new Date() : undefined;
    task.stage = taskStage;

    await task.save();

    await notifyTaskWatchers(task);

    if (previousStage !== taskStage) {
      await logTaskChange({
        action: "task.stage.changed",
        actor: req.user.userId,
        changes: [{ field: "stage", from: previousStage, to: taskStage }],
        message: `Этап задачи "${task.title}" изменен`,
        task,
      });
    }

    res
      .status(200)
      .json({ status: true, message: "Этап задачи успешно изменен." });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const updateSubTaskStage = asyncHandler(async (req, res) => {
  try {
    const { taskId, subTaskId } = req.params;
    const { status } = req.body;

    if (!isValidObjectId(taskId)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    if (!isValidObjectId(subTaskId)) {
      return sendValidationError(res, "Некорректный идентификатор подзадачи");
    }

    if (typeof status !== "boolean") {
      return sendValidationError(res, "Статус подзадачи должен быть логическим значением");
    }

    const task = await Task.findById(taskId);

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    if (!canUpdateTaskProgress(task, req.user)) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    const updatedTask = await Task.findOneAndUpdate(
      {
        _id: taskId,
        "subTasks._id": subTaskId,
      },
      {
        $set: {
          "subTasks.$.isCompleted": status,
        },
      },
      { new: true }
    );

    if (!updatedTask) {
      return res.status(404).json({ status: false, message: "Подзадача не найдена" });
    }

    res.status(200).json({
      status: true,
      message: status
        ? "Задача отмечена как выполненная"
        : "Задача отмечена как невыполненная",
    });
  } catch (error) {
    console.log(error);
    return res.status(400).json({ status: false, message: error.message });
  }
});

const createSubTask = asyncHandler(async (req, res) => {
  const { title, tag, date } = req.body;
  const { id } = req.params;

  try {
    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    if (!isNonEmptyString(title)) {
      return sendValidationError(res, "Укажите название подзадачи");
    }

    const parsedDate = parseOptionalDate(date, "date");

    if (parsedDate.error) {
      return sendValidationError(res, parsedDate.error);
    }

    const newSubTask = {
      title: title.trim(),
      date: parsedDate.date,
      tag,
      isCompleted: false,
    };

    const task = await Task.findById(id);

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    if (!canEditTask(task, req.user)) {
      return denyTaskEdit(res);
    }

    task.subTasks.push(newSubTask);

    await task.save();

    res
      .status(200)
      .json({ status: true, message: "Подзадача была создана успешно!" });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

// Фильтры списка задач и выгрузки должны совпадать, поэтому условия
// строятся в одном месте.
const buildTaskQuery = async (query, user) => {
  const { stage, isTrashed, search, project, priority, assignee, due, review } = query;
  const userId = user.userId;

  const conditions = [{ isTrashed: isTrashed === "true" }];

  if (priority) {
    const taskPriority = normalizeEnum(priority, TASK_PRIORITIES);

    if (!taskPriority) {
      return { error: "Некорректный приоритет задачи" };
    }

    conditions.push({ priority: taskPriority });
  }

  if (assignee) {
    // "me" избавляет клиент от необходимости знать собственный id.
    const assigneeId = assignee === "me" ? userId : assignee;

    if (!isValidObjectId(assigneeId)) {
      return { error: "Некорректный идентификатор исполнителя" };
    }

    conditions.push({ team: assigneeId });
  }

  if (review) {
    const reviewStatus = normalizeEnum(review, CLIENT_REVIEW_STATUSES);

    if (!reviewStatus) {
      return { error: "Некорректный статус клиентской приемки" };
    }

    conditions.push(
      reviewStatus === "not requested"
        ? {
            $or: [
              { "clientReview.status": reviewStatus },
              { "clientReview.status": { $exists: false } },
            ],
          }
        : { "clientReview.status": reviewStatus }
    );
  }

  if (due) {
    const now = new Date();

    if (due === "overdue") {
      conditions.push({
        stage: { $ne: "completed" },
        dueDate: { $ne: null, $lt: now },
      });
    } else if (due === "week") {
      const nextWeek = new Date(now);
      nextWeek.setDate(now.getDate() + 7);
      conditions.push({
        stage: { $ne: "completed" },
        dueDate: { $ne: null, $gte: now, $lte: nextWeek },
      });
    } else if (due === "none") {
      conditions.push({ dueDate: { $in: [null, undefined] } });
    } else {
      return { error: "Некорректный фильтр по сроку" };
    }
  }

  if (stage) {
    const taskStage = normalizeEnum(stage, TASK_STAGES);

    if (!taskStage) {
      return { error: "Некорректный этап задачи" };
    }

    conditions.push({ stage: taskStage });
  }

  if (project === "none") {
    // Задачи вне проектов: сотрудник видит только свои, админ — все.
    conditions.push({ project: { $in: [null, undefined] } });

    if (!isAdminUser(user)) {
      conditions.push({ team: userId });
    }
  } else if (project) {
    if (!isValidObjectId(project)) {
      return { error: "Некорректный идентификатор проекта" };
    }

    const projectDoc = await Project.findById(project);

    if (!projectDoc) {
      return { error: "Проект не найден", status: 404 };
    }

    if (!canAccessProject(projectDoc, user)) {
      return { error: "Недостаточно прав для этого действия", status: 403 };
    }

    conditions.push({ project });
  } else if (!isAdminUser(user)) {
    const visibleProjectIds = await getVisibleProjectIds(user);
    const visibility = [{ team: { $all: [userId] } }];

    if (visibleProjectIds.length) {
      visibility.push({ project: { $in: visibleProjectIds } });
    }

    conditions.push({ $or: visibility });
  }

  if (search?.toString().trim()) {
    const regex = new RegExp(escapeRegex(search.toString().trim()), "i");

    // Ищем и по связанным сущностям: раньше поиск шёл только по названию,
    // этапу и приоритету, поэтому найти задачу по тексту описания, коду
    // проекта или фамилии исполнителя было невозможно.
    const [matchedProjects, matchedUsers] = await Promise.all([
      Project.find({ $or: [{ name: regex }, { code: regex }] }).select("_id"),
      User.find({ $or: [{ name: regex }, { email: regex }] }).select("_id"),
    ]);

    const searchConditions = [{ title: regex }, { description: regex }];

    if (matchedProjects.length) {
      searchConditions.push({
        project: { $in: matchedProjects.map((item) => item._id) },
      });
    }

    if (matchedUsers.length) {
      searchConditions.push({
        team: { $in: matchedUsers.map((item) => item._id) },
      });
    }

    conditions.push({ $or: searchConditions });
  }


  return {
    query: conditions.length === 1 ? conditions[0] : { $and: conditions },
  };
};

const getTasks = asyncHandler(async (req, res) => {
  const pagination = parsePagination(req.query);

  if (pagination.error) {
    return sendValidationError(res, pagination.error);
  }

  const built = await buildTaskQuery(req.query, req.user);

  if (built.error) {
    return built.status
      ? res.status(built.status).json({ status: false, message: built.error })
      : sendValidationError(res, built.error);
  }

  const { query } = built;
  const { limit, page, skip } = pagination;

  // Раньше выгружалась вся коллекция целиком - на объеме это тянуло
  // в память тысячи документов вместе с populate.
  const [tasks, total] = await Promise.all([
    Task.find(query)
      .populate({
        path: "team",
        select: "name title email",
      })
      .populate({
        path: "project",
        select: "name code status",
      })
      // Автор нужен интерфейсу, чтобы показать кнопки правки владельцу задачи.
      .populate({
        path: "createdBy",
        select: "name title",
      })
      .sort({ _id: -1 })
      .skip(skip)
      .limit(limit),
    Task.countDocuments(query),
  ]);

  res.status(200).json({
    status: true,
    tasks,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    hasMore: skip + tasks.length < total,
  });
});

const CSV_COLUMNS = [
  ["Название", (task) => task.title],
  ["Проект", (task) => task.project?.name || ""],
  ["Код проекта", (task) => task.project?.code || ""],
  ["Этап", (task) => TASK_STAGE_LABELS[task.stage] || task.stage],
  ["Приоритет", (task) => TASK_PRIORITY_LABELS[task.priority] || task.priority],
  ["Исполнители", (task) => (task.team || []).map((user) => user.name).join("; ")],
  ["Срок", (task) => formatCsvDate(task.dueDate)],
  ["Создана", (task) => formatCsvDate(task.createdAt)],
  ["Оценка, ч", (task) => task.estimateHours ?? ""],
  ["Затрачено, ч", (task) => task.spentHours ?? 0],
  ["Приемка", (task) => REVIEW_LABELS[task.clientReview?.status || "not requested"]],
];

const formatCsvDate = (value) =>
  value ? new Date(value).toLocaleDateString("ru-RU") : "";

const TASK_STAGE_LABELS = {
  todo: "К выполнению",
  "in progress": "В работе",
  completed: "Выполнено",
};

const TASK_PRIORITY_LABELS = {
  high: "Высокий",
  medium: "Средний",
  normal: "Обычный",
  low: "Низкий",
};

const REVIEW_LABELS = {
  "not requested": "Не запрошена",
  pending: "На приемке",
  approved: "Принято",
  "changes requested": "Доработки",
};

// Экранирование по RFC 4180: кавычки удваиваются, поле берётся в кавычки.
const toCsvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);

  return `"${text.replace(/"/g, '""')}"`;
};

const exportTasks = asyncHandler(async (req, res) => {
  const built = await buildTaskQuery(req.query, req.user);

  if (built.error) {
    return built.status
      ? res.status(built.status).json({ status: false, message: built.error })
      : sendValidationError(res, built.error);
  }

  const tasks = await Task.find(built.query)
    .populate({ path: "team", select: "name" })
    .populate({ path: "project", select: "name code" })
    .sort({ _id: -1 })
    .limit(5000);

  const rows = [
    CSV_COLUMNS.map(([title]) => toCsvCell(title)).join(";"),
    ...tasks.map((task) =>
      CSV_COLUMNS.map(([, getValue]) => toCsvCell(getValue(task))).join(";")
    ),
  ];

  const fileName = `tasks-${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  // BOM нужен, иначе Excel открывает кириллицу кракозябрами.
  res.send(`﻿${rows.join("\r\n")}`);
});

const getTask = asyncHandler(async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    const task = await Task.findById(id)
      .populate({
        path: "team",
        select: "name title role email",
      })
      .populate({
        path: "project",
        select: "name code status owner manager members clients",
        populate: [
          { path: "manager", select: "name title role" },
          { path: "members", select: "name title role" },
        ],
      })
      .populate({
        path: "activities.by",
        select: "name",
      })
      .populate({
        path: "activities.mentions",
        select: "name",
      })
      .populate({
        path: "clientReview.requestedBy",
        select: "name title email",
      })
      .populate({
        path: "clientReview.reviewedBy",
        select: "name title email",
      })
      .populate({
        path: "createdBy",
        select: "name title email",
      })
      .sort({ _id: -1 });

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    res.status(200).json({
      status: true,
      task,
    });
  } catch (error) {
    console.log(error);
    throw new Error("Failed to fetch task", error);
  }
});

const getTaskAudit = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return sendValidationError(res, "Некорректный идентификатор задачи");
  }

  const task = await Task.findById(id).select("project team title");

  if (!task) {
    return res.status(404).json({ status: false, message: "Задача не найдена" });
  }

  if (!(await canAccessTask(task, req.user))) {
    return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
  }

  const audit = await AuditLog.find({ task: task._id })
    .populate({ path: "actor", select: "name title email" })
    .sort({ createdAt: -1 })
    .limit(100);

  res.status(200).json({ status: true, audit });
});

const postTaskActivity = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { userId } = req.user;
  const { type, activity } = req.body;

  try {
    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    const activityType = normalizeEnum(type, ACTIVITY_TYPES, "commented");

    if (!activityType) {
      return sendValidationError(res, "Некорректный тип активности");
    }

    if (!isNonEmptyString(activity)) {
      return sendValidationError(res, "Введите текст активности");
    }

    const task = await Task.findById(id);

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    if (activityType !== "commented" && !canUpdateTaskProgress(task, req.user)) {
      return res.status(403).json({
        status: false,
        message: "Менять ход работы могут только исполнители и руководители",
      });
    }

    const mentionResult = await resolveMentions({
      mentions: req.body.mentions,
      task,
      authorId: userId,
    });

    if (mentionResult.error) {
      return sendValidationError(res, mentionResult.error);
    }

    const data = {
      type: activityType,
      activity: activity.trim(),
      by: userId,
      mentions: mentionResult.ids,
    };
    task.activities.push(data);

    await task.save();

    if (mentionResult.ids.length) {
      const author = await User.findById(userId).select("name");
      const preview =
        activity.trim().length > 80
          ? `${activity.trim().slice(0, 80)}...`
          : activity.trim();

      await createTaskNotice({
        recipients: mentionResult.ids,
        task,
        text: `${author?.name || "Коллега"} упомянул вас в задаче "${task.title}": ${preview}`,
      });
    }

    res
      .status(200)
      .json({ status: true, message: "Активность успешно опубликована." });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const updateTaskReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { userId } = req.user;
  const { status, note = "" } = req.body;

  try {
    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    const reviewStatus = normalizeEnum(status, CLIENT_REVIEW_STATUSES);

    if (!reviewStatus || reviewStatus === "not requested") {
      return sendValidationError(res, "Некорректный статус клиентской приемки");
    }

    const task = await Task.findById(id).populate({
      path: "project",
      select: "owner manager members clients",
    });

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    const normalizedNote = note?.toString?.().trim() || "";
    const project = await getTaskProject(task);
    const review = task.clientReview || {};
    let noticeRecipients = [];
    let noticeText = "";

    if (reviewStatus === "pending") {
      if (!canUpdateTaskProgress(task, req.user)) {
        return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
      }

      if (task.stage !== "completed") {
        return sendValidationError(
          res,
          "На приемку можно отправить только выполненную задачу"
        );
      }

      if (!project || !normalizeIds(project.clients).length) {
        return sendValidationError(
          res,
          "В проекте задачи не указан ни один клиент для приемки"
        );
      }

      task.clientReview = {
        status: reviewStatus,
        note: normalizedNote,
        requestedBy: userId,
        requestedAt: new Date(),
        reviewedBy: undefined,
        reviewedAt: undefined,
      };

      task.activities.push({
        type: "commented",
        activity: normalizedNote
          ? `Задача отправлена клиенту на приемку: ${normalizedNote}`
          : "Задача отправлена клиенту на приемку.",
        by: userId,
      });

      noticeRecipients = normalizeIds(project.clients);
      noticeText = `Задача "${task.title}" отправлена на клиентскую приемку.`;
    } else {
      if (!isClientUser(req.user) || !isProjectClient(project, req.user)) {
        return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
      }

      if (review.status !== "pending") {
        return sendValidationError(res, "Задача не находится на клиентской приемке");
      }

      task.clientReview = {
        status: reviewStatus,
        note: normalizedNote,
        requestedBy: review.requestedBy,
        requestedAt: review.requestedAt,
        reviewedBy: userId,
        reviewedAt: new Date(),
      };

      task.activities.push({
        type: "commented",
        activity:
          reviewStatus === "approved"
            ? normalizedNote
              ? `Клиент подтвердил приемку задачи: ${normalizedNote}`
              : "Клиент подтвердил приемку задачи."
            : normalizedNote
            ? `Клиент запросил доработки: ${normalizedNote}`
            : "Клиент запросил доработки.",
        by: userId,
      });

      noticeRecipients = normalizeIds([project.owner, project.manager, task.team]);
      noticeText =
        reviewStatus === "approved"
          ? `Клиент принял задачу "${task.title}".`
          : `Клиент запросил доработки по задаче "${task.title}".`;
    }

    await task.save();

    await createTaskNotice({
      recipients: noticeRecipients,
      task,
      text: noticeText,
      type: reviewStatus === "changes requested" ? "alert" : "message",
    });

    await createAuditLog({
      action: "task.clientReview.updated",
      actor: userId,
      changes: [
        {
          field: "clientReview.status",
          from: review.status || "not requested",
          to: reviewStatus,
        },
        {
          field: "clientReview.note",
          from: review.note || "",
          to: normalizedNote,
        },
      ],
      entity: task._id,
      entityType: "task",
      message: `Статус приемки задачи "${task.title}" изменен на ${reviewStatus}`,
      project: project?._id || task.project,
      task: task._id,
    });

    res.status(200).json({
      status: true,
      message: "Статус клиентской приемки обновлен",
      clientReview: task.clientReview,
    });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const trashTask = asyncHandler(async (req, res) => {
  const { id } = req.params;

  try {
    if (!isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    const task = await Task.findById(id);

    if (!task) {
      return res.status(404).json({ status: false, message: "Задача не найдена" });
    }

    if (!(await canAccessTask(task, req.user))) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }

    if (!canEditTask(task, req.user)) {
      return denyTaskEdit(res);
    }

    task.isTrashed = true;

    await task.save();

    await notifyTaskWatchers(task);

    await logTaskChange({
      action: "task.trashed",
      actor: req.user.userId,
      changes: [{ field: "isTrashed", from: false, to: true }],
      message: `Задача "${task.title}" перемещена в корзину`,
      task,
    });

    res.status(200).json({
      status: true,
      message: `Задача успешно перемещена в корзину.`,
    });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const deleteRestoreTask = asyncHandler(async (req, res) => {
  try {
    const { id } = req.params;
    const { actionType } = req.query;
    const singleTaskActions = ["delete", "restore"];
    const bulkActions = ["deleteAll", "restoreAll"];

    if (![...singleTaskActions, ...bulkActions].includes(actionType)) {
      return sendValidationError(res, "Некорректное действие");
    }

    if (singleTaskActions.includes(actionType) && !isValidObjectId(id)) {
      return sendValidationError(res, "Некорректный идентификатор задачи");
    }

    if (actionType === "delete") {
      const deletedTask = await Task.findByIdAndDelete(id);

      if (!deletedTask) {
        return res.status(404).json({ status: false, message: "Задача не найдена" });
      }

      // Уведомления и файлы удалённой задачи больше не нужны.
      await Notice.deleteMany({ task: deletedTask._id });
      await cleanupOrphanAssets(deletedTask.assets, deletedTask._id);
    } else if (actionType === "deleteAll") {
      const trashedTasks = await Task.find({ isTrashed: true }).select("_id assets");
      const trashedIds = trashedTasks.map((task) => task._id);
      const trashedAssets = trashedTasks.flatMap((task) => task.assets || []);

      await Task.deleteMany({ isTrashed: true });
      await Notice.deleteMany({ task: { $in: trashedIds } });
      await cleanupOrphanAssets(trashedAssets);
    } else if (actionType === "restore") {
      const resp = await Task.findById(id);

      if (!resp) {
        return res.status(404).json({ status: false, message: "Задача не найдена" });
      }

      resp.isTrashed = false;

      await resp.save();
    } else if (actionType === "restoreAll") {
      await Task.updateMany(
        { isTrashed: true },
        { $set: { isTrashed: false } }
      );
    }

    res.status(200).json({
      status: true,
      message: `Операция выполнена успешно.`,
    });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const dashboardStatistics = asyncHandler(async (req, res) => {
  try {
    const { userId } = req.user;
    const taskQuery = { isTrashed: false };
    const visibleProjectIds = await getVisibleProjectIds(req.user);

    if (!isAdminUser(req.user)) {
      const visibility = [{ team: { $all: [userId] } }];

      if (visibleProjectIds.length) {
        visibility.push({ project: { $in: visibleProjectIds } });
      }

      taskQuery.$or = visibility;
    }

    const now = new Date();
    const nextWeek = new Date(now);
    nextWeek.setDate(now.getDate() + 7);

    // Считаем агрегатами в БД: раньше сюда выгружались все видимые задачи
    // с populate, и все метрики сводились в памяти Node.
    const [facets] = await Task.aggregate([
      { $match: taskQuery },
      {
        $facet: {
          byStage: [{ $group: { _id: "$stage", total: { $sum: 1 } } }],
          byPriority: [{ $group: { _id: "$priority", total: { $sum: 1 } } }],
          byReview: [
            {
              $group: {
                _id: { $ifNull: ["$clientReview.status", "not requested"] },
                total: { $sum: 1 },
              },
            },
          ],
          overdue: [
            {
              $match: {
                stage: { $ne: "completed" },
                dueDate: { $ne: null, $lt: now },
              },
            },
            { $count: "total" },
          ],
          dueSoon: [
            {
              $match: {
                stage: { $ne: "completed" },
                dueDate: { $ne: null, $gte: now, $lte: nextWeek },
              },
            },
            { $count: "total" },
          ],
          total: [{ $count: "total" }],
        },
      },
    ]);

    const toCountMap = (rows = []) =>
      rows.reduce((result, row) => {
        result[row._id] = row.total;
        return result;
      }, {});
    const firstCount = (rows = []) => rows[0]?.total || 0;

    const last10Task = await Task.find(taskQuery)
      .populate({
        path: "team",
        select: "name role title email",
      })
      .populate({
        path: "project",
        select: "name code status",
      })
      .sort({ _id: -1 })
      .limit(10);

    const activeProjects = isAdminUser(req.user)
      ? await Project.countDocuments({ isArchived: false })
      : await Project.countDocuments({
          isArchived: false,
          ...getVisibleProjectQuery(req.user),
        });

    const users = await User.find({ isActive: true })
      .select("name title role systemRole isActive createdAt")
      .limit(10)
      .sort({ _id: -1 });

    const groupedTasks = toCountMap(facets?.byStage);
    const priorityCounts = toCountMap(facets?.byPriority);
    // Все приоритеты присутствуют на графике, даже с нулевым значением.
    const graphData = TASK_PRIORITIES.map((name) => ({
      name,
      total: priorityCounts[name] || 0,
    }));
    const totalTasks = firstCount(facets?.total);
    const clientReview = {
      "not requested": 0,
      pending: 0,
      approved: 0,
      "changes requested": 0,
      ...toCountMap(facets?.byReview),
    };
    const overdueTasks = firstCount(facets?.overdue);
    const dueSoonTasks = firstCount(facets?.dueSoon);
    const completedTasks = groupedTasks.completed || 0;
    const completionRate = totalTasks
      ? Math.round((completedTasks / totalTasks) * 100)
      : 0;
    const analytics = {
      clientReview,
      completionRate,
      dueSoonTasks,
      overdueTasks,
      openTasks: totalTasks - completedTasks,
    };

    // Combine results into a summary object
    const summary = {
      totalTasks,
      activeProjects,
      analytics,
      last10Task,
      users:
        isAdminUser(req.user) || req.user.systemRole === "manager" ? users : [],
      tasks: groupedTasks,
      graphData,
    };

    res
      .status(200)
      .json({ status: true, ...summary, message: "Успешно!" });
  } catch (error) {
    console.log(error);
    return res.status(400).json({ status: false, message: error.message });
  }
});

export const suggestTaskAssignment = asyncHandler(async (req, res) => {
  const {
    title = "",
    description = "",
    priority = "normal",
    project,
  } = req.body;
  const normalizedTitle = title?.toString?.().trim() || "";
  const normalizedDescription = description?.toString?.().trim() || "";

  if (!normalizedTitle && !normalizedDescription) {
    return sendValidationError(
      res,
      "Для подбора укажите название или описание задачи"
    );
  }

  const projectResult = normalizeOptionalObjectId(project, "project");

  if (projectResult.error) {
    return sendValidationError(res, projectResult.error);
  }

  let projectDoc = null;

  if (projectResult.id) {
    projectDoc = await Project.findById(projectResult.id).select(
      "owner manager members clients"
    );

    if (!projectDoc) {
      return res.status(404).json({ status: false, message: "Проект не найден" });
    }

    if (!canManageProject(projectDoc, req.user)) {
      return res.status(403).json({ status: false, message: "Недостаточно прав для этого действия" });
    }
  }

  // Ищем только по названию: regex по всему тексту описания практически
  // никогда не совпадает и при этом сканирует всю коллекцию.
  let duplicates = [];

  if (normalizedTitle.length >= 3) {
    const titleRegex = new RegExp(escapeRegex(normalizedTitle), "i");
    const duplicateQuery = {
      isTrashed: false,
      $or: [{ title: titleRegex }, { description: titleRegex }],
    };

    // Дубликаты не должны раскрывать задачи из недоступных пользователю проектов.
    if (!isAdminUser(req.user)) {
      const visibleProjectIds = await getVisibleProjectIds(req.user);
      const visibility = [{ team: req.user.userId }];

      if (visibleProjectIds.length) {
        visibility.push({ project: { $in: visibleProjectIds } });
      }

      duplicateQuery.$and = [{ $or: visibility }];
    }

    duplicates = await Task.find(duplicateQuery)
      .limit(5)
      .populate("team", "name title role");
  }

  const analysis = await analyzeTaskAssignment({
    description: normalizedDescription,
    priority,
    title: normalizedTitle,
  });
  const eligibleIds = projectDoc
    ? normalizeIds([projectDoc.owner, projectDoc.manager, projectDoc.members])
    : [];
  const candidateQuery = {
    isActive: true,
    systemRole: { $in: ["admin", "manager", "employee"] },
    ...(eligibleIds.length ? { _id: { $in: eligibleIds } } : {}),
  };
  const users = await User.find(candidateQuery).select(
    "name email title role skills capacity weeklyCapacityHours systemRole isActive"
  );
  const workloadTasks = await Task.find({
    isTrashed: false,
    team: { $in: users.map((user) => user._id) },
  }).select("title priority dueDate stage project team estimateHours spentHours");
  const tasksByUser = new Map();

  workloadTasks.forEach((task) => {
    (task.team || []).forEach((memberId) => {
      const key = memberId.toString();
      const list = tasksByUser.get(key) || [];

      list.push(task);
      tasksByUser.set(key, list);
    });
  });

  const assigneeSuggestions = users
    .map((user) =>
      scoreAssigneeCandidate(
        { ...user.toObject(), tasks: tasksByUser.get(user._id.toString()) || [] },
        analysis
      )
    )
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, 5);

  // Запоминаем рекомендацию, чтобы позже сверить её с реальным назначением.
  const suggestionLog = assigneeSuggestions.length
    ? await AssignmentSuggestion.create({
        requestedBy: req.user.userId,
        project: projectResult.id,
        title: normalizedTitle,
        recommendedRole: analysis.recommendedRole,
        confidence: analysis.confidence,
        source: analysis.source === "openai" ? "openai" : "heuristic",
        candidates: assigneeSuggestions.map((candidate) => ({
          user: candidate._id,
          score: candidate.match.score,
          level: candidate.match.level,
        })),
      })
    : null;

  res.status(200).json({
    duplicateCount: duplicates.length,
    duplicates,
    assignmentAnalysis: analysis,
    assigneeSuggestions,
    confidence: analysis.confidence,
    noCandidates: assigneeSuggestions.length === 0,
    recommendedRole: analysis.recommendedRole,
    requiredSkills: analysis.requiredSkills,
    suggestionId: suggestionLog?._id || null,
  });
});

// Сверяем, что руководитель сделал с рекомендацией.
const resolveSuggestionOutcome = async ({ suggestionId, task, userId }) => {
  if (!isValidObjectId(suggestionId)) return;

  const suggestion = await AssignmentSuggestion.findOne({
    _id: suggestionId,
    requestedBy: userId,
    outcome: "pending",
  });

  if (!suggestion) return;

  const assigned = normalizeIds(task.team);
  const ranked = suggestion.candidates.map((candidate) => candidate.user.toString());
  const topCandidate = ranked[0];

  suggestion.task = task._id;
  suggestion.assignedUsers = assigned;
  suggestion.decidedAt = new Date();
  suggestion.outcome = assigned.includes(topCandidate)
    ? "top"
    : assigned.some((id) => ranked.includes(id))
      ? "listed"
      : "rejected";

  await suggestion.save();
};

const getSuggestionStats = asyncHandler(async (req, res) => {
  const [rows] = await AssignmentSuggestion.aggregate([
    { $match: { outcome: { $ne: "pending" } } },
    {
      $facet: {
        byOutcome: [{ $group: { _id: "$outcome", total: { $sum: 1 } } }],
        byRole: [
          {
            $group: {
              _id: "$recommendedRole",
              total: { $sum: 1 },
              accepted: {
                $sum: { $cond: [{ $in: ["$outcome", ["top", "listed"]] }, 1, 0] },
              },
            },
          },
          { $sort: { total: -1 } },
        ],
        bySource: [
          {
            $group: {
              _id: "$source",
              total: { $sum: 1 },
              accepted: {
                $sum: { $cond: [{ $in: ["$outcome", ["top", "listed"]] }, 1, 0] },
              },
              averageConfidence: { $avg: "$confidence" },
            },
          },
        ],
        total: [{ $count: "total" }],
      },
    },
  ]);

  const outcomes = (rows?.byOutcome || []).reduce((result, row) => {
    result[row._id] = row.total;
    return result;
  }, {});
  const decided = rows?.total?.[0]?.total || 0;
  const accepted = (outcomes.top || 0) + (outcomes.listed || 0);
  const pending = await AssignmentSuggestion.countDocuments({ outcome: "pending" });
  const percent = (value) => (decided ? Math.round((value / decided) * 100) : 0);

  res.status(200).json({
    status: true,
    stats: {
      decided,
      pending,
      outcomes: {
        top: outcomes.top || 0,
        listed: outcomes.listed || 0,
        rejected: outcomes.rejected || 0,
      },
      // Точность: доля решений, где человек взял кого-то из рекомендованных.
      acceptanceRate: percent(accepted),
      topHitRate: percent(outcomes.top || 0),
      byRole: (rows?.byRole || []).map((row) => ({
        role: row._id,
        total: row.total,
        accepted: row.accepted,
        acceptanceRate: row.total ? Math.round((row.accepted / row.total) * 100) : 0,
      })),
      bySource: (rows?.bySource || []).map((row) => ({
        source: row._id,
        total: row.total,
        accepted: row.accepted,
        acceptanceRate: row.total ? Math.round((row.accepted / row.total) * 100) : 0,
        averageConfidence: Math.round((row.averageConfidence || 0) * 100) / 100,
      })),
    },
  });
});

export {
  createSubTask,
  createTask,
  exportTasks,
  getSuggestionStats,
  getTaskAudit,
  dashboardStatistics,
  deleteRestoreTask,
  duplicateTask,
  getTask,
  getTasks,
  postTaskActivity,
  trashTask,
  updateSubTaskStage,
  updateTask,
  updateTaskReview,
  updateTaskStage,
};
