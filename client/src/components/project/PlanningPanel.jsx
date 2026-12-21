import { useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { FiCalendar, FiEdit2, FiPlay, FiSave } from "react-icons/fi";
import { ModalWrapper } from "../index";
import { STAGE_LABELS, isAdmin } from "../../utils";
import {
  Area,
  Cancel,
  Empty,
  ErrorMessage,
  Field,
  Input,
  Save,
  Select,
} from "./WorkspaceControls";
import { dateValue, today, useAction } from "../../hooks/useWorkspaceAction";

const EntryEditor = ({ data, task, onClose }) => {
  const original = data.entries.find((entry) => entry.task === task._id);
  const [draft, setDraft] = useState({
    task: task._id,
    dependencies: original?.dependencies || [],
    earliestStart: dateValue(original?.earliestStart),
    criteria: original?.criteria || "",
  });
  const { run, busy, error } = useAction(data.project._id);
  const submit = async (event) => {
    event.preventDefault();
    const entries = data.entries
      .filter((entry) => entry.task !== task._id)
      .map((entry) => ({
        ...entry,
        earliestStart: dateValue(entry.earliestStart) || null,
      }));
    if (
      await run(
        "plan",
        {
          version: data.planningVersion,
          entries: [
            ...entries,
            { ...draft, earliestStart: draft.earliestStart || null },
          ],
        },
        "PUT",
      )
    )
      onClose();
  };
  return (
    <ModalWrapper open onClose={onClose}>
      <form onSubmit={submit} className='space-y-5'>
        <div className='flex items-start justify-between gap-3'>
          <h2 className='text-lg font-semibold'>{task.title}</h2>
          <Cancel onClick={onClose} />
        </div>
        <Field label='Начать не раньше'>
          <Input
            type='date'
            value={draft.earliestStart}
            onChange={(e) =>
              setDraft({ ...draft, earliestStart: e.target.value })
            }
          />
        </Field>
        <fieldset>
          <legend className='mb-2 font-medium'>Предшествующие задачи</legend>
          <div className='max-h-52 space-y-2 overflow-auto'>
            {data.tasks
              .filter((item) => item._id !== task._id)
              .map((item) => (
                <label
                  key={item._id}
                  className='flex items-start gap-2 text-sm'
                >
                  <input
                    type='checkbox'
                    checked={draft.dependencies.includes(item._id)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dependencies: e.target.checked
                          ? [...draft.dependencies, item._id]
                          : draft.dependencies.filter((id) => id !== item._id),
                      })
                    }
                  />
                  {item.title}
                </label>
              ))}
          </div>
        </fieldset>
        <Field label='Критерии приёмки'>
          <Area
            value={draft.criteria}
            maxLength={5000}
            onChange={(e) => setDraft({ ...draft, criteria: e.target.value })}
          />
        </Field>
        <ErrorMessage error={error} />
        <Save busy={busy} />
      </form>
    </ModalWrapper>
  );
};

