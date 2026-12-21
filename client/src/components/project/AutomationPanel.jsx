import { useState } from "react";
import { FiEdit2, FiPlay, FiPlus } from "react-icons/fi";
import { ModalWrapper } from "../index";
import {
  Cancel,
  Empty,
  ErrorMessage,
  Field,
  Input,
  Save,
  Select,
} from "./WorkspaceControls";
import { dateValue, today, useAction } from "../../hooks/useWorkspaceAction";

const names = {
  overdue: "Уведомлять о просрочках",
  blocked: "Уведомлять о блокировках более 2 дней",
  recurring: "Повторяющаяся задача",
};
const RuleEditor = ({ data, rule, close }) => {
  const [draft, setDraft] = useState(
    rule
      ? { ...rule, nextRunAt: dateValue(rule.nextRunAt) }
      : {
          name: "",
          kind: "overdue",
          enabled: true,
          intervalDays: 1,
          nextRunAt: today(),
          taskTitle: "",
          estimateHours: 1,
          assignee: "",
        },
  );
  const { run, busy, error } = useAction(data.project._id);
  const set = (key, value) => setDraft({ ...draft, [key]: value });
  return (
    <ModalWrapper open onClose={close}>
      <form
        className='space-y-4'
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await run("rules", {
              ...draft,
              assignee: draft.assignee || undefined,
              estimateHours: Number(draft.estimateHours),
              intervalDays: Number(draft.intervalDays),
            })
          )
            close();
        }}
      >
        <div className='flex justify-between gap-3'>
          <h2 className='text-lg font-semibold'>Правило автоматизации</h2>
          <Cancel onClick={close} />
        </div>
        <Field label='Название'>
          <Input
            required
            maxLength={200}
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label='Действие'>
          <Select
            value={draft.kind}
            onChange={(e) => set("kind", e.target.value)}
          >
            {Object.entries(names).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <div className='grid grid-cols-2 gap-3'>
          <Field label='Интервал, дней'>
            <Input
              type='number'
              required
              min={1}
              max={365}
              value={draft.intervalDays}
              onChange={(e) => set("intervalDays", e.target.value)}
            />
          </Field>
          <Field label='Следующий запуск'>
            <Input
              type='date'
              required
              value={draft.nextRunAt}
              onChange={(e) => set("nextRunAt", e.target.value)}
            />
          </Field>
        </div>
        {draft.kind === "recurring" && (
          <>
            <Field label='Название задачи'>
              <Input
                required
                maxLength={200}
                value={draft.taskTitle}
                onChange={(e) => set("taskTitle", e.target.value)}
              />
            </Field>
            <Field label='Оценка, ч'>
              <Input
                required
                type='number'
                min={0}
                max={1000}
                step='any'
                value={draft.estimateHours}
                onChange={(e) => set("estimateHours", e.target.value)}
              />
            </Field>
            <Field label='Исполнитель'>
              <Select
                required
                value={draft.assignee}
                onChange={(e) => set("assignee", e.target.value)}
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
          </>
        )}
        <label className='flex items-center gap-2 text-sm'>
          <input
            type='checkbox'
            checked={draft.enabled}
            onChange={(e) => set("enabled", e.target.checked)}
          />
          Правило включено
        </label>
        <ErrorMessage error={error} />
        <Save busy={busy} />
      </form>
    </ModalWrapper>
  );
};
export default function AutomationPanel({ data }) {
  const [editor, setEditor] = useState(null);
  const { run, busy, error } = useAction(data.project._id);
  return (
    <div className='space-y-6'>
      <div className='ui-section-heading'>
        <h2 className='ui-section-title'>Правила проекта</h2>
        <div className='flex gap-2'>
          <button
            className='ui-icon-button'
            title='Проверить наступившие правила'
            aria-label='Проверить наступившие правила'
            disabled={busy}
            onClick={() => run("rules/run", {})}
          >
            <FiPlay />
          </button>
          <button
            className='ui-button ui-button-primary'
            onClick={() => setEditor({})}
          >
            <FiPlus />
            Правило
          </button>
        </div>
      </div>
      {data.rules.map((rule) => (
        <div
          className='flex items-center justify-between gap-3 border-b border-line pb-4'
          key={rule._id}
        >
          <div>
            <h3 className='font-medium'>{rule.name}</h3>
            <p className='text-sm text-content-muted'>
              {names[rule.kind]} · {rule.enabled ? "Включено" : "Пауза"}
            </p>
            <p className='text-xs text-content-muted mt-1'>
              Каждые {rule.intervalDays} дн. · Следующий запуск:{" "}
              {dateValue(rule.nextRunAt)}
            </p>
          </div>
          <button
            className='ui-icon-button'
            title='Изменить правило'
            aria-label={`Изменить правило: ${rule.name}`}
            onClick={() => setEditor({ rule })}
          >
            <FiEdit2 />
          </button>
        </div>
      ))}
      {!data.rules.length && <Empty>Правил пока нет.</Empty>}
      <ErrorMessage error={error} />
      <section>
        <h2 className='ui-section-title mb-3'>Последние выполнения</h2>
        {data.executions.map((item) => (
          <div
            className='flex flex-wrap gap-3 border-b border-line py-3 text-sm'
            key={item._id}
          >
            <span
              className={
                item.status === "failed"
                  ? "text-rose-600 dark:text-rose-300"
                  : "text-content-muted"
              }
            >
              {
                { done: "Выполнено", failed: "Ошибка", running: "Выполняется" }[
                  item.status
                ]
              }
            </span>
            <span>{item.message}</span>
            <time className='ml-auto text-content-muted'>
              {new Date(item.createdAt).toLocaleString("ru-RU")}
            </time>
          </div>
        ))}
        {!data.executions.length && <Empty>Выполнений пока нет.</Empty>}
      </section>
      {editor && (
        <RuleEditor data={data} {...editor} close={() => setEditor(null)} />
      )}
    </div>
  );
}
