import asyncHandler from "express-async-handler";
import OpenAI from "openai";
import Conversation from "../models/conversationModel.js";
import Notice from "../models/notis.js";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";
import {
  isAdminUser,
  normalizeSystemRole,
} from "../utils/accessControl.js";
import createJWT from "../utils/index.js";
import {
  escapeRegex,
  isNonEmptyString,
  isValidEmail,
  isValidObjectId,
  parsePagination,
  sendValidationError,
} from "../utils/validation.js";

const isValidSystemRole = (value) => {
  if (value === undefined) return true;

  const normalized = value?.toString?.().trim().toLowerCase();
  return normalizeSystemRole(normalized, "") === normalized;
};

const SKILL_LEVELS = ["junior", "middle", "senior", "expert"];

const normalizeSkills = (skills) => {
  if (skills === undefined) return { skills: undefined };

  const source = Array.isArray(skills)
    ? skills
    : skills
        ?.toString?.()
        .split(",")
        .map((name) => ({ name }));

  if (!Array.isArray(source)) {
    return { error: "Навыки должны быть списком или строкой через запятую" };
  }

  const normalized = source
    .map((skill) => {
      const name =
        typeof skill === "string"
          ? skill.trim()
          : skill?.name?.toString?.().trim();
      const level =
        typeof skill === "object" && skill?.level
          ? skill.level.toString().trim().toLowerCase()
          : "middle";

      return {
        name,
        level: SKILL_LEVELS.includes(level) ? level : "middle",
      };
    })
    .filter((skill) => skill.name)
    .filter(
      (skill, index, items) =>
        items.findIndex(
          (item) => item.name.toLowerCase() === skill.name.toLowerCase()
        ) === index
    );

  return { skills: normalized };
};

const normalizeWeeklyHours = (value) => {
  if (value === undefined || value === null || value === "") {
    return { weeklyCapacityHours: undefined };
  }

  const hours = Number(value);

  if (!Number.isFinite(hours) || hours < 1 || hours > 80) {
    return { error: "Недельная емкость должна быть числом от 1 до 80 часов" };
  }

  return { weeklyCapacityHours: Math.round(hours) };
};

const normalizeCapacity = (capacity) => {
  if (capacity === undefined || capacity === null || capacity === "") {
    return { capacity: undefined };
  }

  const value = Number(capacity);

  if (!Number.isFinite(value) || value < 1 || value > 20) {
    return { error: "Рабочая емкость должна быть числом от 1 до 20" };
  }

  return { capacity: Math.round(value) };
};

const createOpenAIClient = () =>
  process.env.OPENAI_API_KEY
    ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
    : null;

const normalizeAnalysisList = (items) => {
  if (Array.isArray(items)) {
    return items
      .map((item) => item?.toString?.().trim())
      .filter(Boolean);
  }

  if (typeof items === "string") {
    return items
      .split(/\n|;/)
      .map((item) => item.replace(/^[-\d.)\s]+/, "").trim())
      .filter(Boolean);
  }

  return [];
};

const parseEmployeeAnalysisContent = (content, fallback) => {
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

    return {
      focusAreas: normalizeAnalysisList(parsed.focusAreas).length
        ? normalizeAnalysisList(parsed.focusAreas)
        : fallback.focusAreas,
      recommendations: normalizeAnalysisList(parsed.recommendations).length
        ? normalizeAnalysisList(parsed.recommendations)
        : fallback.recommendations,
      risks: normalizeAnalysisList(parsed.risks).length
        ? normalizeAnalysisList(parsed.risks)
        : fallback.risks,
      strengths: normalizeAnalysisList(parsed.strengths).length
        ? normalizeAnalysisList(parsed.strengths)
        : fallback.strengths,
      summary: parsed.summary?.toString?.().trim() || fallback.summary,
    };
  } catch {
    return {
      ...fallback,
      summary: withoutFence.startsWith("{") ? fallback.summary : withoutFence,
    };
  }
};

const serializeUser = (user) => {
  const data = user.toObject ? user.toObject() : { ...user };
  delete data.password;
  data.mustChangePassword = Boolean(data.mustChangePassword);
  data.systemRole = normalizeSystemRole(
    data.systemRole,
    data.isAdmin ? "admin" : "employee"
  );
  data.isAdmin = isAdminUser(data);
  return data;
};