const AvailabilityEditor = ({ person, data, onClose }) => {
  const [hours, setHours] = useState(person.weeklyCapacityHours || 40);
  const [days, setDays] = useState(person.workDays || [1, 2, 3, 4, 5]);
  const [ranges, setRanges] = useState(
    (person.timeOff || []).map((range) => ({
      start: dateValue(range.start),
      end: dateValue(range.end),
    })),
  );
  const { run, busy, error } = useAction(data.project._id);
  return (
    <ModalWrapper open onClose={onClose}>
      <form
        className='space-y-5'
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await run(
              "availability",
              {
                userId: person._id,
                weeklyCapacityHours: Number(hours),
                workDays: days,
                timeOff: ranges,
              },
              "PUT",
            )
          )
            onClose();
        }}
      >
        <div className='flex justify-between gap-3'>
          <h2 className='text-lg font-semibold'>Доступность: {person.name}</h2>
          <Cancel onClick={onClose} />
        </div>
        <Field label='Часов в неделю'>
          <Input
            type='number'
            required
            min={1}
            max={80}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />
        </Field>
        <fieldset>
          <legend className='mb-2'>Рабочие дни</legend>
          <div className='flex flex-wrap gap-3'>
            {[
              [1, "Пн"],
              [2, "Вт"],
              [3, "Ср"],
              [4, "Чт"],
              [5, "Пт"],
              [6, "Сб"],
              [0, "Вс"],
            ].map(([value, label]) => (
              <label key={value} className='flex items-center gap-1'>
                <input
                  type='checkbox'
                  checked={days.includes(value)}
                  onChange={(e) =>
                    setDays(
                      e.target.checked
                        ? [...days, value]
                        : days.filter((day) => day !== value),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className='mb-2'>Периоды недоступности</legend>
          {ranges.map((range, index) => (
            <div
              key={index}
              className='mb-2 grid grid-cols-[1fr_1fr_auto] gap-2'
            >
              <Input
                aria-label='Начало отсутствия'
                type='date'
                required
                value={range.start}
                onChange={(e) =>
                  setRanges(
                    ranges.map((r, i) =>
                      i === index ? { ...r, start: e.target.value } : r,
                    ),
                  )
                }
              />
              <Input
                aria-label='Конец отсутствия'
                type='date'
                required
                min={range.start}
                value={range.end}
                onChange={(e) =>
                  setRanges(
                    ranges.map((r, i) =>
                      i === index ? { ...r, end: e.target.value } : r,
                    ),
                  )
                }
              />
              <Cancel
                onClick={() => setRanges(ranges.filter((_, i) => i !== index))}
              />
            </div>
          ))}
          <button
            type='button'
            className='ui-button ui-button-secondary'
            onClick={() =>
              setRanges([...ranges, { start: today(), end: today() }])
            }
          >
            Добавить период
          </button>
        </fieldset>
        <ErrorMessage error={error} />
        <Save busy={busy} />
      </form>
    </ModalWrapper>
  );
};

export default function PlanningPanel({ data }) {
  const [editing, setEditing] = useState(null);
  const [person, setPerson] = useState(null);
  const [simulation, setSimulation] = useState(null);
  const [scenario, setScenario] = useState({
    startDate: today(),
    userId: "",
    start: today(),
    end: today(),
  });
  const user = useSelector((state) => state.auth.user);
  const { run, busy, error } = useAction(data.project._id);
  const rows = simulation?.scenario?.rows || data.schedule.rows;
  return (
    <div className='space-y-8'>
      {data.stalePlan && (
        <p role='alert' className='text-amber-700 dark:text-amber-200'>
          В плане есть удалённые задачи.{" "}
          <button
            className='underline'
            disabled={!data.manage || busy}
            onClick={() =>
              run(
                "plan",
                {
                  version: data.planningVersion,
                  entries: data.entries.map((entry) => ({
                    ...entry,
                    earliestStart: dateValue(entry.earliestStart) || null,
                  })),
                },
                "PUT",
              )
            }
          >
            Очистить недоступные связи
          </button>
        </p>
      )}
      <section>
        <div className='ui-section-heading'>
          <h2 className='ui-section-title'>
            <FiCalendar className='inline mr-2' />
            Календарный план
          </h2>
          <span className='text-xs text-content-muted'>
            {rows.length} задач
          </span>
        </div>
        <div className='ui-table-shell'>
          <table className='w-full min-w-[740px] text-left text-sm'>
            <thead>
              <tr className='border-b border-line text-content-muted'>
                {[
                  "Задача",
                  "Зависимости",
                  "Начало",
                  "Окончание",
                  "Оценка",
                  "",
                ].map((label, index) => (
                  <th className='p-3 font-medium' key={index}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className='border-b border-line'>
                  <td className='p-3 max-w-xs'>
                    <Link
                      to={`/task/${row.id}`}
                      className='font-medium hover:underline'
                    >
                      {row.title}
                    </Link>
                    <p className='mt-1 text-xs text-content-muted'>
                      {STAGE_LABELS[row.stage]}
                      {row.blocked ? " · Заблокирована" : ""}
                    </p>
                    {row.warning && (
                      <p className='text-xs text-amber-700 dark:text-amber-200'>
                        {row.warning}
                      </p>
                    )}
                  </td>
                  <td className='p-3'>{row.dependencies.length}</td>
                  <td className='p-3 whitespace-nowrap'>{row.start || "—"}</td>
                  <td
                    className={`p-3 whitespace-nowrap ${row.late ? "text-rose-600 dark:text-rose-300" : ""}`}
                  >
                    {row.end || "—"}
                    {row.late && <p className='text-xs'>Позже срока</p>}
                  </td>
                  <td className='p-3'>
                    {row.hours ?? "—"} ч
                    {row.assumedEstimate && (
                      <span className='block text-xs text-content-muted'>
                        Допущение
                      </span>
                    )}
                  </td>
                  <td className='p-3'>
                    {data.manage && (
                      <button
                        className='ui-icon-button'
                        title='Изменить зависимости и критерии'
                        aria-label={`План задачи: ${row.title}`}
                        onClick={() =>
                          setEditing(
                            data.tasks.find((task) => task._id === row.id),
                          )
                        }
                      >
                        <FiEdit2 />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty>В проекте пока нет задач.</Empty>}
        <details className='mt-3 text-xs text-content-muted'>
          <summary className='cursor-pointer'>Допущения расчёта</summary>
          <ul className='mt-2 space-y-1'>
            {data.schedule.assumptions.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
      </section>
      {!data.client && (
        <section>
          <h2 className='ui-section-title mb-3'>Доступность команды</h2>
          <div className='divide-y divide-line'>
            {data.users.map((member) => (
              <div
                className='flex flex-wrap items-center justify-between gap-3 py-3'
                key={member._id}
              >
                <div>
                  <p className='font-medium'>{member.name}</p>
                  <p className='text-xs text-content-muted'>
                    {member.weeklyCapacityHours || 40} ч/нед. · Внешняя работа:{" "}
                    {Math.round(data.schedule.externalHours[member._id] || 0)} ч
                    · Периодов отсутствия: {member.timeOff?.length || 0}
                  </p>
                </div>
                {(isAdmin(user) || member._id === user._id) && (
                  <button
                    className='ui-icon-button'
                    title='Изменить доступность'
                    aria-label={`Доступность: ${member.name}`}
                    onClick={() => setPerson(member)}
                  >
                    <FiEdit2 />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {data.manage && (
        <section className='border-t border-line pt-5'>
          <h2 className='ui-section-title mb-4'>Сценарий отсутствия</h2>
          <form
            className='grid gap-3 sm:grid-cols-2 xl:grid-cols-5'
            onSubmit={async (event) => {
              event.preventDefault();
              const result = await run("simulate", {
                startDate: scenario.startDate,
                ...(scenario.userId
                  ? {
                      absence: {
                        userId: scenario.userId,
                        start: scenario.start,
                        end: scenario.end,
                      },
                    }
                  : {}),
              });
              if (result) setSimulation(result);
            }}
          >
            <Field label='Начало планирования'>
              <Input
                type='date'
                required
                value={scenario.startDate}
                onChange={(e) =>
                  setScenario({ ...scenario, startDate: e.target.value })
                }
              />
            </Field>
            <Field label='Сотрудник'>
              <Select
                value={scenario.userId}
                onChange={(e) =>
                  setScenario({ ...scenario, userId: e.target.value })
                }
              >
                <option value=''>Без отсутствия</option>
                {data.users.map((member) => (
                  <option key={member._id} value={member._id}>
                    {member.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label='Отсутствует с'>
              <Input
                type='date'
                required
                value={scenario.start}
                onChange={(e) =>
                  setScenario({ ...scenario, start: e.target.value })
                }
              />
            </Field>
            <Field label='По'>
              <Input
                type='date'
                required
                min={scenario.start}
                value={scenario.end}
                onChange={(e) =>
                  setScenario({ ...scenario, end: e.target.value })
                }
              />
            </Field>
            <button
              className='ui-button ui-button-primary self-end'
              disabled={busy}
            >
              <FiPlay />
              Рассчитать
            </button>
          </form>
          {simulation && (
            <div className='mt-4'>
              <div className='flex gap-3 items-center'>
                <p className='font-medium'>
                  Изменений сроков: {simulation.changes.length}
                </p>
                <button
                  className='ui-button ui-button-ghost'
                  onClick={() => setSimulation(null)}
                >
                  Сбросить сценарий
                </button>
              </div>
              {simulation.changes.map((change) => (
                <p className='mt-2 text-sm' key={change.id}>
                  {change.title}: {change.before || "не запланировано"} →{" "}
                  {change.after || "не запланировано"}
                </p>
              ))}
            </div>
          )}
        </section>
      )}
      {data.manage && data.tasks.length > 0 && (
        <button
          className='ui-button ui-button-secondary'
          disabled={busy}
          onClick={() =>
            run("templates", {
              name: `${data.project.name}: шаблон`,
              items: data.tasks
                .slice(0, 30)
                .map((task) => ({
                  title: task.title,
                  description: task.description || "",
                  estimateHours: task.estimateHours ?? 8,
                  criteria:
                    data.entries.find((entry) => entry.task === task._id)
                      ?.criteria || "",
                })),
            })
          }
        >
          <FiSave />
          Сохранить работы как шаблон
        </button>
      )}
      <ErrorMessage error={error} />
      {editing && (
        <EntryEditor
          data={data}
          task={editing}
          onClose={() => setEditing(null)}
        />
      )}
      {person && (
        <AvailabilityEditor
          data={data}
          person={person}
          onClose={() => setPerson(null)}
        />
      )}
    </div>
  );
}
