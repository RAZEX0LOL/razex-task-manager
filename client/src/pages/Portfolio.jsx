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
  <div className='bg-surface rounded-md p-5 flex items-center justify-between gap-4'>
    <div>
      <p className='text-sm text-content-secondary'>{label}</p>
      <p className='text-2xl font-semibold text-content mt-2'>{value}</p>
    </div>
    <div className='w-10 h-10 rounded-full bg-blue-600/20 text-blue-300 flex items-center justify-center'>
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
      <Title title='Портфель проектов' />

      <div className='grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4'>
        <Metric icon={<FiFolder />} label='Проекты' value={summary.totalProjects || 0} />
        <Metric icon={<FiCheckCircle />} label='Задачи' value={summary.totalTasks || 0} />
        <Metric icon={<FiAlertTriangle />} label='Просрочено' value={summary.overdueTasks || 0} />
        <Metric icon={<FiClock />} label='На приемке' value={summary.pendingReview || 0} />
        <Metric icon={<FiTrendingUp />} label='Доработки' value={summary.changesRequested || 0} />
      </div>

      <section className='bg-surface rounded-md overflow-hidden'>
        <div className='p-5 border-b border-line flex items-center justify-between'>
          <h3 className='text-lg font-semibold text-content'>Состояние проектов</h3>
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
                className='grid grid-cols-1 xl:grid-cols-[1.3fr_0.8fr_0.8fr_0.8fr_0.8fr] gap-3 p-5 hover:bg-surface-muted/40'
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
                  <p className='text-xs text-content-muted'>Здоровье</p>
                  <span
                    className={clsx(
                      "mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold",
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
