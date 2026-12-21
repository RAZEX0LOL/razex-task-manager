import { useState } from "react";
import { FiFilter, FiX } from "react-icons/fi";
import { useGetProjectsQuery } from "../../redux/slices/api/projectApiSlice";
import { useGetTeamListsQuery } from "../../redux/slices/api/userApiSlice";
import { canViewTeamReports, PRIORITY_LABELS, STAGE_LABELS } from "../../utils";

const DUE_OPTIONS = [
  { value: "overdue", label: "Просроченные" },
  { value: "week", label: "Срок в 7 дней" },
  { value: "none", label: "Без срока" },
];

const Select = ({ label, onChange, options, value }) => (
  <label className='flex min-w-0 flex-col gap-1.5 text-xs text-content-muted'>
    {label}
    <select
      className='ui-select'
      onChange={(event) => onChange(event.target.value)}
      value={value}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </label>
);

const TaskFilters = ({ filters, onChange, onReset, user }) => {
  const [expanded, setExpanded] = useState(false);
  const { data: projectsData } = useGetProjectsQuery();
  // Список сотрудников доступен только руководителям — не запрашиваем его зря.
  const canFilterByAssignee = canViewTeamReports(user);
  const { data: teamData } = useGetTeamListsQuery(
    { search: "" },
    { skip: !canFilterByAssignee }
  );

  const activeCount = Object.values(filters).filter(Boolean).length;

  return (
    <section className='border-b border-line pb-4'>
      <div className='mb-3 flex flex-wrap items-center justify-between gap-3'>
        <button type='button' onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} aria-controls='task-filter-fields' className='ui-button ui-button-ghost sm:hidden'>
          <FiFilter />
          <span>Фильтры</span>
          {activeCount > 0 && (
            <span className='rounded-md bg-teal-600 px-2 py-0.5 text-xs text-white'>
              {activeCount}
            </span>
          )}
        </button>
        <label className='flex min-h-9 items-center gap-2 text-sm text-content-secondary'>
          <input type='checkbox' className='h-4 w-4' checked={filters.assignee === "me"} onChange={(event) => onChange("assignee", event.target.checked ? "me" : "")} />Только мои задачи
        </label>

        {activeCount > 0 && (
          <button
            className='inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-content-secondary hover:bg-surface-muted hover:text-content'
            onClick={onReset}
            type='button'
          >
            <FiX />
            Сбросить
          </button>
        )}
      </div>

      <div id='task-filter-fields' className={`${expanded ? "grid" : "hidden"} grid-cols-1 gap-3 sm:grid sm:grid-cols-3 xl:grid-cols-6`}>
        <Select
          label='Этап'
          onChange={(value) => onChange("stage", value)}
          options={[
            { value: "", label: "Любой" },
            ...Object.entries(STAGE_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
          value={filters.stage}
        />

        <Select
          label='Приоритет'
          onChange={(value) => onChange("priority", value)}
          options={[
            { value: "", label: "Любой" },
            ...Object.entries(PRIORITY_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
          value={filters.priority}
        />

        <Select
          label='Срок'
          onChange={(value) => onChange("due", value)}
          options={[{ value: "", label: "Любой" }, ...DUE_OPTIONS]}
          value={filters.due}
        />

        <Select
          label='Проект'
          onChange={(value) => onChange("project", value)}
          options={[
            { value: "", label: "Все проекты" },
            { value: "none", label: "Без проекта" },
            ...(projectsData?.projects || []).map((project) => ({
              value: project._id,
              label: project.code ? `${project.code} — ${project.name}` : project.name,
            })),
          ]}
          value={filters.project}
        />

        <Select
          label='Исполнитель'
          onChange={(value) => onChange("assignee", value)}
          options={[
            { value: "", label: "Любой" },
            { value: "me", label: "Мои задачи" },
            ...(canFilterByAssignee
              ? (teamData?.users || []).map((member) => ({
                  value: member._id,
                  label: member.name,
                }))
              : []),
          ]}
          value={filters.assignee}
        />
        <Select label='Приёмка' value={filters.review || ""} onChange={(value) => onChange("review", value)} options={[
          { value: "", label: "Любая" },
          { value: "pending", label: "На приёмке" },
          { value: "approved", label: "Принято" },
          { value: "changes requested", label: "Доработки" },
          { value: "not requested", label: "Не запрошена" },
        ]} />
      </div>
    </section>
  );
};

export default TaskFilters;
