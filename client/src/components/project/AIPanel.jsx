import { useState } from "react";
import { AIText } from "../AIResponse";
import { Link } from "react-router-dom";
import {
  FiCpu,
  FiPlus,
  FiThumbsUp,
  FiThumbsDown,
  FiSave,
} from "react-icons/fi";
import { useGetConversationsQuery } from "../../redux/slices/api/conversationApiSlice";
import { useGetWorkspaceAIQuery, useGetWorkspaceDraftsQuery } from "../../redux/slices/api/workspaceApiSlice";
import {
  Area,
  Empty,
  ErrorMessage,
  Field,
  Input,
  Save,
  Select,
} from "./WorkspaceControls";
import { useAction } from "../../hooks/useWorkspaceAction";

const operationNames = {
  plan: "План из требований",
  quality: "Проверка постановки",
  answer: "Вопрос по проекту",
  minutes: "Протокол беседы",
  acceptance: "Проверка перед приёмкой",
};

const DraftPlan = ({ data, items: initial, draft }) => {
  const [items, setItems] = useState(
    initial.map((item) => ({ ...item, selected: item.selected ?? true })),
  );
  const [assignee, setAssignee] = useState(draft?.assignee || "");
  const [templateName, setTemplateName] = useState("");
  const [requestId] = useState(() => draft?.requestId || crypto.randomUUID());
  const [draftVersion, setDraftVersion] = useState(draft?.version || 0);
  const [created, setCreated] = useState(false);
  const { run, busy, error } = useAction(data.project._id);
  const saveDraft = async () => {
    const result = await run("drafts", {
      requestId, version: draftVersion, assignee,
      items: items.map((item) => ({ ...item, estimateHours: Number(item.estimateHours) })),
    }, "PUT");
    if (result) setDraftVersion(result.draft.version);
    return result;
  };
  const update = (index, key, value) =>
    setItems(
      items.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    );
  const selected = items.filter((item) => item.selected);
  const missingDependencies = selected.some((item) =>
    item.dependencies.some((dependency) => !items[dependency]?.selected),
  );
  const normalized = () => {
    const indexes = new Map();
    items.forEach((item, index) => {
      if (item.selected) indexes.set(index, indexes.size);
    });
    return items
      .filter((item) => item.selected)
      .map((item) => ({
        title: item.title,
        description: item.description,
        estimateHours: Number(item.estimateHours),
        criteria: item.criteria,
        dependencies: item.dependencies
          .filter((dep) => indexes.has(dep))
          .map((dep) => indexes.get(dep)),
      }));
  };
  return (
    <section className='mt-6 border-t border-line pt-5'>
      <h3 className='ui-section-title mb-4'>Черновик задач</h3>
      <button type='button' className='ui-button ui-button-secondary mb-4'
        disabled={busy || created} onClick={saveDraft}>
        <FiSave /> Сохранить черновик
      </button>
      {missingDependencies && (
        <p role='alert' className='mb-4 text-sm text-red-600'>
          Выберите задачи-предшественники или удалите зависимости перед созданием.
        </p>
      )}
      {items.map((item, index) => (
        <div className='border-b border-line py-4' key={index}>
          <div className='flex gap-3 items-start'>
            <input
              className='mt-3'
              aria-label={`Создать пункт ${index + 1}`}
              type='checkbox'
              disabled={created}
              checked={item.selected}
              onChange={(e) => update(index, "selected", e.target.checked)}
            />
            <div className='min-w-0 flex-1 space-y-3'>
              <Input
                aria-label={`Название пункта ${index + 1}`}
                required
                disabled={created}
                value={item.title}
                maxLength={200}
                onChange={(e) => update(index, "title", e.target.value)}
              />
              <details>
                <summary className='text-sm text-content-muted cursor-pointer'>
                  Описание, критерии и зависимости
                </summary>
                <div className='mt-3 space-y-3'>
                  <Field label='Описание'>
                    <Area
                      disabled={created}
                      value={item.description}
                      maxLength={4000}
                      onChange={(e) =>
                        update(index, "description", e.target.value)
                      }
                    />
                  </Field>
                  <Field label='Критерии приёмки'>
                    <Area
                      disabled={created}
                      value={item.criteria}
                      maxLength={3000}
                      onChange={(e) =>
                        update(index, "criteria", e.target.value)
                      }
                    />
                  </Field>
                  <Field label='Оценка, ч'>
                    <Input
                      type='number'
                      disabled={created}
                      min={0}
                      max={1000}
                      step='any'
                      value={item.estimateHours}
                      onChange={(e) =>
                        update(index, "estimateHours", e.target.value)
                      }
                    />
                  </Field>
                  {index > 0 && (
                    <fieldset>
                      <legend className='mb-2 text-sm'>Зависимости</legend>
                      {items.slice(0, index).map((previous, dep) => (
                        <label key={dep} className='flex gap-2 text-sm mb-2'>
                          <input
                            type='checkbox'
                            disabled={created}
                            checked={item.dependencies.includes(dep)}
                            onChange={(e) =>
                              update(
                                index,
                                "dependencies",
                                e.target.checked
                                  ? [...item.dependencies, dep]
                                  : item.dependencies.filter(
                                      (value) => value !== dep,
                                    ),
                              )
                            }
                          />
                          {previous.title}
                        </label>
                      ))}
                    </fieldset>
                  )}
                </div>
              </details>
            </div>
          </div>
        </div>
      ))}
      <form
        className='flex flex-wrap gap-3 items-end mt-5'
        onSubmit={async (e) => {
          e.preventDefault();
          if (!await saveDraft()) return;
          if (
            await run("import", {
              requestId,
              assignee,
              version: data.planningVersion,
              items: normalized(),
            })
          )
            setCreated(true);
        }}
      >
        <Field label='Исполнитель выбранных задач'>
          <Select
            required
            disabled={created}
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
          >
            <option value=''>Выберите сотрудника</option>
            {data.users
              .filter((u) => u.isActive)
              .map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}
                </option>
              ))}
          </Select>
        </Field>
        <button
          disabled={busy || created || !selected.length || missingDependencies}
          className='ui-button ui-button-primary'
        >
          <FiPlus />
          {created
            ? "Задачи созданы"
            : `Создать выбранные (${selected.length})`}
        </button>
      </form>
      <form
        className='flex gap-3 items-end flex-wrap mt-4'
        onSubmit={(e) => {
          e.preventDefault();
          run("templates", { name: templateName, items: normalized() });
        }}
      >
        <Field label='Название шаблона'>
          <Input
            required
            maxLength={200}
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
          />
        </Field>
        <button
          className='ui-button ui-button-secondary'
          disabled={busy || !selected.length}
        >
          <FiSave />
          Сохранить шаблон
        </button>
      </form>
      <ErrorMessage error={error} />
    </section>
  );
};

