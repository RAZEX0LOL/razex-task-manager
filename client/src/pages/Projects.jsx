import clsx from "clsx";
import {useState} from "react";
import {FiArchive, FiEdit2, FiFileText, FiFolder, FiRefreshCcw} from "react-icons/fi";
import {IoMdAdd} from "react-icons/io";
import {useSelector} from "react-redux";
import {Link} from "react-router-dom";
import {toast} from "sonner";
import {AddProject, Button, EmptyState, Loading, Title} from "../components";
import {
  useArchiveProjectMutation,
  useGetProjectsQuery,
} from "../redux/slices/api/projectApiSlice";
import {canManageWork} from "../utils";

const STATUS_LABELS = {
  planning: "Планирование",
  active: "Активен",
  "on hold": "Пауза",
  completed: "Завершен",
  archived: "Архив",
};

const STATUS_STYLES = {
  planning: "bg-blue-100 text-blue-700",
  active: "bg-emerald-100 text-emerald-700",
  "on hold": "bg-amber-100 text-amber-700",
  completed: "bg-violet-100 text-violet-700",
  archived: "bg-gray-200 text-content-secondary",
};

const formatBudget = (value) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(value || 0);

const Projects = () => {
  const { user } = useSelector((state) => state.auth);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const { data, isLoading } = useGetProjectsQuery({ includeArchived });
  const [archiveProject, { isLoading: isArchiving }] =
    useArchiveProjectMutation();
  const canManage = canManageWork(user);

  const editProject = (project) => {
    setSelected(project);
    setOpen(true);
  };

  const createProject = () => {
    setSelected(null);
    setOpen(true);
  };

  const toggleArchive = async (project) => {
    try {
      const res = await archiveProject({
        id: project._id,
        isArchived: !project.isArchived,
      }).unwrap();
      toast.success(res?.message);
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || "Не удалось изменить статус проекта");
    }
  };

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <div className='w-full'>
      <div className='flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8'>
        <Title title='Проекты' />

        <div className='flex flex-wrap items-center gap-3'>
          <label className='flex items-center gap-2 text-sm text-content'>
            <input
              type='checkbox'
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className='w-4 h-4'
            />
            Архивные
          </label>

          {canManage && (
            <Button
              label='Создать проект'
              icon={<IoMdAdd className='text-lg' />}
              className='flex flex-row-reverse gap-1 items-center bg-blue-600 text-white rounded-md py-2 2xl:py-2.5'
              onClick={createProject}
            />
          )}
        </div>
      </div>

      <div className='grid grid-cols-1 xl:grid-cols-2 gap-5'>
        {data?.projects?.map((project) => (
          <ProjectCard
            key={project._id}
            project={project}
            canManage={canManage}
            isArchiving={isArchiving}
            onArchive={toggleArchive}
            onEdit={editProject}
          />
        ))}
      </div>

      {!data?.projects?.length && (
        <EmptyState
          action={canManage ? { label: "Создать проект", onClick: createProject } : null}
          description={
            canManage
              ? "Проект объединяет задачи, команду и клиента. С него удобно начать: дальше можно добавлять задачи и этапы."
              : "Вас пока не добавили ни в один проект. Обратитесь к руководителю."
          }
          hint={canManage ? "Дальше: добавьте участников и создайте первые задачи." : null}
          icon={<FiFolder />}
          title='Проектов пока нет'
        />
      )}

      <AddProject
        open={open}
        setOpen={setOpen}
        project={selected}
        key={selected?._id || "new-project"}
      />
    </div>
  );
};

const ProjectCard = ({
  project,
  canManage,
  isArchiving,
  onArchive,
  onEdit,
}) => {
  const metrics = project.metrics || {};
  const stages = metrics.stages || {};

  return (
    <div className='bg-surface rounded-md shadow-md p-5 flex flex-col gap-5'>
      <div className='flex items-start justify-between gap-4'>
        <div className='min-w-0'>
          <div className='flex items-center gap-2 text-content-secondary text-sm'>
            <FiFolder />
            <span>{project.code || "Без кода"}</span>
          </div>
          <h3 className='mt-1 text-xl font-semibold text-content line-clamp-2'>
            {project.name}
          </h3>
        </div>

        <span
          className={clsx(
            "shrink-0 px-3 py-1 rounded-full text-xs font-semibold",
            STATUS_STYLES[project.status]
          )}
        >
          {STATUS_LABELS[project.status] || project.status}
        </span>
      </div>

      <p className='text-sm text-content-secondary line-clamp-3 min-h-10'>
        {project.description || "Описание не указано"}
      </p>

      <div className='grid grid-cols-2 md:grid-cols-4 gap-3'>
        <Metric label='Задач' value={metrics.totalTasks || 0} />
        <Metric label='To do' value={stages.todo || 0} />
        <Metric label='В работе' value={stages["in progress"] || 0} />
        <Metric label='Готово' value={stages.completed || 0} />
      </div>

      <div>
        <div className='flex justify-between text-sm text-content-secondary mb-2'>
          <span>Прогресс</span>
          <span>{metrics.completionPercent || 0}%</span>
        </div>
        <div className='w-full h-2 bg-surface-raised rounded-full overflow-hidden'>
          <div
            className='h-full bg-emerald-500'
            style={{ width: `${metrics.completionPercent || 0}%` }}
          />
        </div>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line'>
        <div className='text-sm text-content-secondary'>
          <span className='text-content font-semibold'>
            {formatBudget(project.budget)}
          </span>
          <span className='mx-2'>·</span>
          <span>{project.members?.length || 0} участников</span>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <Link
            to={`/projects/${project._id}`}
            className='px-3 py-2 rounded-md bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500'
          >
            Открыть
          </Link>

          <Link
            to={`/projects/${project._id}/report`}
            className='p-2 text-content-secondary hover:text-emerald-400'
            title='Отчет'
          >
            <FiFileText />
          </Link>

          <Link
            to={`/tasks?project=${project._id}`}
            className='px-3 py-2 text-sm text-blue-400 hover:text-blue-300'
          >
            Задачи
          </Link>

          {canManage && (
            <>
              <button
                type='button'
                onClick={() => onEdit(project)}
                className='p-2 text-content-secondary hover:text-blue-400'
                title='Редактировать'
              >
                <FiEdit2 />
              </button>
              <button
                type='button'
                disabled={isArchiving}
                onClick={() => onArchive(project)}
                className='p-2 text-content-secondary hover:text-amber-400 disabled:opacity-60'
                title={project.isArchived ? "Восстановить" : "В архив"}
              >
                {project.isArchived ? <FiRefreshCcw /> : <FiArchive />}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const Metric = ({ label, value }) => (
  <div className='bg-surface-muted rounded p-3'>
    <p className='text-xs text-content-secondary'>{label}</p>
    <p className='text-lg font-semibold text-content'>{value}</p>
  </div>
);

export default Projects;
