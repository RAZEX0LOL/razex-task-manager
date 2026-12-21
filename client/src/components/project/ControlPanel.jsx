import { useState } from "react";
import { AIText } from "../AIResponse";
import { Link, useSearchParams } from "react-router-dom";
import {
  FiPlus,
  FiCheck,
  FiX,
  FiSend,
  FiPlay,
  FiSave,
  FiCpu,
  FiDownload,
  FiAlertCircle,
} from "react-icons/fi";
import { useGetGovernanceQuery } from "../../redux/slices/api/workspaceApiSlice";
import { useAction, today } from "../../hooks/useWorkspaceAction";
import {
  Area,
  Field,
  Input,
  Select,
  Empty,
  ErrorMessage,
} from "./WorkspaceControls";

const labels = {
  pending: "Ожидает решения",
  approved: "Согласовано",
  rejected: "Отклонено",
  applied: "Применено",
  draft: "Черновик",
  published: "Опубликовано",
};
const kinds = {
  task: "Приёмка задачи",
  change: "Изменение объёма",
  requirement: "Требование",
  deadline: "Перенос срока",
  document: "Документ",
};
const methods = { manual: "Вручную", algorithm: "Алгоритм", ai: "AI" };
const date = (value) =>
  value ? new Date(value).toLocaleDateString("ru-RU") : "—";
const hours = (value) =>
  value == null ? "—" : `${Math.round(value * 100) / 100} ч`;
