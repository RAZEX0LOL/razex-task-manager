import { useState } from "react";
import { Link } from "react-router-dom";
import { FiPlus } from "react-icons/fi";
import { ModalWrapper } from "../index";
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
import { useAction } from "../../hooks/useWorkspaceAction";

const labels = {
  proposed: "Предложено",
  assessed: "Ожидает согласования",
  approved: "Согласовано",
  rejected: "Отклонено",
  implemented: "Передано в работу",
};
const ChangeEditor = ({ data, change, action, close }) => {
  const [draft, setDraft] = useState({
    title: "",
    description: "",
    note: change?.assessment?.note || "",
    hours: change?.assessment?.hours || 0,
    budgetDelta: change?.assessment?.budgetDelta || 0,
    daysDelta: change?.assessment?.daysDelta || 0,
    assignee: "",
  });
  const { run, busy, error } = useAction(data.project._id);
  const set = (key, value) => setDraft({ ...draft, [key]: value });
  const names = {
    assess: "Оценить изменение",
    approve: "Согласовать изменение",
    reject: "Отклонить изменение",
    implement: "Передать в работу",
  };
  return (
    <ModalWrapper open onClose={close}>
      <form
        className='space-y-4'
        onSubmit={async (e) => {
          e.preventDefault();
          const result = change
            ? await run(
                `changes/${change._id}`,
                {
                  action,
                  version: change.version,
                  note: draft.note,
                  ...(action === "assess"
                    ? {
                        hours: Number(draft.hours),
                        budgetDelta: Number(draft.budgetDelta),
                        daysDelta: Number(draft.daysDelta),
                      }
                    : {}),
                  ...(action === "implement"
                    ? { assignee: draft.assignee }
                    : {}),
                },
                "PUT",
              )
            : await run("changes", {
                title: draft.title,
                description: draft.description,
              });
          if (result) close();
        }}
      >
        <div className='flex justify-between gap-3'>
          <h2 className='text-lg font-semibold'>
            {names[action] || "Новое изменение"}
          </h2>
          <Cancel onClick={close} />
        </div>
        {!change ? (
          <>
            <Field label='Название'>
              <Input
                required
                maxLength={200}
                value={draft.title}
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>
            <Field label='Запрос и ожидаемый результат'>
              <Area
                required
                maxLength={10000}
                value={draft.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </>
        ) : (
          <p className='font-medium'>{change.title}</p>
        )}
        {action === "assess" && (
          <div className='grid grid-cols-3 gap-3'>
            {[
              ["hours", "Часы", 1000],
              ["budgetDelta", "Доп. бюджет, ₽", 1e9],
              ["daysDelta", "Доп. дни", 365],
            ].map(([key, label, max]) => (
              <Field label={label} key={key}>
                <Input
                  type='number'
                  required
                  min={0}
                  max={max}
                  step={key === "daysDelta" ? 1 : "any"}
                  value={draft[key]}
                  onChange={(e) => set(key, e.target.value)}
                />
              </Field>
            ))}
          </div>
        )}
        {change && action !== "implement" && (
          <Field
            label={
              action === "assess"
                ? "Обоснование и влияние на проект"
                : "Комментарий к решению"
            }
          >
            <Area
              required={action === "assess"}
              maxLength={5000}
              value={draft.note}
              onChange={(e) => set("note", e.target.value)}
            />
          </Field>
        )}
        {action === "implement" && (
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
                  <option value={u._id} key={u._id}>
                    {u.name}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        <ErrorMessage error={error} />
        <Save busy={busy}>{names[action] || "Создать запрос"}</Save>
      </form>
    </ModalWrapper>
  );
};
export default function ChangesPanel({ data }) {
  const [editor, setEditor] = useState(null);
  return (
    <div>
      <div className='ui-section-heading'>
        <h2 className='ui-section-title'>Запросы на изменение</h2>
        <button
          className='ui-button ui-button-primary'
          onClick={() => setEditor({})}
        >
          <FiPlus />
          Новый запрос
        </button>
      </div>
      <div className='divide-y divide-line'>
        {data.changes.map((change) => (
          <article className='py-5' key={change._id}>
            <div className='flex flex-wrap justify-between gap-2'>
              <h3 className='font-semibold'>{change.title}</h3>
              <span className='ui-badge bg-surface-muted'>
                {labels[change.status]}
              </span>
            </div>
            <p className='mt-2 whitespace-pre-wrap text-sm text-content-secondary'>
              {change.description}
            </p>
            {change.assessment?.note && (
              <div className='mt-4 border-l-2 border-brand pl-3 text-sm'>
                <p>{change.assessment.note}</p>
                <p className='mt-2 text-content-muted'>
                  {change.assessment.hours} ч · +{change.assessment.daysDelta}{" "}
                  дн. · +{change.assessment.budgetDelta.toLocaleString("ru-RU")}{" "}
                  ₽
                </p>
              </div>
            )}
            {change.decisionNote && (
              <p className='mt-3 text-sm'>Решение: {change.decisionNote}</p>
            )}
            <div className='mt-4 flex flex-wrap gap-2'>
              {data.manage &&
                ["proposed", "assessed"].includes(change.status) && (
                  <button
                    className='ui-button ui-button-secondary'
                    onClick={() => setEditor({ change, action: "assess" })}
                  >
                    Оценить
                  </button>
                )}
              {data.canDecide && change.status === "assessed" && (
                <>
                  <button
                    className='ui-button ui-button-primary'
                    onClick={() => setEditor({ change, action: "approve" })}
                  >
                    Согласовать
                  </button>
                  <button
                    className='ui-button ui-button-secondary'
                    onClick={() => setEditor({ change, action: "reject" })}
                  >
                    Отклонить
                  </button>
                </>
              )}
              {data.manage && change.status === "approved" && (
                <button
                  className='ui-button ui-button-primary'
                  onClick={() => setEditor({ change, action: "implement" })}
                >
                  Передать в работу
                </button>
              )}
              {change.task && (
                <Link
                  className='ui-button ui-button-secondary'
                  to={`/task/${change.task}`}
                >
                  Открыть задачу
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
      {!data.changes.length && <Empty>Запросов на изменение пока нет.</Empty>}
      {editor && (
        <ChangeEditor data={data} {...editor} close={() => setEditor(null)} />
      )}
    </div>
  );
}