// POST request - login user
const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email?.trim?.().toLowerCase();

  if (!isValidEmail(normalizedEmail) || !isNonEmptyString(password)) {
    return sendValidationError(res, "Укажите email и пароль");
  }

  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    return res
      .status(401)
      .json({ status: false, message: "Неверный email или пароль" });
  }

  if (!user?.isActive) {
    return res.status(401).json({
      status: false,
      message: "Аккаунт отключен, обратитесь к администратору",
    });
  }

  const isMatch = await user.matchPassword(password);

  if (user && isMatch) {
    createJWT(res, user._id, user.passwordChangedAt);

    res.status(200).json(serializeUser(user));
  } else {
    return res
      .status(401)
      .json({ status: false, message: "Неверный email или пароль" });
  }
});

// POST - Register a new user
const registerUser = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    isAdmin,
    role,
    systemRole,
    title,
    skills,
    capacity,
  } = req.body;
  const normalizedEmail = email?.trim?.().toLowerCase();

  if (!isNonEmptyString(name)) {
    return sendValidationError(res, "Укажите имя");
  }

  if (!isValidEmail(normalizedEmail)) {
    return sendValidationError(res, "Укажите корректный email");
  }

  if (!isNonEmptyString(password) || password.length < 6) {
    return sendValidationError(
      res,
      "Пароль должен содержать минимум 6 символов"
    );
  }

  if (!isNonEmptyString(role) || !isNonEmptyString(title)) {
    return sendValidationError(res, "Укажите роль и специальность");
  }

  if (!isValidSystemRole(systemRole)) {
    return sendValidationError(res, "Некорректная системная роль");
  }

  const skillsResult = normalizeSkills(skills);
  const capacityResult = normalizeCapacity(capacity);

  if (skillsResult.error || capacityResult.error) {
    return sendValidationError(res, skillsResult.error || capacityResult.error);
  }

  const userExists = await User.findOne({ email: normalizedEmail });

  if (userExists) {
    return res
      .status(400)
      .json({ status: false, message: "Пользователь с таким email уже существует" });
  }

  const normalizedSystemRole = normalizeSystemRole(
    systemRole,
    isAdmin ? "admin" : "employee"
  );

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    isAdmin: normalizedSystemRole === "admin" || Boolean(isAdmin),
    systemRole: normalizedSystemRole,
    role: role.trim(),
    title: title.trim(),
    // Пароль задаёт администратор, поэтому владелец аккаунта обязан его сменить.
    mustChangePassword: true,
    ...(skillsResult.skills !== undefined ? { skills: skillsResult.skills } : {}),
    ...(capacityResult.capacity !== undefined
      ? { capacity: capacityResult.capacity }
      : {}),
  });

  if (user) {
    res.status(201).json({
      status: true,
      message: "Пользователь создан",
      user: serializeUser(user),
    });
  } else {
    return res
      .status(400)
      .json({ status: false, message: "Некорректные данные пользователя" });
  }
});

// POST -  Logout user / clear cookie
const logoutUser = (req, res) => {
  res.cookie("token", "", {
    httpOnly: true,
    expires: new Date(0),
  });
  res.status(200).json({ message: "Вы вышли из системы" });
};

const getTeamList = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const pagination = parsePagination(req.query, 100);

  if (pagination.error) {
    return sendValidationError(res, pagination.error);
  }

  let query = {};

  if (search) {
    const regex = new RegExp(escapeRegex(search.toString().trim()), "i");
    const searchQuery = {
      $or: [
        { title: regex },
        { name: regex },
        { role: regex },
        { email: regex },
      ],
    };
    query = { ...query, ...searchQuery };
  }

  const { limit, page, skip } = pagination;
  const [users, total] = await Promise.all([
    User.find(query)
      .select("name title role skills capacity weeklyCapacityHours systemRole email isAdmin isActive")
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(query),
  ]);

  res.status(200).json({
    status: true,
    users,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    hasMore: skip + users.length < total,
  });
});