const Action = ({ children, icon: Icon = FiSave, ...props }) => (
  <button className="ui-button ui-button-secondary" {...props}>
    <Icon />
    {children}
  </button>
);
const Badge = ({ status }) => (
  <span className="ui-badge bg-surface-muted">{labels[status] || status}</span>
);
const Table = ({ heads, children }) => (
  <div className="ui-table-shell">
    <table className="w-full min-w-[680px] text-left text-sm">
      <thead>
        <tr className="border-b border-line">
          {heads.map((head) => (
            <th className="p-3 font-medium" key={head}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);
const Cell = ({ children }) => <td className="p-3 align-top">{children}</td>;
const TaskLink = ({ id, children }) => (
  <Link className="text-brand hover:underline" to={`/task/${id}`}>
    {children}
  </Link>
);

function Baselines({ data, run, busy, baseline, setBaseline }) {
  const [reason, setReason] = useState("");
  const comparison = data.comparison;
  return (
    <div className="space-y-6">
      <h2 className="ui-section-title">План-факт</h2>
      {data.manage && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await run("baseline", { reason })) setReason("");
          }}
        >
          <div className="flex-1 min-w-[200px]">
            <Field label="Причина фиксации плана">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                maxLength={2000}
              />
            </Field>
          </div>
          <Action disabled={busy} icon={FiPlus}>
            Зафиксировать план
          </Action>
        </form>
      )}
      {data.baselines.length > 0 ? (
        <>
          <Field label="Исходная версия">
            <Select
              value={baseline || data.selectedBaseline || ""}
              onChange={(e) => setBaseline(e.target.value)}
            >
              {data.baselines.map((item) => (
                <option key={item._id} value={item._id}>
                  {date(item.createdAt)} · {item.reason}
                </option>
              ))}
            </Select>
          </Field>
          {comparison && (
            <>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-content-muted">
                    Бюджет: исходный → текущий
                  </dt>
                  <dd>
                    {comparison.budget.before} → {comparison.budget.current}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-content-muted">
                    Завершение проекта
                  </dt>
                  <dd>
                    {date(comparison.endDate.before)} →{" "}
                    {date(comparison.endDate.current)}
                  </dd>
                </div>
              </dl>
              <Table
                heads={[
                  "Задача",
                  "Объём",
                  "Исходный срок",
                  "Текущий срок",
                  "Фактическое завершение",
                  "Сдвиг",
                  "План / текущая оценка / факт",
                ]}
              >
                {comparison.rows.map((row) => (
                  <tr className="border-b border-line" key={row.id}>
                    <Cell>
                      {row.status === "removed" ? (
                        row.title
                      ) : (
                        <TaskLink id={row.id}>{row.title}</TaskLink>
                      )}
                    </Cell>
                    <Cell>
                      {
                        {
                          added: "Добавлена",
                          removed: "Удалена",
                          existing: "В плане",
                        }[row.status]
                      }
                    </Cell>
                    <Cell>{date(row.beforeDate)}</Cell>
                    <Cell>{date(row.currentDate)}</Cell>
                    <Cell>{date(row.completedAt)}</Cell>
                    <Cell>
                      {row.dateDelta == null
                        ? "—"
                        : `${row.dateDelta > 0 ? "+" : ""}${row.dateDelta} дн.`}
                    </Cell>
                    <Cell>
                      {hours(row.beforeHours)} / {hours(row.currentHours)} /{" "}
                      {hours(row.spentHours)}
                    </Cell>
                  </tr>
                ))}
              </Table>
            </>
          )}
        </>
      ) : (
        <Empty>Зафиксированных версий плана пока нет.</Empty>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium">
          История сроков и оценок
        </summary>
        <div className="divide-y divide-line">
          {data.history.map((item) => (
            <div className="py-3 text-sm" key={item._id}>
              <p>
                {date(item.createdAt)} · {item.message}
              </p>
              {item.changes.map((change, index) => (
                <p className="text-content-muted break-words" key={index}>
                  {change.field}: {String(change.from ?? "—")} →{" "}
                  {String(change.to ?? "—")}
                </p>
              ))}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function Decision({ item, kind, data, run, busy }) {
  const [note, setNote] = useState("");
  if (!data.canDecide || item.status !== "pending") return null;
  return (
    <div className="space-y-2 mt-3">
      <Field label="Комментарий к решению">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
        />
      </Field>
      <div className="flex gap-2 flex-wrap">
        {["approved", "rejected"].map((decision) => (
          <Action
            type="button"
            key={decision}
            disabled={busy}
            icon={decision === "approved" ? FiCheck : FiX}
            onClick={() =>
              run(`${kind}-decision`, {
                id: item._id,
                version: item.version,
                decision,
                note,
              })
            }
          >
            {decision === "approved" ? "Согласовать" : "Отклонить"}
          </Action>
        ))}
      </div>
    </div>
  );
}

function Approvals({ data, run, busy }) {
  const [kind, setKind] = useState("deadline");
  const [targetDate, setTargetDate] = useState(today());
  const [documentId, setDocumentId] = useState("");
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-6">
      <h2 className="ui-section-title">Центр согласований</h2>
      {data.approvals.length ? (
        <div className="divide-y divide-line">
          {data.approvals.map((item) => (
            <div
              className="py-3 flex flex-wrap gap-3 items-center justify-between"
              key={`${item.kind}:${item.id}`}
            >
              <div>
                <p className="font-medium">{item.title}</p>
                <p className="text-sm text-content-muted">
                  {kinds[item.kind]} · Ответ до {date(item.dueAt)}
                  {item.overdue && (
                    <span className="text-red-600"> · Просрочено</span>
                  )}
                </p>
                <p className="text-xs text-content-muted">Ответственные: {item.responsible.map((id) => data.people.find((person) => person._id === id)?.name || "Участник проекта").join(", ")}</p>
              </div>
              {item.url ? (
                <Link className="ui-button ui-button-secondary" to={item.url}>
                  Открыть
                </Link>
              ) : (
                <span className="text-sm">
                  {item.kind === "requirement"
                    ? "В разделе «Требования»"
                    : "Решение ниже"}
                </span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty>Ожидающих согласований нет.</Empty>
      )}
      {data.manage && (
        <form
          className="border-t border-line pt-5 space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              await run("agreement-create", {
                kind,
                reason,
                ...(kind === "deadline"
                  ? { date: targetDate }
                  : { documentId }),
              })
            )
              setReason("");
          }}
        >
          <h3 className="ui-section-title">Новое согласование</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Предмет">
              <Select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="deadline">Срок завершения проекта</option>
                <option value="document">Редакция документа</option>
              </Select>
            </Field>
            {kind === "deadline" ? (
              <Field label="Предлагаемый срок">
                <Input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  required
                />
              </Field>
            ) : (
              <Field label="Документ заказчика">
                <Select
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                  required
                >
                  <option value="">Выберите документ</option>
                  {data.documents.map((doc) => (
                    <option key={doc._id} value={doc._id}>
                      {doc.title} · v{doc.version}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <Field label="Обоснование">
            <Area
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              maxLength={2000}
            />
          </Field>
          <Action disabled={busy} icon={FiSend}>
            Отправить на согласование
          </Action>
        </form>
      )}
      <div className="divide-y divide-line">
        {data.agreements.map((item) => (
          <section className="py-5 space-y-3" key={item._id}>
            <div className="flex flex-wrap gap-3 justify-between">
              <h3 className="font-medium">{item.title}</h3>
              <Badge status={item.status} />
            </div>
            <p className="text-sm whitespace-pre-wrap">{item.reason}</p>
            {item.kind === "document" && (
              <details>
                <summary className="cursor-pointer text-sm">
                  Согласуемая редакция
                </summary>
                <p className="whitespace-pre-wrap text-sm mt-3">
                  {item.payload.content}
                </p>
              </details>
            )}
            {item.kind === "deadline" && (
              <p className="text-sm">
                {date(item.payload.oldDate)} → {date(item.payload.date)}
              </p>
            )}
            {item.decisionNote && (
              <p className="text-sm">Решение: {item.decisionNote}</p>
            )}
            <Decision {...{ item, data, run, busy }} kind="agreement" />
            {data.manage &&
              item.kind === "deadline" &&
              item.status === "approved" && (
                <Action
                  disabled={busy}
                  icon={FiCheck}
                  onClick={() => run("agreement-apply", { id: item._id })}
                >
                  Применить согласованный срок
                </Action>
              )}
          </section>
        ))}
      </div>
    </div>
  );
}

function Timeline({ data, workspace }) {
  const path = data.criticalPath;
  return (
    <div className="space-y-5">
      <h2 className="ui-section-title">Критический путь</h2>
      <ErrorMessage error={path.error} />
      <p className="text-sm text-content-muted">{path.basis}</p>
      {path.duration != null && (
        <p>
          Длина цепочки: <strong>{hours(path.duration)}</strong>
        </p>
      )}
      <div className="overflow-x-auto">
        <div className="min-w-[600px] space-y-2">
          {path.rows.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-[220px_1fr_100px] gap-3 items-center text-sm"
            >
              <TaskLink id={row.id}>{row.title}</TaskLink>
              <div className="h-8 relative bg-surface-muted rounded">
                <div
                  title={`${row.title}: ${hours(row.hours)}, резерв ${hours(row.slack)}`}
                  className={`absolute top-1 h-6 rounded ${row.critical ? "bg-rose-600" : "bg-teal-600"}`}
                  style={{
                    left: `${(100 * row.earliest) / (path.duration || 1)}%`,
                    width: `${(100 * row.hours) / (path.duration || 1)}%`,
                  }}
                />
              </div>
              <span>
                {row.critical ? "Критическая" : `Резерв ${hours(row.slack)}`}
              </span>
            </div>
          ))}
        </div>
      </div>
      <h3 className="ui-section-title pt-4">
        Календарный прогноз с учётом доступности
      </h3>
      <Table heads={["Задача", "Начало", "Окончание", "Состояние"]}>
        {workspace.schedule.rows.map((row) => (
          <tr className="border-b border-line" key={row.id}>
            <Cell>
              <TaskLink id={row.id}>{row.title}</TaskLink>
            </Cell>
            <Cell>{date(row.start)}</Cell>
            <Cell>{date(row.end)}</Cell>
            <Cell>
              {row.warning ||
                (row.late
                  ? "Позже срока задачи"
                  : row.blocked
                    ? "Есть незавершённые зависимости"
                    : "Без выявленных ограничений")}
            </Cell>
          </tr>
        ))}
      </Table>
    </div>
  );
}

function Requirements({ data, run, busy }) {
  const [draft, setDraft] = useState(null);
  const [impact, setImpact] = useState(null);
  return (
    <div className="space-y-5">
      <div className="flex justify-between gap-3 flex-wrap">
        <h2 className="ui-section-title">Требования и изменения</h2>
        {data.canPropose && (
          <Action
            icon={FiPlus}
            onClick={() => setDraft({ title: "", content: "", taskIds: [] })}
          >
            Новое требование
          </Action>
        )}
      </div>
      {draft && (
        <form
          className="space-y-3 border-y border-line py-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("requirement-save", draft)) setDraft(null);
          }}
        >
          <Field label="Название требования">
            <Input
              required
              maxLength={200}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </Field>
          <Field label="Предлагаемая редакция">
            <Area
              required
              maxLength={10000}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
          </Field>
          <fieldset>
            <legend className="text-sm mb-2">Связанные задачи</legend>
            <div className="max-h-48 overflow-auto space-y-2">
              {data.tasks.map((task) => (
                <label className="flex gap-2 text-sm" key={task._id}>
                  <input
                    type="checkbox"
                    checked={draft.taskIds.includes(task._id)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        taskIds: e.target.checked
                          ? [...draft.taskIds, task._id]
                          : draft.taskIds.filter((id) => id !== task._id),
                      })
                    }
                  />
                  {task.title}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-2">
            <Action disabled={busy} icon={FiSend}>
              На согласование
            </Action>
            <Action type="button" icon={FiX} onClick={() => setDraft(null)}>
              Отмена
            </Action>
          </div>
        </form>
      )}
      {!data.requirements.length && <Empty>Требований пока нет.</Empty>}
      {data.requirements.map((item) => (
        <section key={item._id} className="border-t border-line py-5 space-y-3">
          <div className="flex justify-between flex-wrap gap-3">
            <h3 className="font-medium">
              {item.title} · v{item.revision || item.version}
            </h3>
            <Badge status={item.status} />
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <h4 className="text-xs text-content-muted mb-2">
                Согласованная редакция
              </h4>
              <p className="text-sm whitespace-pre-wrap">
                {item.approved?.content || "Ещё не согласована"}
              </p>
            </div>
            <div>
              <h4 className="text-xs text-content-muted mb-2">
                Текущая редакция
              </h4>
              <p className="text-sm whitespace-pre-wrap">{item.content}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            {item.taskIds.map((id) => (
              <TaskLink key={id} id={id}>
                {data.tasks.find((task) => task._id === id)?.title ||
                  "Недоступная задача"}
              </TaskLink>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {data.canPropose && (
              <Action
                onClick={() =>
                  setDraft({
                    id: item._id,
                    version: item.version,
                    title: item.title,
                    content: item.content,
                    taskIds: item.taskIds,
                  })
                }
              >
                Изменить редакцию
              </Action>
            )}
            {data.manage && (
              <Action
                disabled={busy}
                icon={FiCpu}
                onClick={async () => {
                  const output = await run("requirement-impact", {
                    id: item._id,
                  });
                  if (output) setImpact({ id: item._id, ...output });
                }}
              >
                Оценить влияние
              </Action>
            )}
          </div>
          {impact?.id === item._id && (
            <div className="border-l-2 border-line pl-4 space-y-2">
              <p className="text-sm">
                Затронуто задач: {impact.tasks.length}. Их текущие оценки:{" "}
                {hours(impact.affectedEstimateHours)}. Без оценки:{" "}
                {impact.unknownEstimates}. Это не дополнительная стоимость
                изменения.
              </p>
              <Badge
                status={
                  impact.analysis.mode === "ai"
                    ? "AI-предложение"
                    : "Локальная проверка"
                }
              />
              <AIText>
                {impact.analysis.summary}
              </AIText>
              {impact.analysis.findings.map((finding, index) => (
                <AIText key={index}>
                  {finding.text}
                </AIText>
              ))}
              {impact.tasks.map((task) => (
                <div key={task._id}>
                  <TaskLink id={task._id}>{task.title}</TaskLink>
                </div>
              ))}
            </div>
          )}
          <Decision {...{ item, data, run, busy }} kind="requirement" />
          <details>
            <summary className="text-sm cursor-pointer">
              История редакций ({item.history.length})
            </summary>
            {item.history.map((revision, index) => (
              <div key={index} className="border-t border-line py-3 text-sm">
                <p>
                  v{revision.revision || revision.version} · {labels[revision.status]}
                </p>
                <p className="whitespace-pre-wrap">{revision.content}</p>
              </div>
            ))}
          </details>
        </section>
      ))}
    </div>
  );
}

function ReportEditor({ report, data, run, busy }) {
  const [body, setBody] = useState(report.body);
  return (
    <section className="border-t border-line py-5 space-y-3">
      <div className="flex justify-between gap-3 flex-wrap">
        <h3 className="font-medium">
          {date(report.start)} — {date(report.end)}
        </h3>
        <Badge status={report.status} />
      </div>
      <p className="text-xs text-content-muted">
        {report.mode === "ai"
          ? "AI-черновик, проверяется руководителем"
          : "По зарегистрированным данным"}
      </p>
      {report.status === "draft" && data.manage ? (
        <>
          <Field label="Текст отчёта">
            <Area
              className="ui-input min-h-72"
              maxLength={100000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </Field>
          <div className="flex gap-2 flex-wrap">
            <Action
              disabled={busy}
              onClick={() =>
                run("report-save", {
                  id: report._id,
                  version: report.version,
                  body,
                })
              }
            >
              Сохранить черновик
            </Action>
            <Action
              disabled={busy}
              icon={FiSend}
              onClick={() =>
                run("report-publish", {
                  id: report._id,
                  version: report.version,
                  body,
                })
              }
            >
              Подтвердить и опубликовать
            </Action>
          </div>
        </>
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-7">{report.body}</p>
      )}
      <details>
        <summary className="cursor-pointer text-sm">
          Источники ({report.sources.length})
        </summary>
        <ol className="list-decimal pl-6 space-y-1 text-sm mt-3">
          {report.sources.map((source) => (
            <li key={source.id}>
              <Link to={source.url} className="text-brand hover:underline">
                {source.title}
              </Link>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

function Reports({ data, run, busy }) {
  const [start, setStart] = useState(
    new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10),
  );
  const [end, setEnd] = useState(today());
  const [useAI, setUseAI] = useState(false);
  return (
    <div className="space-y-5">
      <h2 className="ui-section-title">Отчёты для заказчика</h2>
      {data.manage && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run("report-create", { start, end, useAI });
          }}
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Начало периода">
              <Input
                required
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </Field>
            <Field label="Окончание периода">
              <Input
                required
                type="date"
                value={end}
                min={start}
                onChange={(e) => setEnd(e.target.value)}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={useAI}
              onChange={(e) => setUseAI(e.target.checked)}
            />
            Подготовить текст с AI
          </label>
          <Action disabled={busy} icon={FiPlus}>
            Создать черновик отчёта
          </Action>
        </form>
      )}
      {!data.reports.length && <Empty>Отчётов пока нет.</Empty>}
      {data.reports.map((report) => (
        <ReportEditor
          key={`${report._id}:${report.version}`}
          {...{ report, data, run, busy }}
        />
      ))}
    </div>
  );
}

function Readiness({ data }) {
  return (
    <div className="space-y-5">
      <h2 className="ui-section-title">Готовность к сдаче</h2>
      <p className="text-sm text-content-muted">
        Проверяется наличие материалов и обязательных данных. Качество
        результата и выполнение критериев подтверждает заказчик.
      </p>
      {!data.readiness.length && <Empty>Задач пока нет.</Empty>}
      {data.readiness.map((item) => (
        <section key={item.id} className="border-t border-line py-4 space-y-3">
          <div className="flex flex-wrap justify-between gap-3">
            <TaskLink id={item.id}>{item.title}</TaskLink>
            <Badge
              status={item.ready ? "Данные заполнены" : "Есть замечания"}
            />
          </div>
          <ul className="grid sm:grid-cols-2 gap-2">
            {item.checks.map((check) => (
              <li className="flex gap-2 text-sm" key={check.key}>
                {check.passed ? (
                  <FiCheck className="shrink-0 text-teal-600 mt-0.5" />
                ) : (
                  <FiAlertCircle className="shrink-0 text-rose-600 mt-0.5" />
                )}
                {check.label}
              </li>
            ))}
          </ul>
          {item.criteria && (
            <p className="text-sm whitespace-pre-wrap">
              Критерии: {item.criteria}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}

function FinishExperiment({ item, run, busy }) {
  const [values, setValues] = useState({
    accepted: 0,
    edited: 0,
    rejected: 0,
    note: "",
  });
  return (
    <form
      className="space-y-3 border-t border-line pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        run("experiment-finish", { id: item._id, ...values });
      }}
    >
      <h3 className="font-medium">
        Активный замер: {item.protocol} · {methods[item.method]}
      </h3>
      <p className="text-sm text-content-muted">
        Начат {new Date(item.createdAt).toLocaleString("ru-RU")}
      </p>
      <div className="grid sm:grid-cols-3 gap-3">
        {[
          ["accepted", "Принято без правок"],
          ["edited", "Принято с правками"],
          ["rejected", "Отклонено"],
        ].map(([key, label]) => (
          <Field label={label} key={key}>
            <Input
              type="number"
              min={0}
              max={1000}
              required
              value={values[key]}
              onChange={(e) =>
                setValues({ ...values, [key]: Number(e.target.value) })
              }
            />
          </Field>
        ))}
      </div>
      <Field label="Условия и замечания">
        <Area
          value={values.note}
          maxLength={4000}
          onChange={(e) => setValues({ ...values, note: e.target.value })}
        />
      </Field>
      <Action disabled={busy} icon={FiCheck}>
        Завершить замер
      </Action>
      <Action type="button" disabled={busy} icon={FiX} onClick={() => run("experiment-cancel", { id: item._id, note: values.note })}>
        Отменить замер
      </Action>
    </form>
  );
}

function Experiments({ data, run, busy, protocol, setProtocol }) {
  const [name, setName] = useState("");
  const [method, setMethod] = useState("manual");
  const [taskIds, setTaskIds] = useState([]);
  const active = data.experiments.find(
    (item) => item.status === "running" && item.actor === data.actor,
  );
  const download = () => {
    const blob = new Blob([JSON.stringify(data.experiments, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "project-experiments.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="space-y-5">
      <div className="flex gap-3 justify-between flex-wrap">
        <h2 className="ui-section-title">Сравнение способов работы</h2>
        <Action icon={FiDownload} onClick={download}>
          Экспорт исходных данных
        </Action>
      </div>
      <p className="text-sm text-content-muted">
        Время от старта до завершения включает паузы. Оценки результата вводятся
        участником. Сравнивайте один протокол и одинаковую сложность входных
        данных; эти замеры не доказывают причинное преимущество метода.
      </p>
      <Field label="Протокол сравнения">
        <Select value={protocol} onChange={(e) => setProtocol(e.target.value)}>
          <option value="">Все протоколы (описательная сводка)</option>
          {[...new Set(data.experiments.map((item) => item.protocol))].map(
            (name) => (
              <option key={name}>{name}</option>
            ),
          )}
        </Select>
      </Field>
      <Table
        heads={[
          "Способ",
          "Замеров",
          "Медиана, сек.",
          "Без правок",
          "С правками",
          "Отклонено",
        ]}
      >
        {data.metrics.map((metric) => (
          <tr key={metric.method} className="border-b border-line">
            <Cell>{methods[metric.method]}</Cell>
            <Cell>{metric.count}</Cell>
            <Cell>
              {metric.medianSeconds == null
                ? "—"
                : Math.round(metric.medianSeconds)}
            </Cell>
            <Cell>{metric.accepted}</Cell>
            <Cell>{metric.edited}</Cell>
            <Cell>{metric.rejected}</Cell>
          </tr>
        ))}
      </Table>
      {active ? (
        <FinishExperiment key={active._id} item={active} {...{ run, busy }} />
      ) : (
        <form
          className="space-y-3 border-t border-line pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            run("experiment-start", { protocol: name, method, taskIds });
          }}
        >
          <h3 className="ui-section-title">Начать замер</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Название протокола">
              <Input
                required
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Способ работы">
              <Select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {Object.entries(methods).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <fieldset>
            <legend className="text-sm mb-2">Исходные задачи</legend>
            <div className="max-h-48 overflow-auto space-y-2">
              {data.tasks.map((task) => (
                <label className="flex gap-2 text-sm" key={task._id}>
                  <input
                    type="checkbox"
                    checked={taskIds.includes(task._id)}
                    onChange={(e) =>
                      setTaskIds(
                        e.target.checked
                          ? [...taskIds, task._id]
                          : taskIds.filter((id) => id !== task._id),
                      )
                    }
                  />
                  {task.title}
                </label>
              ))}
            </div>
          </fieldset>
          <Action disabled={busy || !taskIds.length} icon={FiPlay}>
            Начать замер
          </Action>
        </form>
      )}
      <details>
        <summary className="cursor-pointer text-sm">
          Журнал замеров ({data.experiments.length})
        </summary>
        {data.experiments.map((item) => (
          <div className="border-t border-line py-3 text-sm" key={item._id}>
            <p>
              {item.protocol} · {methods[item.method]} ·{" "}
              {item.status === "running" ? "В работе" : item.status === "cancelled" ? "Отменён" : "Завершён"}
            </p>
            <p>{item.note}</p>
            <p className="text-content-muted">
              AI-вызовов в интервале: {item.aiUsage?.length || 0}
            </p>
          </div>
        ))}
      </details>
    </div>
  );
}

const views = [
  ["baseline", "План-факт", Baselines],
  ["approvals", "Согласования", Approvals],
  ["timeline", "Критический путь", Timeline],
  ["requirements", "Требования", Requirements],
  ["reports", "Отчёты", Reports],
  ["readiness", "Готовность", Readiness],
  ["experiments", "Измерения", Experiments],
];

export default function ControlPanel({ data: workspace }) {
  const [params, setParams] = useSearchParams();
  const [baseline, setBaseline] = useState("");
  const [protocol, setProtocol] = useState("");
  const { data, isLoading, error, refetch } = useGetGovernanceQuery({
    id: workspace.project._id,
    baseline,
    protocol,
  });
  const {
    run: action,
    busy,
    error: actionError,
  } = useAction(workspace.project._id);
  const run = (name, body) => action(`governance/${name}`, body);
  if (isLoading) return <Empty>Загрузка данных проекта…</Empty>;
  if (error || !data)
    return (
      <div>
        <ErrorMessage
          error={
            error?.data?.message || "Не удалось загрузить контроль проекта"
          }
        />
        <Action onClick={refetch}>Повторить</Action>
      </div>
    );
  const available = views.filter(
    ([key]) => key !== "experiments" || data.manage,
  );
  const selected =
    available.find(([key]) => key === params.get("view")) || available[0];
  const Panel = selected[2];
  return (
    <div className="space-y-5">
      <nav aria-label="Разделы контроля">
        <div className="sm:hidden">
          <Field label="Раздел контроля">
            <Select value={selected[0]} onChange={(event) => setParams({ tab: "control", view: event.target.value })}>
              {available.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
            </Select>
          </Field>
        </div>
        <div className="hidden sm:flex flex-wrap gap-1">
        {available.map(([key, title]) => (
          <button
            key={key}
            type="button"
            aria-pressed={selected[0] === key}
            className={`ui-button ${selected[0] === key ? "bg-brand-soft text-brand" : "ui-button-ghost"}`}
            onClick={() => setParams({ tab: "control", view: key })}
          >
            {title}
          </button>
        ))}
        </div>
      </nav>
      <ErrorMessage error={actionError} />
      <Panel
        key={selected[0]}
        {...{
          data,
          run,
          busy,
          baseline,
          setBaseline,
          protocol,
          setProtocol,
          workspace,
        }}
      />
    </div>
  );
}
