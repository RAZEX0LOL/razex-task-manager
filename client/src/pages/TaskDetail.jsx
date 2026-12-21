import clsx from "clsx";
import moment from "moment/moment";
import {useState} from "react";
import {FaBug, FaSpinner, FaTasks, FaThumbsUp, FaUser} from "react-icons/fa";
import {GrInProgress} from "react-icons/gr";
import {
  MdKeyboardArrowDown,
  MdKeyboardArrowUp,
  MdKeyboardDoubleArrowUp,
  MdOutlineDoneAll,
  MdOutlineMessage,
  MdTaskAlt,
} from "react-icons/md";
import {FiArrowLeft, FiClock, FiEdit2, FiPaperclip} from "react-icons/fi";
import {RxActivityLog} from "react-icons/rx";
import {Link, useParams} from "react-router-dom";
import {toast} from "sonner";
import {Button, Loading, Tabs} from "../components";
import {AddTask, TaskColor, TaskHistory} from "../components/tasks";
import MentionInput from "../components/tasks/MentionInput";
import {extractMentionIds} from "../utils/mentions";
import {
  useChangeSubTaskStatusMutation,
  useGetSingleTaskQuery,
  usePostTaskActivityMutation,
  useUpdateTaskReviewMutation,
} from "../redux/slices/api/taskApiSlice";
import {getAssetName, isImageAsset, resolveAssetUrl} from "../utils/uploads";
import {
  canUpdateTaskProgress,
  canEditTask,
  formatDate,
  getCompletedSubTasks,
  getInitials,
  isClient,
  isOverdue,
  PRIORITY_LABELS,
  PRIOTITYSTYELS,
  STAGE_LABELS,
  TASK_TYPE,
} from "../utils";
import {useSelector} from "react-redux";

const ICONS = {
  high: <MdKeyboardDoubleArrowUp />,
  medium: <MdKeyboardArrowUp />,
  low: <MdKeyboardArrowDown />,
};

const bgColor = {
  high: "bg-rose-50 dark:bg-rose-500/10",
  medium: "bg-amber-50 dark:bg-amber-500/10",
  normal: "bg-teal-50 dark:bg-teal-500/10",
  low: "bg-teal-50 dark:bg-teal-500/10",
};

const TABS = [
  { title: "Детали задачи", icon: <FaTasks /> },
  { title: "Активности", icon: <RxActivityLog /> },
  { title: "История изменений", icon: <FiClock /> },
];

const TASKTYPEICON = {
  commented: (
    <div className='w-10 h-10 rounded-full bg-gray-500 flex items-center justify-center text-white'>
      <MdOutlineMessage />
    </div>
  ),
  started: (
    <div className='w-10 h-10 rounded-full bg-teal-600 flex items-center justify-center text-white'>
      <FaThumbsUp size={20} />
    </div>
  ),
  assigned: (
    <div className='w-6 h-6 flex items-center justify-center rounded-full bg-gray-500 text-white'>
      <FaUser size={14} />
    </div>
  ),
  bug: (
    <div className='text-red-600'>
      <FaBug size={24} />
    </div>
  ),
  completed: (
    <div className='w-10 h-10 rounded-full bg-green-600 flex items-center justify-center text-white'>
      <MdOutlineDoneAll size={24} />
    </div>
  ),
  "in progress": (
    <div className='w-8 h-8 flex items-center justify-center rounded-full bg-teal-600 text-white'>
      <GrInProgress size={16} />
    </div>
  ),
};

const ACTIVITY_LABELS = {
  assigned: "Назначена",
  started: "Начата",
  "in progress": "В процессе",
  bug: "Ошибка",
  completed: "Завершена",
  commented: "Комментарий",
};

const act_types = [
  { label: "Начата", value: "started" },
  { label: "Завершена", value: "completed" },
  { label: "В процессе", value: "in progress" },
  { label: "Прокомментирована", value: "commented" },
  { label: "Ошибка", value: "bug" },
  { label: "Назначена", value: "assigned" },
];