const buildUserProfilePayload = async (user) => {
  const userId = user._id;

  const tasks = await Task.find({ team: userId, isTrashed: false })
    .select("title stage priority dueDate project estimateHours spentHours")
    .populate("project", "name code status")
    .sort({ dueDate: 1 })
    .limit(30);
  const now = new Date();
  const activeTasks = tasks.filter((task) => task.stage !== "completed");
  const overdueTasks = activeTasks.filter(
    (task) => task.dueDate && task.dueDate < now
  );
  const dueSoonTasks = activeTasks.filter((task) => {
    if (!task.dueDate) return false;
    const daysLeft = (task.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    return daysLeft >= 0 && daysLeft <= 7;
  });
  const completedTasks = tasks.filter((task) => task.stage === "completed");
  const sumHours = (list, field) =>
    Math.round(list.reduce((sum, task) => sum + (Number(task[field]) || 0), 0) * 4) / 4;
  const estimatedHours = sumHours(activeTasks, "estimateHours");
  const spentHours = sumHours(tasks, "spentHours");
  const weeklyCapacityHours = user.weeklyCapacityHours || 40;
  // Часы точнее штук, но если оценок нет - считаем по количеству, как раньше.
  const estimatedCount = activeTasks.filter(
    (task) => Number(task.estimateHours) > 0
  ).length;
  const useHours =
    estimatedHours > 0 && estimatedCount >= Math.ceil(activeTasks.length / 2);

  return {
    user: serializeUser(user),
    profile: {
      summary: {
        activeTasks: activeTasks.length,
        capacity: user.capacity || 5,
        completedTasks: completedTasks.length,
        dueSoonTasks: dueSoonTasks.length,
        estimatedHours,
        overdueTasks: overdueTasks.length,
        spentHours,
        totalTasks: tasks.length,
        utilization: useHours
          ? Math.round((estimatedHours / weeklyCapacityHours) * 100)
          : user.capacity
            ? Math.round((activeTasks.length / user.capacity) * 100)
            : 0,
        utilizationBasis: useHours ? "hours" : "tasks",
        weeklyCapacityHours,
      },
      tasks,
    },
  };
};

const buildEmployeeFallbackAnalysis = ({ profile, user }) => {
  const summary = profile.summary || {};
  const skills = (user.skills || []).map((skill) => skill.name).filter(Boolean);
  const utilization = summary.utilization || 0;
  const strengths = [];
  const risks = [];
  const recommendations = [];
  const focusAreas = skills.slice(0, 5);

  if (skills.length) {
    strengths.push(`Заполнены ключевые компетенции: ${skills.slice(0, 4).join(", ")}.`);
  } else {
    risks.push("У сотрудника не заполнены навыки, AI-подбор задач будет менее точным.");
    recommendations.push("Заполнить навыки сотрудника в профиле команды.");
  }

  if (utilization < 70) {
    strengths.push("Текущая загрузка ниже рабочей емкости, есть резерв для новых задач.");
  } else if (utilization >= 100) {
    risks.push("Загрузка достигла или превысила рабочую емкость.");
    recommendations.push("Не назначать новые срочные задачи без перераспределения нагрузки.");
  }

  if (summary.overdueTasks > 0) {
    risks.push(`Есть просроченные задачи: ${summary.overdueTasks}.`);
    recommendations.push("Разобрать просроченные задачи и обновить сроки или ответственных.");
  }

  if (summary.dueSoonTasks > 0) {
    recommendations.push(
      `Проверить задачи с дедлайном в ближайшие 7 дней: ${summary.dueSoonTasks}.`
    );
  }

  if (!strengths.length) {
    strengths.push("Профиль пригоден для базовой оценки нагрузки и назначений.");
  }

  if (!risks.length) {
    risks.push("Критичных рисков по текущей нагрузке не выявлено.");
  }

  if (!recommendations.length) {
    recommendations.push("Поддерживать актуальность навыков и рабочей емкости в профиле.");
  }

  return {
    focusAreas: focusAreas.length ? focusAreas : [user.role],
    recommendations,
    risks,
    strengths,
    summary: `${user.name}: активных задач ${summary.activeTasks || 0} из ${
      summary.capacity || user.capacity || 5
    }, загрузка ${utilization}%.`,
  };
};

const analyzeEmployeeProfile = async ({ profile, user }) => {
  const fallback = buildEmployeeFallbackAnalysis({ profile, user });
  const openai = createOpenAIClient();

  if (!openai) return { ...fallback, source: "heuristic" };

  const tasksContext = (profile.tasks || [])
    .slice(0, 12)
    .map(
      (task) =>
        `- ${task.title}; статус: ${task.stage}; приоритет: ${
          task.priority
        }; срок: ${task.dueDate ? task.dueDate.toISOString().slice(0, 10) : "не указан"}`
    )
    .join("\n");
  const skillsContext =
    (user.skills || []).map((skill) => skill.name).filter(Boolean).join(", ") ||
    "не заполнены";

  try {
    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
      messages: [
        {
          role: "system",
          content:
            'Ты HR/PM аналитик команды. Верни только валидный JSON без markdown. Схема: {"summary":"краткий вывод","strengths":["сильная сторона"],"risks":["риск"],"recommendations":["рекомендация"],"focusAreas":["направление развития"]}. Пиши по-русски, конкретно и деловым стилем.',
        },
        {
          role: "user",
          content: `Сотрудник: ${user.name}\nДолжность: ${user.title}\nРоль: ${
            user.role
          }\nНавыки: ${skillsContext}\nРабочая емкость: ${
            user.capacity || 5
          }\nСводка: ${JSON.stringify(profile.summary)}\nЗадачи:\n${
            tasksContext || "Нет задач"
          }`,
        },
      ],
      max_completion_tokens: 500,
    });

    return {
      ...parseEmployeeAnalysisContent(
        response.choices[0]?.message?.content,
        fallback
      ),
      source: "openai",
    };
  } catch (error) {
    console.warn("OpenAI employee analysis failed, using fallback", error);
    return { ...fallback, source: "heuristic" };
  }
};

