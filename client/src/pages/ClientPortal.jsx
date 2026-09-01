import clsx from "clsx";
import moment from "moment";
import { useState } from "react";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiFileText,
  FiFolder,
  FiMessageSquare,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Loading, Title } from "../components";
import { useGetProjectsQuery } from "../redux/slices/api/projectApiSlice";
import {
  useGetAllTaskQuery,
  useUpdateTaskReviewMutation,
} from "../redux/slices/api/taskApiSlice";
import { formatDate } from "../utils";

const formatBudget = (value) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(value || 0);

const ReviewCard = ({ onDecision, task }) => {
  const [note, setNote] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  return (
    <article className='rounded-md border border-amber-600/40 bg-surface p-4'>
      <div className='flex flex-col gap-3 md:flex-row md:items-start md:justify-between'>
        <div className='min-w-0'>
          <Link
            className='font-semibold text-content hover:text-blue-400'
            to={`/task/${task._id}`}
          >
            {task.title}
          </Link>
          <p className='mt-1 text-sm text-content-muted'>
            {task.project?.name || "Без проекта"}
            {task.clientReview?.requestedAt
              ? ` · отправлено ${moment(task.clientReview.requestedAt).fromNow()}`
              : ""}
          </p>
          {task.clientReview?.note && (
            <p className='mt-2 rounded bg-surface-muted p-2 text-sm text-content-secondary'>
              {task.clientReview.note}
            </p>
          )}
        </div>

        <div className='flex shrink-0 flex-wrap gap-2'>
          <button
            className='rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500'
            onClick={() => onDecision(task, "approved", note)}
            type='button'
          >
            Принять
          </button>
          <button
            className='rounded-md bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500'
            onClick={() => setIsOpen((value) => !value)}
            type='button'
          >
            На доработку
          </button>
        </div>
      </div>

      {isOpen && (
        <div className='mt-3 flex flex-col gap-2'>
          <textarea
            className='w-full rounded-md border border-line bg-surface-muted p-3 text-sm text-content outline-none focus:border-rose-500'
            onChange={(event) => setNote(event.target.value)}
            placeholder='Что нужно доработать?'
            rows={3}
            value={note}
          />
          <button
            className='self-end rounded-md bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500'
            onClick={() => onDecision(task, "changes requested", note)}
            type='button'
          >
            Отправить замечания
          </button>
        </div>
      )}
    </article>
  );
};

const ClientPortal = () => {
  const { data: projectsData, isLoading: isProjectsLoading } = useGetProjectsQuery();
  const {
    data: pendingData,
    isLoading: isPendingLoading,
    refetch: refetchPending,
  } = useGetAllTaskQuery({ review: "pending", limit: 50 });
  const { data: approvedData } = useGetAllTaskQuery({ review: "approved", limit: 5 });
  const [updateReview] = useUpdateTaskReviewMutation();

  const projects = projectsData?.projects || [];
  const pending = pendingData?.tasks || [];
  const approved = approvedData?.tasks || [];

  const handleDecision = async (task, status, note) => {
    if (status === "changes requested" && !note.trim()) {
      toast.error("Опишите, что нужно доработать");
      return;
    }

    try {
      const res = await updateReview({
        id: task._id,
        data: { status, note: note.trim() },
      }).unwrap();

      toast.success(res?.message || "Решение отправлено");
      refetchPending();
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось отправить решение");
    }
  };

  if (isProjectsLoading || isPendingLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <div className='flex w-full flex-col gap-6'>
      <div>
        <Title title='Мои проекты' />
        <p className='mt-2 text-sm text-content-muted'>
          Статус работ, приемка результатов и отчеты по вашим проектам.
        </p>
      </div>

      <section>
        <div className='mb-3 flex items-center gap-2 text-content'>
          <FiAlertTriangle className='text-amber-500' />
          <h3 className='text-lg font-semibold'>
            Ожидает вашего решения
            {pending.length > 0 && (
              <span className='ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs text-white'>
                {pending.length}
              </span>
            )}
          </h3>
        </div>

        {pending.length ? (
          <div className='flex flex-col gap-3'>
            {pending.map((task) => (
              <ReviewCard key={task._id} onDecision={handleDecision} task={task} />
            ))}
          </div>
        ) : (
          <p className='rounded-md bg-surface p-6 text-sm text-content-muted'>
            Сейчас нет работ, ожидающих приемки.
          </p>
        )}
      </section>

      <section>
        <div className='mb-3 flex items-center gap-2 text-content'>
          <FiFolder />
          <h3 className='text-lg font-semibold'>Проекты</h3>
        </div>

        {projects.length ? (
          <div className='grid grid-cols-1 gap-4 xl:grid-cols-2'>
            {projects.map((project) => (
              <article className='rounded-md bg-surface p-5' key={project._id}>
                <div className='flex items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='text-sm text-content-muted'>
                      {project.code || "Без кода"}
                    </p>
                    <h4 className='mt-1 text-lg font-semibold text-content'>
                      {project.name}
                    </h4>
                  </div>
                  <span className='shrink-0 rounded-full bg-surface-muted px-3 py-1 text-xs text-content-secondary'>
                    {project.status}
                  </span>
                </div>

                <div className='mt-4'>
                  <div className='mb-1 flex justify-between text-sm text-content-secondary'>
                    <span>Готовность</span>
                    <span>{project.metrics?.completionPercent || 0}%</span>
                  </div>
                  <div className='h-2 overflow-hidden rounded-full bg-surface-muted'>
                    <div
                      className='h-full bg-emerald-500'
                      style={{ width: `${project.metrics?.completionPercent || 0}%` }}
                    />
                  </div>
                </div>

                <div className='mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-content-muted'>
                  <span>Бюджет: {formatBudget(project.budget)}</span>
                  <span>
                    Срок: {project.endDate ? formatDate(project.endDate) : "не указан"}
                  </span>
                </div>

                <div className='mt-4 flex flex-wrap gap-2'>
                  <Link
                    className='inline-flex items-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-500'
                    to={`/projects/${project._id}/report`}
                  >
                    <FiFileText />
                    Отчет
                  </Link>
                  <Link
                    className='inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-2 text-sm text-content-secondary hover:bg-surface-raised'
                    to={`/tasks?project=${project._id}`}
                  >
                    Состав работ
                  </Link>
                  <Link
                    className='inline-flex items-center gap-2 rounded-md bg-surface-muted px-3 py-2 text-sm text-content-secondary hover:bg-surface-raised'
                    to='/messages'
                  >
                    <FiMessageSquare />
                    Написать команде
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className='rounded-md bg-surface p-6 text-sm text-content-muted'>
            За вами пока не закреплен ни один проект.
          </p>
        )}
      </section>

      {approved.length > 0 && (
        <section>
          <div className='mb-3 flex items-center gap-2 text-content'>
            <FiCheckCircle className='text-emerald-500' />
            <h3 className='text-lg font-semibold'>Недавно принято</h3>
          </div>

          <div className='flex flex-col gap-2'>
            {approved.map((task) => (
              <Link
                className={clsx(
                  "flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface px-4 py-3",
                  "text-sm hover:bg-surface-raised"
                )}
                key={task._id}
                to={`/task/${task._id}`}
              >
                <span className='text-content'>{task.title}</span>
                <span className='text-content-muted'>
                  {task.clientReview?.reviewedAt
                    ? moment(task.clientReview.reviewedAt).fromNow()
                    : ""}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default ClientPortal;