const REVIEW_LABELS = {
  "not requested": "Не запрошена",
  pending: "На приемке",
  approved: "Принято клиентом",
  "changes requested": "Нужны доработки",
};

const REVIEW_STYLES = {
  "not requested": "bg-gray-100 text-content-secondary",
  pending: "bg-amber-100 text-amber-700",
  approved: "bg-emerald-100 text-emerald-700",
  "changes requested": "bg-rose-100 text-rose-700",
};

// Подсвечиваем в тексте только тех, кто реально был упомянут при отправке.
const renderWithMentions = (text = "", mentions = []) => {
  const names = (mentions || []).map((person) => person?.name).filter(Boolean);

  if (!names.length) return text;

  const pattern = new RegExp(
    `(@(?:${names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`,
    "g"
  );

  return text.split(pattern).map((part, index) =>
    names.some((name) => `@${name}` === part) ? (
      <span className='font-semibold text-teal-400' key={index}>
        {part}
      </span>
    ) : (
      part
    )
  );
};

const Activities = ({
  activity,
  canPostWorkflowActivity,
  id,
  mentionCandidates,
  refetch,
}) => {
  const availableActivityTypes = canPostWorkflowActivity
    ? act_types
    : act_types.filter((item) => item.value === "commented");
  const [selected, setSelected] = useState(
    canPostWorkflowActivity ? "started" : "commented"
  );
  const [text, setText] = useState("");

  const [postActivity, { isLoading }] = usePostTaskActivityMutation();

  const handleSubmit = async () => {
    if (!text.trim()) {
      toast.error("Введите текст активности");
      return;
    }

    try {
      const data = {
        type: selected,
        activity: text.trim(),
        mentions: extractMentionIds(text, mentionCandidates),
      };
      const res = await postActivity({
        data,
        id,
      }).unwrap();
      setText("");
      toast.success(res?.message);
      refetch();
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  const Card = ({ item }) => {
    return (
      <div className={`flex space-x-4`}>
        <div className='flex flex-col items-center flex-shrink-0'>
          <div className='w-10 h-10 flex items-center justify-center'>
            {TASKTYPEICON[item?.type]}
          </div>
          <div className='h-full flex items-center'>
            <div className='w-0.5 bg-line h-full'></div>
          </div>
        </div>

        <div className='flex flex-col gap-y-1 mb-8'>
          <p className='font-semibold'>{item?.by?.name}</p>
          <div className='text-content-muted space-x-2'>
            <span>{ACTIVITY_LABELS[item?.type] || item?.type}</span>
            <span className='text-sm'>{moment(item?.date).fromNow()}</span>
          </div>
          <div className='text-content-secondary'>
            {renderWithMentions(item?.activity, item?.mentions)}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className='ui-panel flex w-full flex-col gap-8 overflow-y-auto lg:flex-row lg:justify-between 2xl:gap-12'>
      <div className='w-full md:w-1/2'>
        <h4 className='text-content font-semibold text-lg mb-5'>Активности</h4>
        <div className='w-full space-y-0'>
          {activity?.map((item, index) => (
            <Card
              key={item?._id || index}
              item={item}
              isConnected={index < activity?.length - 1}
            />
          ))}
        </div>
      </div>

      <div className='w-full md:w-1/3'>
        <h4 className='text-content font-semibold text-lg mb-5'>
          Добавить активность
        </h4>
        <div className='w-full flex flex-wrap gap-5'>
          {availableActivityTypes.map((item) => (
            <div key={item.value} className='flex flex-wrap gap-2 items-center'>
              <input
                type='radio'
                name='activityType'
                className='w-4 h-4'
                checked={selected === item.value}
                onChange={() => setSelected(item.value)}
              />
              <p>{item.label}</p>
            </div>
          ))}
          <div className='mt-6 w-full'>
            <MentionInput
              candidates={mentionCandidates}
              onChange={setText}
              placeholder='Текст активности... Введите @, чтобы упомянуть коллегу'
              rows={8}
              value={text}
            />
            <p className='mt-1 text-xs text-content-muted'>
              Упомянутые получат уведомление.
            </p>
          </div>
          {isLoading ? (
            <Loading />
          ) : (
            <Button
              type='button'
              label='Добавить'
              onClick={handleSubmit}
              className='bg-teal-600 text-white hover:bg-teal-500'
            />
          )}
        </div>
      </div>
    </div>
  );
};

const ReviewPanel = ({ canUpdateProgress, refetch, task, user }) => {
  const [note, setNote] = useState("");
  const [updateReview, { isLoading }] = useUpdateTaskReviewMutation();
  const review = task?.clientReview || { status: "not requested" };
  const reviewStatus = review.status || "not requested";
  const canRequestReview =
    canUpdateProgress &&
    task?.stage === "completed" &&
    reviewStatus !== "pending" &&
    reviewStatus !== "approved";
  const canReviewAsClient = isClient(user) && reviewStatus === "pending";

  const submitReview = async (status) => {
    if (status === "changes requested" && !note.trim()) {
      toast.error("Опишите, что нужно доработать");
      return;
    }

    try {
      const res = await updateReview({
        id: task._id,
        data: {
          status,
          note: note.trim(),
        },
      }).unwrap();

      setNote("");
      toast.success(res?.message);
      refetch();
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  return (
    <div className='border-y border-line py-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <p className='ui-kicker'>Клиентская приемка</p>
          {task?.project?._id && (
            <Link className='inline-block mt-2 text-sm text-brand hover:underline' to={`/projects/${task.project._id}/workspace?tab=control&view=readiness`}>
              Проверить готовность к сдаче
            </Link>
          )}
          <p className='text-xs text-content-muted mt-1'>
            {review.requestedAt
              ? `Запрошена ${moment(review.requestedAt).fromNow()}`
              : "Ожидает отправки клиенту"}
          </p>
        </div>

        <span
          className={clsx(
            "px-3 py-1 rounded-full text-xs font-semibold",
            REVIEW_STYLES[reviewStatus]
          )}
        >
          {REVIEW_LABELS[reviewStatus] || reviewStatus}
        </span>
      </div>

      {review.note && (
        <div className='mt-4 border-l-2 border-line pl-3'>
          <p className='text-xs text-content-muted'>Комментарий</p>
          <p className='text-sm text-content mt-1'>{review.note}</p>
        </div>
      )}

      {review.reviewedBy?.name && (
        <p className='text-xs text-content-muted mt-3'>
          Решение: {review.reviewedBy.name}
          {review.reviewedAt ? `, ${moment(review.reviewedAt).fromNow()}` : ""}
        </p>
      )}

      {(canRequestReview || canReviewAsClient) && (
        <div className='mt-4 flex flex-col gap-3'>
          <textarea
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              canReviewAsClient
                ? "Комментарий к приемке"
                : "Комментарий для клиента"
            }
            className='ui-input min-h-24'
          />

          <div className='flex flex-wrap gap-2'>
            {canRequestReview && (
              <button
                type='button'
                disabled={isLoading}
                onClick={() => submitReview("pending")}
                className='ui-button ui-button-primary disabled:opacity-60'
              >
                Отправить на приемку
              </button>
            )}

            {canReviewAsClient && (
              <>
                <button
                  type='button'
                  disabled={isLoading}
                  onClick={() => submitReview("approved")}
                  className='ui-button bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-60'
                >
                  Подтвердить
                </button>
                <button
                  type='button'
                  disabled={isLoading}
                  onClick={() => submitReview("changes requested")}
                  className='ui-button ui-button-danger disabled:opacity-60'
                >
                  Запросить доработки
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const TaskDetail = () => {
  const [openEdit, setOpenEdit] = useState(false);
  const { id } = useParams();
  const { data, error, isLoading, refetch } = useGetSingleTaskQuery(id);
  const { user } = useSelector((state) => state.auth);
  const [subTaskAction, { isLoading: isSubmitting }] =
    useChangeSubTaskStatusMutation();

  const [selected, setSelected] = useState(0);
  const task = data?.task || [];
  const canUpdateProgress = canUpdateTaskProgress(user, task);
  // Упомянуть можно только тех, кто и так видит задачу — сервер это проверит.
  const mentionCandidates = [
    ...(task?.team || []),
    ...(task?.project?.members || []),
    ...(task?.project?.manager ? [task.project.manager] : []),
  ]
    .filter((person) => person?._id && person._id !== user?._id)
    .filter(
      (person, index, list) =>
        list.findIndex((item) => item._id === person._id) === index
    );

  const handleSubmitAction = async (el) => {
    try {
      const data = {
        id: el.id,
        subId: el.subId,
        status: !el.status,
      };
      const res = await subTaskAction({
        ...data,
      }).unwrap();

      toast.success(res?.message);
      refetch();
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  if (isLoading) {
    return <div className='py-10'>
      <Loading />
    </div>;
  }

  // Раньше при 403/404 страница просто оставалась пустой, без единого пояснения.
  if (error || !data?.task) {
    const status = error?.status;

    return (
      <div className='w-full rounded-md bg-surface p-8 text-center'>
        <p className='text-lg font-semibold text-content'>
          {status === 403
            ? "Нет доступа к этой задаче"
            : status === 404
              ? "Задача не найдена"
              : "Не удалось загрузить задачу"}
        </p>
        <p className='mt-2 text-sm text-content-secondary'>
          {error?.data?.message || "Проверьте ссылку или вернитесь к списку задач."}
        </p>
        <div className='mt-5 flex flex-wrap justify-center gap-3'>
          <button
            className='rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500'
            onClick={() => refetch()}
            type='button'
          >
            Повторить
          </button>
          <Link
            className='rounded-md bg-surface-raised px-4 py-2 text-sm font-semibold text-content hover:bg-surface-raised'
            to='/tasks'
          >
            К задачам
          </Link>
        </div>
      </div>
    );
  }

  const percentageCompleted =
    task?.subTasks?.length === 0
      ? 0
      : (getCompletedSubTasks(task?.subTasks) / task?.subTasks?.length) * 100;

  return (
    <div className='mb-4 flex w-full min-w-0 flex-col gap-5'>
      {/* task detail */}
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div className='min-w-0 flex-1'>
          <Link to={task.project?._id ? `/tasks?project=${task.project._id}` : '/tasks'} className='mb-3 inline-flex items-center gap-2 text-xs text-content-muted hover:text-brand'><FiArrowLeft />Задачи</Link>
          <h1 className='text-2xl font-semibold leading-8 text-content'>{task?.title}</h1>
        </div>
        {canEditTask(user, task) && <button type='button' className='ui-button ui-button-secondary' onClick={() => setOpenEdit(true)}><FiEdit2 />Редактировать</button>}
      </div>
      <Tabs tabs={TABS} setSelected={setSelected}>
        {selected === 0 ? (
          <>
            <div className='ui-panel flex w-full flex-col gap-7 lg:flex-row'>
              <div className='order-2 w-full min-w-0 space-y-6 lg:w-[340px] lg:shrink-0 lg:border-l lg:border-line lg:pl-7'>
                <div className='flex flex-wrap items-center gap-3'>
                  <div
                    className={clsx(
                      "flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium",
                      PRIOTITYSTYELS[task?.priority],
                      bgColor[task?.priority]
                    )}
                  >
                    <span className='text-lg'>{ICONS[task?.priority]}</span>
                    <span>
                      {PRIORITY_LABELS[task?.priority] || task?.priority} приоритет
                    </span>
                  </div>

                  <div className={clsx("flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5 text-sm font-semibold text-content-secondary")}>
                    <TaskColor className={TASK_TYPE[task?.stage]} />
                    <span>
                      {STAGE_LABELS[task?.stage] || task?.stage}
                    </span>
                  </div>
                </div>

                <div className='flex flex-wrap gap-x-6 gap-y-1 text-content-muted'>
                  <p>
                    Создана: {formatDate(task?.createdAt)}
                    {task?.createdBy?.name ? ` · ${task.createdBy.name}` : ""}
                    {task?.source === "client" ? " · заявка заказчика" : ""}
                  </p>
                  {(task?.estimateHours || task?.spentHours > 0) && (
                    <p>
                      Трудоёмкость: {task?.spentHours || 0} ч
                      {task?.estimateHours ? ` из ${task.estimateHours} ч` : ""}
                      {task?.estimateHours && task.spentHours > task.estimateHours
                        ? " · превышение"
                        : ""}
                    </p>
                  )}
                  <p className={clsx(isOverdue(task) && "font-semibold text-rose-500")}>
                    Срок: {task?.dueDate ? formatDate(task.dueDate) : "не указан"}
                    {isOverdue(task) && " · просрочено"}
                  </p>
                </div>

                {task?.project?.name && (
                  <div className='rounded-lg border border-line bg-surface-muted/40 p-4'>
                    <p className='ui-kicker'>Проект</p>
                    <p className='text-content mt-1'>
                      {task.project.code ? `${task.project.code} · ` : ""}
                      {task.project.name}
                    </p>
                  </div>
                )}

                <ReviewPanel
                  canUpdateProgress={canUpdateProgress}
                  refetch={refetch}
                  task={task}
                  user={user}
                />

                <div className='flex flex-wrap items-center gap-4 border-y border-line py-3 text-sm'>
                  <div className='space-x-2'>
                    <span className='font-semibold'>Вложения:</span>
                    <span>{task?.assets?.length}</span>
                  </div>
                  <span className='text-content-secondary'>|</span>
                  <div className='space-x-2'>
                    <span className='font-semibold'>Подзадачи:</span>
                    <span>{task?.subTasks?.length}</span>
                  </div>
                </div>

                <div className='space-y-4 py-6'>
                  <p className='ui-kicker'>Команда задачи</p>
                  <div className='space-y-3'>
                    {task?.team?.map((m, index) => (
                      <div
                        key={index + m?._id}
                        className='flex items-center gap-3 border-b border-line py-3'
                      >
                        <div
                          className={
                            "w-10 h-10 rounded-full text-white flex items-center justify-center text-sm -mr-1 bg-teal-600"
                          }
                        >
                          <span className='text-center'>
                            {getInitials(m?.name)}
                          </span>
                        </div>
                        <div>
                          <p className='font-semibold text-content'>{m?.name}</p>
                          <span className='text-content-muted'>{m?.title}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {task?.subTasks?.length > 0 && (
                  <div className='space-y-4 py-6'>
                    <div className='flex items-center gap-5'>
                      <p className='ui-kicker'>Подзадачи</p>
                      <div
                        className={`w-fit h-8 px-2 rounded-full flex items-center justify-center text-white ${
                          percentageCompleted < 50
                            ? "bg-rose-600"
                            : percentageCompleted < 80
                            ? "bg-amber-600"
                            : "bg-emerald-600"
                        }`}
                      >
                        <p>{percentageCompleted.toFixed(2)}%</p>
                      </div>
                    </div>
                    <div className='space-y-8'>
                      {task?.subTasks?.map((el, index) => (
                        <div key={index + el?._id} className='flex gap-3 rounded-lg border border-line bg-surface-muted/30 p-3'>
                          <div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-teal-100 dark:bg-teal-500/10'>
                            <MdTaskAlt className='text-teal-600' size={26} />
                          </div>

                          <div className='space-y-1'>
                            <div className='flex gap-2 items-center'>
                              <span className='text-sm text-content-muted'>
                                {formatDate(el?.date)}
                              </span>

                              <span className='px-2 py-0.5 text-center text-sm rounded-full bg-teal-100 text-teal-700 font-semibold lowercase'>
                                {el?.tag}
                              </span>

                              <span
                                className={`px-2 py-0.5 text-center text-sm rounded-full font-semibold ${
                                  el?.isCompleted
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-50 text-amber-600"
                                }`}
                              >
                                {el?.isCompleted ? "выполнено" : "в работе"}
                              </span>
                            </div>
                            <p className='text-content-secondary pb-2'>{el?.title}</p>

                            {canUpdateProgress && (
                              <button
                                disabled={isSubmitting}
                                className={`text-sm outline-none bg-surface-raised text-content p-1 rounded ${
                                  el?.isCompleted
                                    ? "hover:bg-rose-100 hover:text-rose-800"
                                    : "hover:bg-emerald-100 hover:text-emerald-800"
                                } disabled:cursor-not-allowed`}
                                onClick={() =>
                                  handleSubmitAction({
                                    status: el?.isCompleted,
                                    id: task?._id,
                                    subId: el?._id,
                                  })
                                }
                              >
                                {isSubmitting ? (
                                  <FaSpinner className='animate-spin' />
                                ) : el?.isCompleted ? (
                                  "Отметить невыполненной"
                                ) : (
                                  "Отметить выполненной"
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className='order-1 w-full min-w-0 flex-1 space-y-5'>
                {task?.description && (
                  <div className='mb-10'>
                    <p className='ui-kicker'>Описание задачи</p>
                    <div className='mt-4 w-full whitespace-pre-wrap text-sm leading-7 text-content-secondary'>
                      {task?.description}
                    </div>
                  </div>
                )}

                {task?.assets?.length > 0 && (
                  <div className='pb-10'>
                    <p className='ui-kicker'>Вложения</p>
                    <div className='w-full grid grid-cols-1 md:grid-cols-2 gap-4'>
                      {task?.assets?.map((el) =>
                        // Раньше любой файл рендерился как картинка, поэтому
                        // pdf и документы показывались битым изображением.
                        isImageAsset(el) ? (
                          <a
                            href={resolveAssetUrl(el)}
                            key={el}
                            rel='noreferrer'
                            target='_blank'
                          >
                            <img
                              alt={getAssetName(el)}
                              className='h-auto w-full cursor-pointer rounded-lg border border-line object-cover transition-all duration-300 hover:opacity-90 md:h-44 2xl:h-52'
                              src={resolveAssetUrl(el)}
                            />
                          </a>
                        ) : (
                          <a
                            className='flex items-center gap-2 rounded-md border border-line bg-surface-muted px-3 py-3 text-sm text-teal-600 hover:underline dark:text-teal-300'
                            href={resolveAssetUrl(el)}
                            key={el}
                            rel='noreferrer'
                            target='_blank'
                          >
                            <FiPaperclip className='shrink-0' />
                            <span className='truncate'>{getAssetName(el)}</span>
                          </a>
                        )
                      )}
                    </div>
                  </div>
                )}

                {task?.links?.length > 0 && (
                  <div className=''>
                    <p className='ui-kicker'>Дополнительные ссылки</p>
                    <div className='w-full flex flex-col gap-4'>
                      {task?.links?.map((el, index) => (
                        <a
                          key={index}
                          href={el}
                          target='_blank'
                          rel='noreferrer'
                          className='text-teal-600 hover:underline'
                        >
                          {el}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : selected === 1 ? (
          <Activities
            activity={task?.activities}
            canPostWorkflowActivity={canUpdateProgress}
            mentionCandidates={mentionCandidates}
            refetch={refetch}
            id={id}
          />
        ) : (
          <TaskHistory id={id} />
        )}
      </Tabs>
      {openEdit && <AddTask open={openEdit} setOpen={setOpenEdit} task={task} onCreated={refetch} />}
    </div>
  );
};

export default TaskDetail;