const getUserProfile = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const user = await User.findById(userId);

  if (!user) {
    return res.status(404).json({ status: false, message: "Пользователь не найден" });
  }

  res.status(200).json({
    status: true,
    ...(await buildUserProfilePayload(user)),
  });
});

const getTeamMemberProfile = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return sendValidationError(res, "Некорректный идентификатор пользователя");
  }

  const user = await User.findById(id);

  if (!user) {
    return res.status(404).json({ status: false, message: "Пользователь не найден" });
  }

  res.status(200).json({
    status: true,
    ...(await buildUserProfilePayload(user)),
  });
});

const analyzeTeamMemberProfile = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return sendValidationError(res, "Некорректный идентификатор пользователя");
  }

  const user = await User.findById(id);

  if (!user) {
    return res.status(404).json({ status: false, message: "Пользователь не найден" });
  }

  const payload = await buildUserProfilePayload(user);
  const analysis = await analyzeEmployeeProfile(payload);

  res.status(200).json({
    status: true,
    analysis,
  });
});

// @GET  - get user notifications
const getNotificationsList = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { filter } = req.query;
  const pagination = parsePagination(req.query, 20);

  if (pagination.error) {
    return sendValidationError(res, pagination.error);
  }

  const { limit, page, skip } = pagination;
  const query = {
    team: userId,
    // По умолчанию отдаём непрочитанные - на них висит счётчик в шапке.
    ...(filter === "all" ? {} : { isRead: { $nin: [userId] } }),
  };

  const [notifications, total, unreadCount] = await Promise.all([
    Notice.find(query)
      .populate("task", "title")
      .populate("conversation", "title type")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Notice.countDocuments(query),
    Notice.countDocuments({ team: userId, isRead: { $nin: [userId] } }),
  ]);

  res.status(200).json({
    status: true,
    notifications: notifications.map((item) => ({
      ...item.toObject(),
      isReadByMe: item.isRead.some((id) => id.toString() === userId),
    })),
    total,
    unreadCount,
    page,
    limit,
    hasMore: skip + notifications.length < total,
  });
});

// @GET  - get user task status
const getUserTaskStatus = asyncHandler(async (req, res) => {
  const users = await User.find()
    .select("name title role skills capacity weeklyCapacityHours systemRole email isAdmin isActive")
    .sort({ _id: -1 });

  // Нагрузка считается по актуальным задачам, а не по денормализованному User.tasks:
  // последнее поле рассинхронизируется и включает задачи из корзины.
  const tasks = await Task.find({
    isTrashed: false,
    team: { $in: users.map((user) => user._id) },
  }).select("title stage priority dueDate team estimateHours spentHours");

  const tasksByUser = new Map();

  tasks.forEach((task) => {
    (task.team || []).forEach((memberId) => {
      const key = memberId.toString();
      const list = tasksByUser.get(key) || [];

      list.push({
        _id: task._id,
        dueDate: task.dueDate,
        estimateHours: task.estimateHours,
        priority: task.priority,
        spentHours: task.spentHours,
        stage: task.stage,
        title: task.title,
      });
      tasksByUser.set(key, list);
    });
  });

  res.status(200).json(
    users.map((user) => ({
      ...serializeUser(user),
      tasks: tasksByUser.get(user._id.toString()) || [],
    }))
  );
});

