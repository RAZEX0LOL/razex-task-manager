import clsx from "clsx";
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
  <label className='flex flex-col gap-1 text-xs text-content-muted'>
    {label}
    <select
      className='min-w-40 rounded-md border border-line bg-surface-muted px-3 py-2 text-sm text-content outline-none focus:border-blue-500'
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
  const { data: projectsData } = useGetProjectsQuery();
  // Список сотрудников доступен только руководителям — не запрашиваем его зря.
  const canFilterByAssignee = canViewTeamReports(user);
  const { data: teamData } = useGetTeamListsQuery(
    { search: "" },
    { skip: !canFilterByAssignee }
  );

  const activeCount = Object.values(filters).filter(Boolean).length;

  return (
    <section className='mb-4 rounded-md bg-surface p-4'>
      <div className='mb-3 flex items-center justify-between gap-3'>
        <div className='flex items-center gap-2 text-content'>
          <FiFilter />
          <h3 className='text-sm font-semibold'>Фильтры</h3>
          {activeCount > 0 && (
            <span className='rounded-full bg-blue-600 px-2 py-0.5 text-xs text-white'>
              {activeCount}
            </span>
          )}
        </div>

        {activeCount > 0 && (
          <button
            className='inline-flex items-center gap-1 text-sm text-content-secondary hover:text-content'
            onClick={onReset}
            type='button'
          >
            <FiX />
            Сбросить
          </button>
        )}
      </div>

      <div className='flex flex-wrap gap-3'>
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
      </div>

      <button
        className={clsx(
          "mt-3 rounded-full px-3 py-1 text-xs font-semibold transition",
          filters.assignee === "me"
            ? "bg-blue-600 text-white"
            : "bg-surface-muted text-content-secondary hover:bg-surface-raised"
        )}
        onClick={() => onChange("assignee", filters.assignee === "me" ? "" : "me")}
        type='button'
      >
        Только мои задачи
      </button>
    </section>
  );
};

export default TaskFilters;
