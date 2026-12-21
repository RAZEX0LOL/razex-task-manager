import asyncHandler from "express-async-handler";
import { z } from "zod/v4";
import Project from "../models/projectModel.js";
import Task from "../models/taskModel.js";
import Notice from "../models/notis.js";
import User from "../models/userModel.js";
import AuditLog from "../models/auditLogModel.js";
import {
  Baseline,
  Requirement,
  Agreement,
  CustomerReport,
  Experiment,
} from "../models/governanceModel.js";
import {
  ChangeRequest,
  KnowledgeDocument,
  AiRun,
} from "../models/workspaceModel.js";
import { normalizeIds, toId, isClientUser } from "../utils/accessControl.js";
import {
  criticalPath,
  compareBaseline,
  readiness,
  summarizeExperiments,
} from "../utils/projectGovernance.js";
import { analyzeWorkspace } from "../utils/workspaceAI.js";
import createAuditLog from "../utils/auditLog.js";
import { publishToUsers } from "../utils/realtime.js";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) =>
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
  );
const text = z.string().trim().min(1).max(10000);
const versioned = { id, version: z.number().int().min(1) };
const fail = (res, status, message) => {
  res.status(status);
  throw new Error(message);
};
const parse = (res, schema, body) => {
  const result = schema.safeParse(body);
  if (!result.success)
    fail(res, 400, "Проверьте обязательные поля и формат данных");
  return result.data;
};
const clients = (req) => normalizeIds(req.project.clients);
const canDecide = (req) =>
  clients(req).length ? clients(req).includes(req.user.userId) : req.manage;
const dueAt = (req) =>
  new Date(Date.now() + (req.project.slaDays || 7) * 86400000);
const taskFields =
  "title description stage dueDate estimateHours spentHours team assets links subTasks clientReview activities createdAt updatedAt";
const loadTasks = async (req) => {
  const tasks = await Task.find({ project: req.project._id, isTrashed: false })
    .select(taskFields)
    .limit(1001)
    .lean();
  if (tasks.length > 1000)
    throw new Error("Контроль проекта поддерживает до 1000 активных задач");
  return tasks;
};
const audit = (req, message, metadata, changes = []) =>
  createAuditLog({
    project: req.project._id,
    entity: req.project._id,
    entityType: "project",
    actor: req.user.userId,
    action: `project.governance.${req.params.action}`,
    message,
    metadata,
    changes,
  });
const safeTask = (task) => ({
  _id: task._id,
  title: task.title,
  dueDate: task.dueDate,
  estimateHours: task.estimateHours,
  spentHours: task.spentHours,
  stage: task.stage,
});
const valueLabel = (value) => ({ todo: "К выполнению", "in progress": "В работе", completed: "Завершена", pending: "Ожидает решения", approved: "Принято", "changes requested": "Нужна доработка", "not requested": "Не запрашивалась" }[value] || (value == null ? "не указано" : String(value)));
const sourceTask = (task) => ({
  id: `task:${task._id}`,
  title: task.title,
  url: `/task/${task._id}`,
  text: `Текущий статус: ${valueLabel(task.stage)}. Срок: ${task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : "не указан"}. Оценка: ${task.estimateHours == null ? "не указана" : `${task.estimateHours} ч`}. Затрачено: ${task.spentHours || 0} ч. Приёмка: ${valueLabel(task.clientReview?.status || "not requested")}.`,
});