const Settings = ({ data }) => {
  const {
    data: usage,
    error: usageError,
    refetch,
  } = useGetWorkspaceAIQuery(data.project._id);
  const [enabled, setEnabled] = useState(data.aiSettings?.enabled || false);
  const [limit, setLimit] = useState(data.aiSettings?.dailyLimit ?? 20);
  const { run, busy, error } = useAction(data.project._id);
  return (
    <details className='border-t border-line pt-5'>
      <summary className='cursor-pointer font-medium'>
        Настройки, расходы и качество
      </summary>
      <form
        className='flex flex-wrap items-end gap-4 mt-4'
        onSubmit={async (e) => {
          e.preventDefault();
          await run("ai", { enabled, dailyLimit: Number(limit) }, "PUT");
          refetch();
        }}
      >
        <label className='flex items-center gap-2 py-3 text-sm'>
          <input
            type='checkbox'
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Внешний AI для проекта
        </label>
        <Field label='Лимит внешних запросов в сутки'>
          <Input
            type='number'
            required
            min={0}
            max={200}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </Field>
        <Save busy={busy} />
      </form>
      <ErrorMessage
        error={error || (usageError ? "Журнал AI недоступен" : "")}
      />
      {usage && (
        <>
          <p className='my-4 text-sm text-content-muted'>
            Последние {usage.runs.length} операций · Полезных ответов:{" "}
            {usage.runs.filter((r) => r.feedback === "accepted").length} ·
            Отклонено:{" "}
            {usage.runs.filter((r) => r.feedback === "rejected").length}
          </p>
          {!usage.pricingConfigured && (
            <p className='text-sm text-content-muted mb-3'>
              Стоимость не рассчитана: тарифы модели не настроены.
            </p>
          )}
          <div className='ui-table-shell'>
            <table className='w-full min-w-[600px] text-left text-sm'>
              <thead>
                <tr className='border-b border-line'>
                  {["Операция", "Статус", "Токены", "Оценка, USD", "Время"].map(
                    (title) => (
                      <th className='p-2 font-medium' key={title}>
                        {title}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {usage.runs.map((run) => (
                  <tr className='border-b border-line' key={run._id}>
                    <td className='p-2'>
                      {operationNames[run.operation] || "Анализ"}
                    </td>
                    <td className='p-2'>
                      {{
                        success: "Завершён",
                        failed: "Ошибка",
                        running: "В работе",
                      }[run.status] || run.status}
                    </td>
                    <td className='p-2'>
                      {(run.inputTokens || 0) + (run.outputTokens || 0)}
                    </td>
                    <td className='p-2'>
                      {run.estimatedCost == null
                        ? "—"
                        : run.estimatedCost.toFixed(5)}
                    </td>
                    <td className='p-2'>
                      {new Date(run.createdAt).toLocaleString("ru-RU")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </details>
  );
};

export default function AIPanel({ data }) {
  const { data: savedDrafts, error: draftsError } = useGetWorkspaceDraftsQuery(data.project._id, { skip: !data.manage });
  const [operation, setOperation] = useState("answer");
  const [input, setInput] = useState("");
  const [taskId, setTaskId] = useState("");
  const [conversationId, setConversationId] = useState("");
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [fileError, setFileError] = useState("");
  const { run, busy, error } = useAction(data.project._id);
  const { data: conversations } = useGetConversationsQuery(undefined, {
    skip: operation !== "minutes",
  });
  const allowed = Object.entries(operationNames).filter(
    ([key]) => data.manage || !["plan", "minutes"].includes(key),
  );
  const changeOperation = (value) => {
    setOperation(value);
    setTaskId("");
    setConversationId("");
    setResult(null);
    setFeedback("");
  };
  return (
    <div className='space-y-6'>
      {draftsError && <ErrorMessage error='Не удалось загрузить сохранённые черновики' />}
      {savedDrafts?.drafts?.length > 0 && (
        <Field label='Сохранённые черновики'>
          <Select value='' onChange={(event) => {
            const draft = savedDrafts.drafts.find((entry) => entry.requestId === event.target.value);
            if (!draft) return;
            setResult({ mode: "draft", summary: "Сохранённый черновик", items: draft.items, draft });
            setRevision((value) => value + 1);
          }}>
            <option value=''>Открыть черновик</option>
            {savedDrafts.drafts.map((draft) => (
              <option key={draft.requestId} value={draft.requestId}>
                {draft.items[0]?.title} · {new Date(draft.updatedAt).toLocaleString("ru-RU")}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <form
        className='space-y-4'
        onSubmit={async (e) => {
          e.preventDefault();
          setResult(null);
          setFeedback("");
          const output = await run("analyze", {
            operation,
            input,
            taskId: taskId || undefined,
            conversationId: conversationId || undefined,
          });
          if (output) {
            setResult(output);
            setRevision((value) => value + 1);
          }
        }}
      >
        <div className='grid gap-4 md:grid-cols-2'>
          <Field label='Операция'>
            <Select
              value={operation}
              onChange={(e) => changeOperation(e.target.value)}
            >
              {allowed.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          {["quality", "acceptance"].includes(operation) && (
            <Field label='Задача'>
              <Select
                required={operation === "acceptance"}
                value={taskId}
                onChange={(e) => {
                  setTaskId(e.target.value);
                  const task = data.tasks.find((t) => t._id === e.target.value);
                  if (task)
                    setInput(`${task.title}\n${task.description || ""}`);
                }}
              >
                <option value=''>Без выбранной задачи</option>
                {data.tasks.map((task) => (
                  <option key={task._id} value={task._id}>
                    {task.title}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {operation === "minutes" && (
            <Field label='Беседа'>
              <Select
                required
                value={conversationId}
                onChange={(e) => setConversationId(e.target.value)}
              >
                <option value=''>Выберите беседу</option>
                {conversations?.conversations?.map((conversation) => (
                  <option key={conversation._id} value={conversation._id}>
                    {conversation.title ||
                      conversation.participants.map((p) => p.name).join(", ")}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <Field
          label={
            operation === "plan"
              ? "Требования"
              : operation === "acceptance"
                ? "Описание результата и подтверждающие материалы"
                : "Запрос"
          }
        >
          <Area
            required
            maxLength={30000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </Field>
        {operation === "plan" && (
          <Field label='Импорт требований (.txt, .md)'>
            <Input
              type='file'
              accept='.txt,.md'
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setFileError("");
                if (file.size > 120000)
                  return setFileError("Файл слишком большой");
                const value = await file.text();
                if (value.length > 30000)
                  return setFileError("Не более 30 000 символов");
                setInput(value);
              }}
            />
          </Field>
        )}
        <ErrorMessage error={error || fileError} />
        <button className='ui-button ui-button-primary' disabled={busy}>
          <FiCpu />
          {busy ? "Анализ…" : "Выполнить анализ"}
        </button>
      </form>
      {data.manage && data.templates.length > 0 && (
        <Field label='Шаблон работ'>
          <Select
            defaultValue=''
            onChange={(e) => {
              const template = data.templates.find(
                (t) => t._id === e.target.value,
              );
              if (template) {
                setResult({
                  summary: template.name,
                  mode: "template",
                  items: template.items.map((item) => ({
                    ...item,
                    dependencies: [],
                  })),
                  findings: [],
                  questions: [],
                  sources: [],
                });
                setRevision((value) => value + 1);
              }
            }}
          >
            <option value=''>Выберите шаблон</option>
            {data.templates.map((template) => (
              <option key={template._id} value={template._id}>
                {template.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {result && (
        <section className='border-t border-line pt-5'>
          <div className='flex flex-wrap justify-between gap-2'>
            <h2 className='ui-section-title'>Результат</h2>
            <span className='ui-badge bg-surface-muted'>
              {result.mode === "ai"
                ? result.cached
                  ? "AI · из кэша"
                  : "AI-анализ"
                : result.mode === "draft"
                  ? "Черновик"
                : result.mode === "template"
                  ? "Шаблон"
                  : "Локальная проверка"}
            </span>
          </div>
          {result.reason && (
            <p className='my-3 text-sm text-amber-700 dark:text-amber-200'>
              {result.reason}
            </p>
          )}
          <AIText className='mt-4'>{result.summary}</AIText>
          {result.findings?.map((finding, index) => (
            <div className='mt-4 border-l-2 border-line pl-3' key={index}>
              <AIText>
                {finding.text}
              </AIText>
              <div className='flex flex-wrap gap-2 mt-2'>
                {finding.sourceIds.map((id) => {
                  const source = result.sources?.find((item) => item.id === id);
                  return source ? (
                    <Link
                      className='text-xs text-brand underline'
                      key={id}
                      to={source.url}
                    >
                      {source.title}
                    </Link>
                  ) : null;
                })}
              </div>
            </div>
          ))}
          {result.questions?.length > 0 && (
            <div className='mt-5'>
              <h3 className='font-medium'>Нужно уточнить</h3>
              <ul className='mt-2 list-disc pl-5 space-y-2 text-sm'>
                {result.questions.map((question, index) => (
                  <li key={index}><AIText>{question}</AIText></li>
                ))}
              </ul>
            </div>
          )}
          {result.runId && (
            <div className='flex items-center gap-2 mt-5'>
              <button
                className='ui-icon-button'
                title='Полезный ответ'
                aria-label='Полезный ответ'
                disabled={busy || Boolean(feedback)}
                onClick={async () => {
                  if (
                    await run(
                      `ai/${result.runId}/feedback`,
                      { feedback: "accepted" },
                      "PUT",
                    )
                  )
                    setFeedback("accepted");
                }}
              >
                <FiThumbsUp />
              </button>
              <button
                className='ui-icon-button'
                title='Ответ не помог'
                aria-label='Ответ не помог'
                disabled={busy || Boolean(feedback)}
                onClick={async () => {
                  if (
                    await run(
                      `ai/${result.runId}/feedback`,
                      { feedback: "rejected" },
                      "PUT",
                    )
                  )
                    setFeedback("rejected");
                }}
              >
                <FiThumbsDown />
              </button>
              {feedback && (
                <span className='text-sm text-content-muted'>
                  Оценка сохранена
                </span>
              )}
            </div>
          )}
          {data.manage && result.items?.length > 0 && (
            <DraftPlan key={revision} data={data} items={result.items} draft={result.draft} />
          )}
        </section>
      )}
      {!result && <Empty>Результаты анализа появятся здесь.</Empty>}
      {data.manage && <Settings data={data} />}
    </div>
  );
}
