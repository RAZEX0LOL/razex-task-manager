import asyncHandler from "express-async-handler";
import Notice from "../models/notis.js";
import Task from "../models/taskModel.js";
import User from "../models/userModel.js";
import OpenAI from "openai";
import {
  buildDuplicateFilters,
  calculateLoadScore,
  classifyTaskByKeywords,
  escapeRegex,
  normalizeRecommendedRole,
} from "../services/taskAssignment.js";
import { buildTaskAccessFilter } from "../services/taskAccess.js";

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const createTask = asyncHandler(async (req, res) => {
  try {
    const { userId } = req.user;
    const { title, team, stage, date, priority, assets, links, description } =
      req.body;

    //alert users of the task
    let text = "Вам назначена новая задача";
    if (team?.length > 1) {
      text = text + ` и еще ${team?.length - 1} человек.`;
    }

    text =
      text +
      ` Приоритет задачи установлен как ${priority}, поэтому проверьте и действуйте соответственно. Дата задачи — ${new Date(date).toDateString()}. Спасибо!!!`;

    const activity = {
      type: "assigned",
      activity: text,
      by: userId,
    };
    let newLinks = null;

    if (links) {
      newLinks = links?.split(",");
    }

    const task = await Task.create({
      title,
      team,
      stage: stage.toLowerCase(),
      date,
      priority: priority.toLowerCase(),
      assets,
      activities: activity,
      links: newLinks || [],
      description,
    });

    await Notice.create({
      team,
      text,
      task: task._id,
    });

    const users = await User.find({
      _id: team,
    });

    if (users) {
      for (let i = 0; i < users.length; i++) {
        const user = users[i];

        await User.findByIdAndUpdate(user._id, { $push: { tasks: task._id } });
      }
    }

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

    const task = await Task.findOne(buildTaskAccessFilter(id, req.user));
    if (!task) {
      return res.status(404).json({ status: false, message: "Task not found" });
    }

    //alert users of the task
    let text = "Вам назначена новая задача.";
    if (task.team?.length > 1) {
      text = text + ` и еще ${task.team?.length - 1} человек.`;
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
      title: `Duplicate - ${task.title}`,
      date: task.date,
      team: task.team,
      subTasks: task.subTasks,
      assets: task.assets,
      links: task.links,
      priority: task.priority,
      stage: task.stage,
      activities: activity,
      description: task.description,
    });

    await Notice.create({
      team: newTask.team,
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
  const { title, date, team, stage, priority, assets, links, description } =
    req.body;

  try {
    const task = await Task.findById(id);

    let newLinks = [];

    if (links) {
      newLinks = links.split(",");
    }

    task.title = title;
    task.date = date;
    task.priority = priority.toLowerCase();
    task.assets = assets;
    task.stage = stage.toLowerCase();
    task.team = team;
    task.links = newLinks;
    task.description = description;

    await task.save();

    res
      .status(200)
      .json({ status: true, message: "Задача продублирована успешно!" });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const updateTaskStage = asyncHandler(async (req, res) => {
  try {
    const { id } = req.params;
    const { stage } = req.body;

    const task = await Task.findOne(buildTaskAccessFilter(id, req.user));
    if (!task) {
      return res.status(404).json({ status: false, message: "Task not found" });
    }

    task.stage = stage.toLowerCase();

    await task.save();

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

    const task = await Task.findOneAndUpdate(
      {
        ...buildTaskAccessFilter(taskId, req.user),
        "subTasks._id": subTaskId,
      },
      {
        $set: {
          "subTasks.$.isCompleted": status,
        },
      }
    );

    if (!task) {
      return res.status(404).json({ status: false, message: "Task not found" });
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
    const newSubTask = {
      title,
      date,
      tag,
      isCompleted: false,
    };

    const task = await Task.findById(id);

    task.subTasks.push(newSubTask);

    await task.save();

    res
      .status(200)
      .json({ status: true, message: "Подзадача была создана успешно!" });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const getTasks = asyncHandler(async (req, res) => {
  const { userId, isAdmin } = req.user;
  const { stage, isTrashed, search } = req.query;

  let query = { isTrashed: isTrashed ? true : false };

  if (!isAdmin) {
    query.team = { $all: [userId] };
  }
  if (stage) {
    query.stage = stage;
  }

  if (search) {
    const safeSearch = escapeRegex(search.trim());
    const searchQuery = {
      $or: [
        { title: { $regex: safeSearch, $options: "i" } },
        { stage: { $regex: safeSearch, $options: "i" } },
        { priority: { $regex: safeSearch, $options: "i" } },
      ],
    };
    query = { ...query, ...searchQuery };
  }

  let queryResult = Task.find(query)
    .populate({
      path: "team",
      select: "name title email",
    })
    .sort({ _id: -1 });

  const tasks = await queryResult;

  res.status(200).json({
    status: true,
    tasks,
  });
});

const getTask = asyncHandler(async (req, res) => {
  try {
    const { id } = req.params;

    const task = await Task.findOne(buildTaskAccessFilter(id, req.user))
      .populate({
        path: "team",
        select: "name title role email",
      })
      .populate({
        path: "activities.by",
        select: "name",
      })
      .sort({ _id: -1 });

    if (!task) {
      return res.status(404).json({ status: false, message: "Task not found" });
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

const postTaskActivity = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { userId } = req.user;
  const { type, activity } = req.body;

  try {
    const task = await Task.findOne(buildTaskAccessFilter(id, req.user));
    if (!task) {
      return res.status(404).json({ status: false, message: "Task not found" });
    }

    const data = {
      type,
      activity,
      by: userId,
    };
    task.activities.push(data);

    await task.save();

    res
      .status(200)
      .json({ status: true, message: "Активность успешно опубликована." });
  } catch (error) {
    return res.status(400).json({ status: false, message: error.message });
  }
});

const trashTask = asyncHandler(async (req, res) => {
  const { id } = req.params;

  try {
    const task = await Task.findById(id);

    task.isTrashed = true;

    await task.save();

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

    if (actionType === "delete") {
      await Task.findByIdAndDelete(id);
    } else if (actionType === "deleteAll") {
      await Task.deleteMany({ isTrashed: true });
    } else if (actionType === "restore") {
      const resp = await Task.findById(id);

      resp.isTrashed = false;

      resp.save();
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
    const { userId, isAdmin } = req.user;

    // Fetch all tasks from the database
    const allTasks = isAdmin
      ? await Task.find({
          isTrashed: false,
        })
          .populate({
            path: "team",
            select: "name role title email",
          })
          .sort({ _id: -1 })
      : await Task.find({
          isTrashed: false,
          team: { $all: [userId] },
        })
          .populate({
            path: "team",
            select: "name role title email",
          })
          .sort({ _id: -1 });

    const users = await User.find({ isActive: true })
      .select("name title role isActive createdAt")
      .limit(10)
      .sort({ _id: -1 });

    // Group tasks by stage and calculate counts
    const groupedTasks = allTasks?.reduce((result, task) => {
      const stage = task.stage;

      if (!result[stage]) {
        result[stage] = 1;
      } else {
        result[stage] += 1;
      }

      return result;
    }, {});

    const graphData = Object.entries(
      allTasks?.reduce((result, task) => {
        const { priority } = task;
        result[priority] = (result[priority] || 0) + 1;
        return result;
      }, {})
    ).map(([name, total]) => ({ name, total }));

    // Calculate total tasks
    const totalTasks = allTasks.length;
    const last10Task = allTasks?.slice(0, 10);

    // Combine results into a summary object
    const summary = {
      totalTasks,
      last10Task,
      users: isAdmin ? users : [],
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

// // проверка дубликатов + классификация + предложение исполнителя
// export const suggestTaskAssignment = asyncHandler(async (req, res) => {
//   const { title = "", description = "" } = req.body;
//
//   // 1) Поиск дубликатов (по title или description)
//   const dupFilter = [
//     { title: { $regex: new RegExp(title, "i") } },
//     { description: { $regex: new RegExp(title, "i") } },
//     { title: { $regex: new RegExp(description, "i") } },
//     { description: { $regex: new RegExp(description, "i") } },
//   ];
//   const duplicates = await Task.find({ $or: dupFilter })
//       .limit(5)
//       .populate("team", "name title role");
//
//   if (duplicates.length) {
//     return res.status(200).json({ duplicates });
//   }
//
//   // 2) Простая классификация по ключевым словам
//   const text = `${title}\n\n${description}`.trim();
//   const specialization = await classifySpecialization(text);
//
//   // 3) Выбор активного пользователя с наименьшим числом задач
//   const candidates = await User.find({ role: specialization, isActive: true })
//       .populate("tasks", "_id");
//   candidates.sort((a, b) => a.tasks.length - b.tasks.length);
//   const suggestedUser = candidates[0] || null;
//
//   res.status(200).json({
//     duplicates: [],
//     specialization,
//     suggestedUser: suggestedUser
//         ? { _id: suggestedUser._id, name: suggestedUser.name, role: suggestedUser.role }
//         : null,
//   });
// });


export const suggestTaskAssignment = asyncHandler(async (req, res) => {
  const { title = "", description = "" } = req.body;

  // 1) Динамический фильтр дубликатов
  const dupFilter = buildDuplicateFilters(title, description);

  let duplicates = [];
  if (dupFilter.length) {
    duplicates = await Task.find({ $or: dupFilter })
        .limit(5)
        .populate("team", "name title role");
  }
  if (duplicates.length) {
    return res.status(200).json({ duplicates });
  }

  // 2) Классификация роли через OpenAI
  const systemPrompt = `
    Ты — ассистент, распределяющий задачи по ролям.
    Выбери ровно одну роль из: Frontend, Backend, DevOps, Designer, QA.
    Если ни одна не подходит — ответь "None".
  `.trim();
  const userPrompt = `
    Title: ${title}
    Description: ${description}
  `.trim();

  let recommendedRole = classifyTaskByKeywords(`${title}\n${description}`);
  if (openai) {
    try {
      const { choices } = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ]
      });
      recommendedRole = normalizeRecommendedRole(choices[0].message.content) || recommendedRole;
    } catch (err) {
      console.error("OpenAI classification failed, using keyword fallback:", err);
    }
  }

  // 3) Если роль не из списка — нет кандидатов
  if (!recommendedRole) {
    return res.status(200).json({
      duplicates: [],
      noCandidates: true
    });
  }

  // 4) Подбор кандидатов и подсчет нагрузки
  const now = new Date();

  const candidates = await User.find({
    role:     recommendedRole,
    isActive: true
  }).populate({
    path:   "tasks",
    select: "title priority date"    // вытягиваем поле date, а не dueDate
  });

  const scored = candidates.map((user) => ({
    user,
    loadScore: calculateLoadScore(user.tasks, now),
  }));

  // 5) Сортировка и топ-3
  const assigneeSuggestions = scored
      .sort((a, b) => a.loadScore - b.loadScore)
      .slice(0, 3)
      .map(({ user }) => ({
        _id:       user._id,
        name:      user.name,
        email:     user.email,
        role:      user.role,
        taskCount: user.tasks.length,
        tasks:     user.tasks.map(t => ({
          _id:      t._id,
          title:    t.title,
          priority: t.priority,
          date:     t.date      // дедлайн теперь приходит в поле date
        }))
      }));

  // 6) Ответ клиенту
  res.status(200).json({
    duplicates: [],
    recommendedRole,
    assigneeSuggestions
  });
});

export {
  createSubTask,
  createTask,
  dashboardStatistics,
  deleteRestoreTask,
  duplicateTask,
  getTask,
  getTasks,
  postTaskActivity,
  trashTask,
  updateSubTaskStage,
  updateTask,
  updateTaskStage,
};