// @GET  - get user notifications
const markNotificationRead = asyncHandler(async (req, res) => {
  try {
    const { userId } = req.user;
    const { isReadType, id } = req.query;

    if (isReadType === "all") {
      await Notice.updateMany(
        { team: userId, isRead: { $nin: [userId] } },
        { $push: { isRead: userId } },
        { new: true }
      );
    } else {
      if (!isValidObjectId(id)) {
        return sendValidationError(res, "Некорректный идентификатор уведомления");
      }

      const notice = await Notice.findOneAndUpdate(
        { _id: id, team: userId, isRead: { $nin: [userId] } },
        { $push: { isRead: userId } },
        { new: true }
      );

      if (!notice) {
        return res
          .status(404)
          .json({ status: false, message: "Уведомление не найдено" });
      }
    }
    res.status(201).json({ status: true, message: "Done" });
  } catch (error) {
    console.log(error);
    return res.status(400).json({ status: false, message: error.message });
  }
});

// PUT - Update user profile
const updateUserProfile = asyncHandler(async (req, res) => {
  const { userId, isAdmin } = req.user;
  const { _id } = req.body;

  const id = isAdmin ? _id || userId : userId;

  if (!isValidObjectId(id)) {
    return sendValidationError(res, "Некорректный идентификатор пользователя");
  }

  const user = await User.findById(id);

  if (user) {
    const isEditingSelf = userId === id;

    if (req.body.name !== undefined) {
      if (!isNonEmptyString(req.body.name)) {
        return sendValidationError(res, "Укажите имя");
      }

      user.name = req.body.name.trim();
    }

    // user.email = req.body.email || user.email;
    if (req.body.title !== undefined) {
      if (!isNonEmptyString(req.body.title)) {
        return sendValidationError(res, "Укажите специальность");
      }

      user.title = req.body.title.trim();
    }

    if (req.body.skills !== undefined) {
      const skillsResult = normalizeSkills(req.body.skills);

      if (skillsResult.error) {
        return sendValidationError(res, skillsResult.error);
      }

      user.skills = skillsResult.skills;
    }

    if (req.body.capacity !== undefined) {
      const capacityResult = normalizeCapacity(req.body.capacity);

      if (capacityResult.error) {
        return sendValidationError(res, capacityResult.error);
      }

      user.capacity = capacityResult.capacity;
    }

    if (req.body.weeklyCapacityHours !== undefined) {
      const hoursResult = normalizeWeeklyHours(req.body.weeklyCapacityHours);

      if (hoursResult.error) {
        return sendValidationError(res, hoursResult.error);
      }

      user.weeklyCapacityHours = hoursResult.weeklyCapacityHours;
    }

    if (isAdmin) {
      if (req.body.role !== undefined) {
        if (!isNonEmptyString(req.body.role)) {
          return sendValidationError(res, "Укажите роль");
        }

        user.role = req.body.role.trim();
      }

      if (!isEditingSelf && req.body.systemRole !== undefined) {
        if (!isValidSystemRole(req.body.systemRole)) {
          return sendValidationError(res, "Некорректная системная роль");
        }

        const nextSystemRole = normalizeSystemRole(
          req.body.systemRole,
          user.systemRole
        );
        user.systemRole = nextSystemRole;
        user.isAdmin = nextSystemRole === "admin";
      } else if (!isEditingSelf && typeof req.body.isAdmin === "boolean") {
        user.isAdmin = req.body.isAdmin;
        user.systemRole = req.body.isAdmin ? "admin" : "employee";
      }

      if (
        !isEditingSelf &&
        req.body.isActive !== undefined &&
        typeof req.body.isActive !== "boolean"
      ) {
        return sendValidationError(res, "Поле isActive должно быть логическим значением");
      }

      if (!isEditingSelf && typeof req.body.isActive === "boolean") {
        user.isActive = req.body.isActive;
      }
    }

    const updatedUser = await user.save();

    res.status(201).json({
      status: true,
      message: "Профиль обновлен",
      user: serializeUser(updatedUser),
    });
  } else {
    res.status(404).json({ status: false, message: "Пользователь не найден" });
  }
});

