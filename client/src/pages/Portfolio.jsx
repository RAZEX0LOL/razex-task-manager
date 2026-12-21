import clsx from "clsx";
import {FiAlertTriangle, FiCheckCircle, FiClock, FiFolder, FiTrendingUp} from "react-icons/fi";
import {Link} from "react-router-dom";
import {EmptyState, Loading, Title} from "../components";
import {useGetPortfolioQuery} from "../redux/slices/api/projectApiSlice";

const HEALTH_LABELS = {
  healthy: "Стабилен",
  attention: "Нужно внимание",
  critical: "Критично",
};

const HEALTH_STYLES = {
  healthy: "bg-emerald-100 text-emerald-700",
  attention: "bg-amber-100 text-amber-700",
  critical: "bg-rose-100 text-rose-700",
};

const Metric = ({ icon, label, value }) => (
  <div className='ui-stat flex items-center justify-between gap-4'>
    <div>
      <p className='text-sm text-content-secondary'>{label}</p>
      <p className='text-2xl font-semibold text-content mt-2'>{value}</p>
    </div>
    <div className='flex h-10 w-10 items-center justify-center rounded-md bg-teal-600/10 text-teal-600 dark:text-teal-300'>
      {icon}
    </div>
  </div>
);

const Portfolio = () => {
  const {data, isLoading} = useGetPortfolioQuery();

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  const summary = data?.summary || {};
  const projects = data?.projects || [];

  return (
    <div className='w-full flex flex-col gap-6'>
      <div>
        <Title title='Портфель проектов' />
      </div>

      <div className='grid grid-cols-2 border-y border-line py-3 xl:grid-cols-5'>
        <Metric icon={<FiFolder />} label='Проекты' value={summary.totalProjects || 0} />
        <Metric icon={<FiCheckCircle />} label='Задачи' value={summary.totalTasks || 0} />
        <Metric icon={<FiAlertTriangle />} label='Просрочено' value={summary.overdueTasks || 0} />
        <Metric icon={<FiClock />} label='На приемке' value={summary.pendingReview || 0} />
        <Metric icon={<FiTrendingUp />} label='Доработки' value={summary.changesRequested || 0} />
      </div>

      <section className='min-w-0'>
        <div className='p-5 border-b border-line flex items-center justify-between'>
          <h2 className='ui-section-title'>Состояние проектов</h2>
          <span className='text-sm text-content-muted'>{projects.length} всего</span>
        </div>

        {projects.length ? (
          <div className='divide-y divide-line'>
            {projects.map((project) => (
              <Link
                key={project._id}
                to={
                  project.isVirtual
                    ? "/tasks?project=none"
                    : `/projects/${project._id}`
                }
                className='grid grid-cols-2 gap-4 border-b border-line py-5 transition hover:bg-surface-muted/60 lg:grid-cols-[1.8fr_1fr_0.8fr_1fr_1fr]'
              >
                <div className='min-w-0'>
                  <div className='flex items-center gap-2 text-sm text-content-muted'>
                    <FiFolder />
                    <span>
                      {project.code ||
                        (project.isVirtual ? "Вне проектов" : "Без кода")}
                    </span>
                  </div>
                  <p className='text-content font-semibold mt-1 line-clamp-1'>
                    {project.name}
                  </p>
                  <p className='text-xs text-content-muted mt-1 line-clamp-1'>
                    {project.description || "Описание не указано"}
                  </p>
                </div>

                <div>
                  <p className='text-xs text-content-muted'>Состояние</p>
                  <span
                    className={clsx(
                      "mt-2 inline-flex rounded-md px-3 py-1 text-xs font-semibold",
                      HEALTH_STYLES[project.portfolio.health]
                    )}
                  >
                    {HEALTH_LABELS[project.portfolio.health]}
                  </span>
                </div>

                <div>
                  <p className='text-xs text-content-muted'>Прогресс</p>
                  <p className='text-content mt-2'>
                    {project.metrics.completionPercent || 0}%
                  </p>
                </div>

                <div>
                  <p className='text-xs text-content-muted'>Риски</p>
                  <p className='text-content mt-2'>
                    {project.portfolio.overdueTasks} просрочено
                  </p>
                </div>

                <div>
                  <p className='text-xs text-content-muted'>Приемка</p>
                  <p className='text-content mt-2'>
                    {project.portfolio.reviewCounts.pending} / {project.portfolio.reviewCounts["changes requested"]}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            action={{ label: "К проектам", to: "/projects" }}
            className='bg-transparent'
            description='Портфель собирает здоровье, просрочки и приемку по всем активным проектам. Создайте проект, чтобы увидеть сводку.'
            icon={<FiFolder />}
            title='Активных проектов пока нет'
          />
        )}
      </section>
    </div>
  );
};

export default Portfolio;
