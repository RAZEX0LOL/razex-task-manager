import { useParams, useSearchParams, Link } from "react-router-dom";
import {
  FiArrowLeft,
  FiCalendar,
  FiGitPullRequest,
  FiBookOpen,
  FiCpu,
  FiZap,
  FiRefreshCw,
  FiActivity,
} from "react-icons/fi";
import { Loading, Title } from "../components";
import { useGetWorkspaceQuery } from "../redux/slices/api/workspaceApiSlice";
import PlanningPanel from "../components/project/PlanningPanel";
import KnowledgePanel from "../components/project/KnowledgePanel";
import ChangesPanel from "../components/project/ChangesPanel";
import AutomationPanel from "../components/project/AutomationPanel";
import AIPanel from "../components/project/AIPanel";
import ControlPanel from "../components/project/ControlPanel";

const views = [
  { key: "control", label: "Контроль проекта", icon: FiActivity, component: ControlPanel },
  { key: "plan", label: "План", icon: FiCalendar, component: PlanningPanel },
  {
    key: "changes",
    label: "Изменения",
    icon: FiGitPullRequest,
    component: ChangesPanel,
  },
  {
    key: "knowledge",
    label: "Знания",
    icon: FiBookOpen,
    component: KnowledgePanel,
  },
  { key: "ai", label: "AI", icon: FiCpu, component: AIPanel },
  {
    key: "automation",
    label: "Автоматизации",
    icon: FiZap,
    component: AutomationPanel,
    manager: true,
  },
];
export default function ProjectWorkspace() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data, isLoading, error, refetch } = useGetWorkspaceQuery(id);
  if (isLoading) return <Loading />;
  if (error || !data)
    return (
      <div role='alert' className='space-y-4'>
        <p>{error?.data?.message || "Не удалось загрузить проект"}</p>
        <button className='ui-button ui-button-secondary' onClick={refetch}>
          Повторить
        </button>
      </div>
    );
  const visible = views.filter((view) => !view.manager || data.manage);
  const current =
    visible.find((view) => view.key === params.get("tab")) || visible[0];
  const Panel = current.component;
  return (
    <div className='space-y-6'>
      <Link
        className='inline-flex gap-2 items-center text-sm text-content-muted hover:text-brand'
        to={`/projects/${id}`}
      >
        <FiArrowLeft />
        Проект
      </Link>
      <div className='flex items-start justify-between gap-3'>
        <Title title={data.project.name} />
        <button
          type='button'
          className='ui-icon-button shrink-0'
          title='Обновить данные, сохранив черновик'
          aria-label='Обновить данные, сохранив черновик'
          onClick={refetch}
        >
          <FiRefreshCw />
        </button>
      </div>
      <nav
        aria-label='Инструменты проекта'
        className='flex gap-1 overflow-x-auto border-b border-line pb-3'
      >
        {visible.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type='button'
            className={`ui-button shrink-0 whitespace-nowrap ${current.key === key ? "bg-brand-soft text-brand" : "ui-button-ghost"}`}
            aria-pressed={current.key === key}
            onClick={() => setParams({ tab: key })}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <Panel key={`${id}:${current.key}`} data={data} />
    </div>
  );
}