// PUT - active/disactivate user profile
const activateUserProfile = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return sendValidationError(res, "Некорректный идентификатор пользователя");
  }

  if (typeof req.body.isActive !== "boolean") {
    return sendValidationError(res, "Поле isActive должно быть логическим значением");
  }

  if (req.user.userId === id && req.body.isActive === false) {
    return res.status(400).json({
      status: false,
      message: "Нельзя отключить собственный аккаунт",
    });
  }

  const user = await User.findById(id);

  if (user) {
    user.isActive = req.body.isActive;

    await user.save();

    res.status(201).json({
      status: true,
      message: `User account has been ${
        user?.isActive ? "activated" : "disabled"
      }`,
    });
  } else {
    res.status(404).json({ status: false, message: "Пользователь не найден" });
  }
});

const changeUserPassword = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { currentPassword, password } = req.body;

  if (!isNonEmptyString(currentPassword)) {
    return sendValidationError(res, "Введите текущий пароль");
  }

  if (!isNonEmptyString(password) || password.length < 6) {
    return sendValidationError(
      res,
      "Пароль должен содержать минимум 6 символов"
    );
  }

  const user = await User.findById(userId);

  if (user) {
    const isMatch = await user.matchPassword(currentPassword);

    if (!isMatch) {
      return res
        .status(400)
        .json({ status: false, message: "Текущий пароль указан неверно" });
    }

    user.password = password;
    user.mustChangePassword = false;

    await user.save();

    user.password = undefined;

    // Старые токены отозваны меткой passwordChangedAt, поэтому текущей
    // сессии сразу выдаем новый - иначе пользователя выбросит на логин.
    createJWT(res, user._id, user.passwordChangedAt);

    res.status(200).json({
      status: true,
      message: `Пароль изменен`,
    });
  } else {
    res.status(404).json({ status: false, message: "Пользователь не найден" });
  }
});

// DELETE - delete user account
const deleteUserProfile = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return sendValidationError(res, "Некорректный идентификатор пользователя");
  }

  if (req.user.userId === id) {
    return res.status(400).json({
      status: false,
      message: "Нельзя удалить собственный аккаунт",
    });
  }

  const user = await User.findById(id);

  if (!user) {
    return res.status(404).json({ status: false, message: "Пользователь не найден" });
  }

  if (isAdminUser(user)) {
    const otherAdmins = await User.countDocuments({
      _id: { $ne: user._id },
      isActive: true,
      $or: [{ isAdmin: true }, { systemRole: "admin" }],
    });

    if (!otherAdmins) {
      return res.status(400).json({
        status: false,
        message: "Нельзя удалить последнего активного администратора",
      });
    }
  }

  // Владельца или руководителя проекта нельзя просто стереть: поле owner
  // обязательное, проект остался бы в неконсистентном состоянии.
  const ownedProjects = await Project.countDocuments({
    $or: [{ owner: user._id }, { manager: user._id }],
  });

  if (ownedProjects) {
    return res.status(400).json({
      status: false,
      message:
        "Пользователь владеет проектами или руководит ими. Переназначьте их перед удалением аккаунта",
    });
  }

  await User.findByIdAndDelete(user._id);

  // Чистим ссылки, иначе в задачах, проектах, беседах и уведомлениях
  // остаются идентификаторы несуществующего пользователя.
  await Promise.all([
    Task.updateMany({ team: user._id }, { $pull: { team: user._id } }),
    Project.updateMany(
      { $or: [{ members: user._id }, { clients: user._id }] },
      { $pull: { members: user._id, clients: user._id } }
    ),
    Conversation.updateMany(
      { participants: user._id },
      { $pull: { participants: user._id } }
    ),
    Notice.updateMany(
      { $or: [{ team: user._id }, { isRead: user._id }] },
      { $pull: { team: user._id, isRead: user._id } }
    ),
  ]);

  await Notice.deleteMany({ team: { $size: 0 } });

  res.status(200).json({ status: true, message: "Пользователь удален" });
});

export {
  activateUserProfile,
  analyzeTeamMemberProfile,
  changeUserPassword,
  deleteUserProfile,
  getNotificationsList,
  getTeamList,
  getTeamMemberProfile,
  getUserProfile,
  getUserTaskStatus,
  loginUser,
  logoutUser,
  markNotificationRead,
  registerUser,
  updateUserProfile,
};