export const getGovernance = asyncHandler(async (req, res) => {
  const tasks = await loadTasks(req);
  const baselines = await Baseline.find({ project: req.project._id })
    .select("reason createdAt actor")
    .sort({ createdAt: -1 })
    .limit(100);
  const requested = req.query.baseline;
  if (requested && !id.safeParse(requested).success)
    return fail(res, 400, "Некорректная версия плана");
  const baseline = requested || baselines[0]?._id;
  const selected = baseline
    ? await Baseline.findOne({ _id: baseline, project: req.project._id })
    : null;
  if (requested && !selected) return fail(res, 404, "Версия плана недоступна");
  let path;
  try {
    path = criticalPath(tasks, req.project.plan || []);
  } catch {
    path = {
      rows: [],
      duration: null,
      error:
        "План содержит удалённые задачи или некорректные зависимости. Исправьте его перед расчётом.",
    };
  }
  const requirements = await Requirement.find({ project: req.project._id })
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean();
  const agreements = await Agreement.find({ project: req.project._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  const changes = await ChangeRequest.find({
    project: req.project._id,
    status: "assessed",
  }).lean();
  const decisionUsers = clients(req).length
    ? clients(req)
    : normalizeIds([req.project.owner, req.project.manager]);
  const approvals = [
    ...tasks
      .filter((task) => task.clientReview?.status === "pending")
      .map((task) => ({
        id: String(task._id),
        kind: "task",
        title: task.title,
        url: `/task/${task._id}`,
        dueAt: task.clientReview.requestedAt
          ? new Date(
              new Date(task.clientReview.requestedAt).getTime() +
                (req.project.slaDays || 7) * 86400000,
            )
          : null,
      })),
    ...changes.map((change) => ({
      id: String(change._id),
      kind: "change",
      title: change.title,
      url: `/projects/${req.project._id}/workspace?tab=changes`,
      dueAt: new Date(
        new Date(change.updatedAt).getTime() +
          (req.project.slaDays || 7) * 86400000,
      ),
    })),
    ...requirements
      .filter((item) => item.status === "pending")
      .map((item) => ({
        id: String(item._id),
        kind: "requirement",
        title: item.title,
        dueAt: item.dueAt,
        version: item.version,
      })),
    ...agreements
      .filter((item) => item.status === "pending")
      .map((item) => ({
        id: String(item._id),
        kind: item.kind,
        title: item.title,
        dueAt: item.dueAt,
        version: item.version,
      })),
  ].map((item) => ({
    ...item,
    responsible: decisionUsers,
    overdue: Boolean(item.dueAt && new Date(item.dueAt) < new Date()),
  }));
  const reports = await CustomerReport.find({
    project: req.project._id,
    ...(!req.manage ? { status: "published" } : {}),
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  const experiments = req.manage
    ? await Experiment.find({ project: req.project._id })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
    : [];
  const protocol =
    typeof req.query.protocol === "string" ? req.query.protocol : "";
  const history = await AuditLog.find({
    project: req.project._id,
    "changes.field": { $in: ["dueDate", "endDate", "estimateHours", "budget"] },
  })
    .select("message changes createdAt")
    .sort({ createdAt: -1 })
    .limit(50);
  const documents = req.manage
    ? await KnowledgeDocument.find({
        project: req.project._id,
        visibility: "project",
        archived: false,
      })
        .select("title version")
        .limit(100)
    : [];
  const people = await User.find({ _id: { $in: normalizeIds([req.project.owner, req.project.manager, req.project.members, req.project.clients]) } }).select("name").lean();
  res.json({
    people,
    manage: req.manage,
    canDecide: canDecide(req),
    canPropose: req.manage || isClientUser(req.user),
    actor: req.user.userId,
    baselines,
    selectedBaseline: selected?._id,
    comparison: selected
      ? compareBaseline(selected.snapshot, tasks, req.project)
      : null,
    criticalPath: path,
    requirements,
    agreements,
    approvals,
    reports,
    readiness: tasks.map((task) =>
      readiness(task, req.project.plan || [], tasks),
    ),
    tasks: tasks.map(safeTask),
    history,
    documents,
    experiments,
    metrics: summarizeExperiments(
      experiments.filter((run) => !protocol || run.protocol === protocol),
    ),
  });
});

export const governanceAction = asyncHandler(async (req, res) => {
  if (req.project.isArchived) return fail(res, 409, "Проект в архиве");
  const action = req.params.action;
  const decisions = ["requirement-decision", "agreement-decision"];
  if (decisions.includes(action)) {
    if (!canDecide(req))
      return fail(res, 403, "Решение принимает заказчик проекта");
  } else if (action === "requirement-save") {
    if (!req.manage && !isClientUser(req.user))
      return fail(res, 403, "Требуются права руководителя или заказчика");
  } else if (!req.manage)
    return fail(res, 403, "Требуются права руководителя проекта");
  let result;
  let changes = [];
  let message = "Обновлены данные контроля проекта";
  if (action === "baseline") {
    const body = parse(res, z.object({ reason: text.max(2000) }), req.body);
    const tasks = await loadTasks(req);
    result = await Baseline.create({
      project: req.project._id,
      actor: req.user.userId,
      reason: body.reason,
      snapshot: {
        tasks: tasks.map(safeTask),
        plan: req.project.plan,
        budget: req.project.budget,
        endDate: req.project.endDate,
        planningVersion: req.project.planningVersion,
      },
    });
  } else if (action === "requirement-save") {
    const body = parse(
      res,
      z.object({
        id: id.optional(),
        version: z.number().int().min(1).optional(),
        title: text.max(200),
        content: text,
        taskIds: z.array(id).max(100),
      }),
      req.body,
    );
    const ids = [...new Set(body.taskIds)];
    if (
      (await Task.countDocuments({
        _id: { $in: ids },
        project: req.project._id,
        isTrashed: false,
      })) !== ids.length
    )
      return fail(res, 400, "Связанные задачи должны принадлежать проекту");
    const values = {
      title: body.title,
      content: body.content,
      taskIds: ids,
      status: "pending",
      dueAt: dueAt(req),
      actor: req.user.userId,
    };
    if (body.id) {
      const previous = await Requirement.findOne({
        _id: body.id,
        project: req.project._id,
        version: body.version,
      }).lean();
      if (!previous)
        return fail(res, 409, "Требование изменилось, обновите данные");
      const { history, ...revision } = previous;
      result = await Requirement.findOneAndUpdate(
        { _id: body.id, project: req.project._id, version: body.version },
        {
          $set: values,
          $unset: { decisionNote: "", decidedBy: "" },
          $inc: { version: 1, revision: 1 },
          $push: { history: { $each: [revision], $slice: -50 } },
        },
        { new: true },
      );
    } else
      result = await Requirement.create({
        ...values,
        project: req.project._id,
      });
  } else if (
    action === "requirement-decision" ||
    action === "agreement-decision"
  ) {
    const body = parse(
      res,
      z.object({
        ...versioned,
        decision: z.enum(["approved", "rejected"]),
        note: z.string().trim().max(2000).default(""),
      }),
      req.body,
    );
    const Model = action === "requirement-decision" ? Requirement : Agreement;
    const current = await Model.findOne({
      _id: body.id,
      project: req.project._id,
      version: body.version,
      status: "pending",
    }).lean();
    if (!current) return fail(res, 409, "Запрос уже изменён или рассмотрен");
    const values = {
      status: body.decision,
      decisionNote: body.note,
      decidedBy: req.user.userId,
    };
    if (Model === Requirement && body.decision === "approved")
      values.approved = {
        title: current.title,
        content: current.content,
        taskIds: current.taskIds,
        version: current.version,
        revision: current.revision,
        date: new Date(),
      };
    result = await Model.findOneAndUpdate(
      { _id: current._id, version: body.version, status: "pending" },
      { $set: values, $inc: { version: 1 } },
      { new: true },
    );
  } else if (action === "requirement-impact") {
    const body = parse(res, z.object({ id }), req.body);
    const requirement = await Requirement.findOne({
      _id: body.id,
      project: req.project._id,
    });
    if (!requirement) return fail(res, 404, "Требование недоступно");
    const tasks = await loadTasks(req);
    const affected = new Set(requirement.taskIds.map(toId));
    let changed = true;
    while (changed) {
      changed = false;
      for (const entry of req.project.plan || [])
        if (
          !affected.has(toId(entry.task)) &&
          entry.dependencies.some((dep) => affected.has(toId(dep)))
        ) {
          affected.add(toId(entry.task));
          changed = true;
        }
    }
    const impacted = tasks.filter((task) => affected.has(toId(task._id)));
    const sources = [
      {
        id: `requirement:${requirement._id}`,
        title: requirement.title,
        url: `/projects/${req.project._id}/workspace?tab=control&view=requirements`,
        text: `Согласованная редакция:\n${requirement.approved?.content || "Ещё не согласована"}\n\nПредлагаемая редакция:\n${requirement.content}`,
      },
      ...impacted
        .slice(0, 20)
        .map((task) => ({
          ...sourceTask(task),
          text: `${sourceTask(task).text}\nОписание: ${task.description?.slice(0, 1000) || "не заполнено"}\nКритерии: ${req.project.plan.find((entry) => toId(entry.task) === toId(task._id))?.criteria?.slice(0, 1000) || "не заполнены"}`,
        })),
    ];
    const analysis = await analyzeWorkspace({
      project: req.project,
      actor: req.user.userId,
      operation: "impact",
      input:
        "Сравни согласованную и предлагаемую редакции. Отдельно укажи изменения, риски и вопросы. Не называй существующие оценки дополнительной стоимостью изменения.",
      sources,
    });
    return res.json({
      tasks: impacted.map(safeTask),
      analysis,
      version: requirement.version,
      affectedEstimateHours: impacted.reduce(
        (sum, task) => sum + (task.estimateHours || 0),
        0,
      ),
      unknownEstimates: impacted.filter((task) => task.estimateHours == null)
        .length,
    });
  } else if (action === "agreement-create") {
    const body = parse(
      res,
      z.object({
        kind: z.enum(["deadline", "document"]),
        reason: text.max(2000),
        date: day.optional(),
        documentId: id.optional(),
      }),
      req.body,
    );
    let payload, title;
    if (body.kind === "deadline") {
      if (
        !body.date ||
        (req.project.startDate &&
          new Date(body.date) < new Date(req.project.startDate))
      )
        return fail(res, 400, "Проверьте новую дату завершения");
      payload = {
        date: body.date,
        oldDate: req.project.endDate?.toISOString() || null,
      };
      title = `Перенос завершения на ${body.date}`;
    } else {
      const document = await KnowledgeDocument.findOne({
        _id: body.documentId,
        project: req.project._id,
        visibility: "project",
        archived: false,
      });
      if (!document)
        return fail(res, 400, "Выберите документ, доступный заказчику");
      payload = {
        documentId: document._id,
        version: document.version,
        content: document.content,
      };
      title = `${document.title}, редакция ${document.version}`;
    }
    result = await Agreement.create({
      project: req.project._id,
      actor: req.user.userId,
      kind: body.kind,
      title,
      reason: body.reason,
      payload,
      dueAt: dueAt(req),
    });
  } else if (action === "agreement-apply") {
    const body = parse(res, z.object({ id }), req.body);
    const agreement = await Agreement.findOne({
      _id: body.id,
      project: req.project._id,
      kind: "deadline",
      status: { $in: ["approved", "applied"] },
    });
    if (!agreement)
      return fail(res, 409, "Сначала требуется согласование переноса");
    if (
      !(await Project.exists({
        _id: req.project._id,
        appliedDecisions: body.id,
      }))
    ) {
      const update = await Project.updateOne(
        {
          _id: req.project._id,
          isArchived: false,
          endDate: agreement.payload.oldDate
            ? new Date(agreement.payload.oldDate)
            : null,
          appliedDecisions: { $ne: body.id },
        },
        {
          $set: { endDate: new Date(agreement.payload.date) },
          $addToSet: { appliedDecisions: body.id },
        },
      );
      if (
        !update.modifiedCount &&
        !(await Project.exists({
          _id: req.project._id,
          appliedDecisions: body.id,
        }))
      )
        return fail(res, 409, "Срок уже изменён. Создайте новое согласование.");
    }
    result = await Agreement.findByIdAndUpdate(
      agreement._id,
      { $set: { status: "applied" } },
      { new: true },
    );
    changes = [
      {
        field: "endDate",
        from: agreement.payload.oldDate,
        to: new Date(agreement.payload.date).toISOString(),
      },
    ];
    message = `Согласованный перенос срока: ${agreement.reason}`;
  } else if (action === "report-create") {
    const body = parse(
      res,
      z.object({ start: day, end: day, useAI: z.boolean().default(false) }),
      req.body,
    );
    if (
      body.end < body.start ||
      (new Date(body.end) - new Date(body.start)) / 86400000 > 93
    )
      return fail(res, 400, "Период отчёта: от 1 до 94 дней");
    const start = new Date(body.start),
      end = new Date(`${body.end}T23:59:59.999Z`);
    const tasks = await loadTasks(req);
    const events = await AuditLog.find({
      project: req.project._id,
      task: { $in: tasks.map((task) => task._id) },
      createdAt: { $gte: start, $lte: end },
      "changes.field": {
        $in: ["stage", "dueDate", "estimateHours", "clientReview.status"],
      },
    })
      .select("task changes createdAt")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const sources = events.map((event) => ({
      id: `event:${event._id}`,
      title: `${tasks.find((task) => toId(task._id) === toId(event.task))?.title || "Задача"} · ${event.createdAt.toISOString().slice(0, 10)}`,
      url: `/task/${event.task}`,
      text: event.changes.filter((change) =>
          ["stage", "dueDate", "estimateHours", "clientReview.status"].includes(
            change.field,
          ),
        ).map((change) => `${{ stage: "Статус", dueDate: "Срок", estimateHours: "Оценка, ч", "clientReview.status": "Приёмка" }[change.field]}: ${valueLabel(change.from)} → ${valueLabel(change.to)}`).join("; "),
    }));
    const current = tasks.filter(
      (task) =>
        task.clientReview?.status === "pending" ||
        (task.stage !== "completed" &&
          task.dueDate &&
          new Date(task.dueDate) < new Date()),
    );
    sources.push(...current.slice(0, 30).map(sourceTask));
    const pendingRequirements = await Requirement.find({ project: req.project._id, status: "pending" }).select("title version dueAt").limit(15).lean();
    const pendingAgreements = await Agreement.find({ project: req.project._id, status: "pending" }).select("title kind dueAt").limit(15).lean();
    const pending = [...pendingRequirements, ...pendingAgreements];
    sources.push(...pending.map((item) => ({ id: `decision:${item._id}`, title: item.title, url: `/projects/${req.project._id}/workspace?tab=control&view=${item.kind ? "approvals" : "requirements"}`, text: `Текущее ожидание решения. Ответ до ${item.dueAt ? new Date(item.dueAt).toISOString().slice(0, 10) : "не указан"}.` })));
    let reportBody = `Отчёт за ${body.start} — ${body.end}\n\nЗарегистрировано событий задач за период: ${events.length}${events.length === 100 ? " (достигнут предел выборки)" : ""}.\nТекущий срез на ${new Date().toISOString().slice(0, 10)}: задач требуют внимания — ${current.length}. В выборке требований и согласований ожидают решения: ${pending.length} (до 15 каждого вида).\n\n${sources.map((source, index) => `[${index + 1}] ${source.title}: ${source.text}`).join("\n\n")}`;
    let analysis;
    if (body.useAI) {
      analysis = await analyzeWorkspace({
        project: req.project,
        actor: req.user.userId,
        operation: "report",
        input: `Подготовь отчёт заказчику за ${body.start} — ${body.end}. Отдели события периода от текущего среза. Завершение работ подтверждай только событиями stage=completed. Укажи вопросы, требующие решения.`,
        sources: [...sources.slice(0, Math.min(events.length, 20)), ...sources.slice(events.length).slice(0, 20)],
      });
      if (analysis.mode === "ai")
        reportBody = `${analysis.summary}\n\n${analysis.findings.map((finding) => `${finding.text} ${finding.sourceIds.map((key) => `[${sources.findIndex((source) => source.id === key) + 1}]`).join(" ")}`).join("\n\n")}\n\n${analysis.questions.join("\n")}`;
    }
    result = await CustomerReport.create({
      project: req.project._id,
      actor: req.user.userId,
      start,
      end,
      body: reportBody,
      sources,
      mode: analysis?.mode || "local",
      runId: analysis?.runId,
    });
  } else if (action === "report-save" || action === "report-publish") {
    const body = parse(
      res,
      z.object({ ...versioned, body: z.string().trim().min(1).max(100000) }),
      req.body,
    );
    result = await CustomerReport.findOneAndUpdate(
      {
        _id: body.id,
        project: req.project._id,
        version: body.version,
        status: "draft",
      },
      {
        $set: {
          body: body.body,
          ...(action === "report-publish"
            ? {
                status: "published",
                publishedAt: new Date(),
                publishedBy: req.user.userId,
              }
            : {}),
        },
        $inc: { version: 1 },
      },
      { new: true },
    );
  } else if (action === "experiment-start") {
    const body = parse(
      res,
      z.object({
        protocol: text.max(200),
        method: z.enum(["manual", "algorithm", "ai"]),
        taskIds: z.array(id).min(1).max(30),
      }),
      req.body,
    );
    const tasks = (await loadTasks(req)).filter((task) =>
      body.taskIds.includes(toId(task._id)),
    );
    if (tasks.length !== new Set(body.taskIds).size)
      return fail(res, 400, "Выберите доступные задачи проекта");
    try {
      result = await Experiment.create({
        ...body,
        project: req.project._id,
        actor: req.user.userId,
        input: tasks.map((task) => ({
          ...safeTask(task),
          description: task.description || "",
          team: task.team,
          plan:
            req.project.plan
              .find((entry) => toId(entry.task) === toId(task._id))
              ?.toObject() || null,
        })),
      });
    } catch (error) {
      if (error.code === 11000)
        return fail(res, 409, "Сначала завершите текущий замер");
      throw error;
    }
  } else if (action === "experiment-finish" || action === "experiment-cancel") {
    const body = parse(
      res,
      z.object({
        id,
        accepted: z.number().int().min(0).max(1000),
        edited: z.number().int().min(0).max(1000),
        rejected: z.number().int().min(0).max(1000),
        note: z.string().trim().max(4000).default(""),
      }),
      action === "experiment-cancel" ? { ...req.body, accepted: 0, edited: 0, rejected: 0 } : req.body,
    );
    const run = await Experiment.findOne({
      _id: body.id,
      project: req.project._id,
      actor: req.user.userId,
      status: "running",
    });
    if (!run) return fail(res, 409, "Активный замер недоступен");
    const finishedAt = new Date();
    const usage = await AiRun.find({
      project: req.project._id,
      actor: req.user.userId,
      createdAt: { $gte: run.createdAt, $lte: finishedAt },
    })
      .select("model operation inputTokens outputTokens estimatedCost status")
      .lean();
    result = await Experiment.findOneAndUpdate(
      { _id: run._id, status: "running" },
      {
        $set: {
          status: action === "experiment-cancel" ? "cancelled" : "finished",
          finishedAt,
          accepted: body.accepted,
          edited: body.edited,
          rejected: body.rejected,
          note: body.note,
          aiUsage: usage,
        },
      },
      { new: true },
    );
  } else return fail(res, 404, "Неизвестное действие");
  if (!result) return fail(res, 409, "Данные уже изменены. Обновите страницу.");
  if (["requirement-save", "agreement-create"].includes(action)) {
    const team = normalizeIds([req.project.owner, req.project.manager, req.project.clients]).filter((id) => id !== req.user.userId);
    if (team.length) {
      const sourceKey = `decision:${result._id}:${result.version}`;
      await Notice.updateOne({ sourceKey }, { $setOnInsert: { sourceKey, team, project: req.project._id, projectSection: "approvals", text: "В проекте появился новый запрос на согласование.", notiType: "message" } }, { upsert: true });
      publishToUsers(team, { type: "notification:new" });
    }
  }
  if (action === "report-publish" && clients(req).length) {
    await Notice.updateOne({ sourceKey: `report:${result._id}` }, { $setOnInsert: {
      sourceKey: `report:${result._id}`, project: req.project._id, projectSection: "reports",
      team: clients(req), text: "Опубликован новый отчёт по проекту.", notiType: "message",
    } }, { upsert: true });
    publishToUsers(clients(req), { type: "notification:new" });
  }
  await audit(req, message, { recordId: result._id }, changes);
  publishToUsers(
    normalizeIds([
      req.project.owner,
      req.project.manager,
      req.project.members,
      req.project.clients,
    ]),
    { type: "task:changed", projectId: toId(req.project._id) },
  );
  res.json({ message: "Изменения сохранены", result });
});
