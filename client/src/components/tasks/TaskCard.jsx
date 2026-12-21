import clsx from "clsx";
import {useState} from "react";
import {IoMdAdd} from "react-icons/io";
import {FiArrowRight, FiCalendar, FiClock} from "react-icons/fi";
import {MdKeyboardArrowDown, MdKeyboardArrowUp, MdKeyboardDoubleArrowUp,} from "react-icons/md";
import {useSelector} from "react-redux";
import {Link} from "react-router-dom";

import {toast} from "sonner";

import {useChangeTaskStageMutation} from "../../redux/slices/api/taskApiSlice";
import {
  BGS,
  canEditTask,
  canUpdateTaskProgress,
  formatDate,
  isOverdue,
  PRIORITY_LABELS,
  PRIOTITYSTYELS,
  STAGE_LABELS,
} from "../../utils/index.js";
import UserInfo from "../UserInfo.jsx";
import {AddSubTask, TaskAssets, TaskDialog} from "./index";

const ICONS = {
  high: <MdKeyboardDoubleArrowUp />,
  medium: <MdKeyboardArrowUp />,
  low: <MdKeyboardArrowDown />,
};

const STAGE_ORDER = ["todo", "in progress", "completed"];

const TaskCard = ({ task }) => {
  const { user } = useSelector((state) => state.auth);
  const [open, setOpen] = useState(false);
  // Подзадачи добавляет тот, кто вправе править саму задачу.
  const canEdit = canEditTask(user, task);
  const canUpdateProgress = canUpdateTaskProgress(user, task);
  const [changeStage, { isLoading: isMoving }] = useChangeTaskStageMutation();

  const moveTo = async (stage) => {
    try {
      const res = await changeStage({ id: task._id, stage }).unwrap();
      toast.success(res?.message || "Этап задачи изменен");
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось изменить этап");
    }
  };

  return (
    <>
      <div className='ui-card ui-card-hover h-fit w-full p-4'>
        <div className='flex w-full justify-between gap-3'>
          <div
            className={clsx(
              "flex flex-1 items-center gap-1 text-xs font-medium",
              PRIOTITYSTYELS[task?.priority]
            )}
          >
            <span className='text-lg'>{ICONS[task?.priority]}</span>
            <span>
              {PRIORITY_LABELS[task?.priority] || task?.priority}
            </span>
          </div>
          <TaskDialog task={task} />
        </div>
        <>
          <Link to={`/task/${task._id}`}>
            <div className='mt-3 flex items-start gap-2'>
              <h3 className='line-clamp-3 text-sm font-semibold leading-6 text-content hover:text-brand'>
                {task?.title}
              </h3>
            </div>
          </Link>
          <span
            className={clsx(
              "mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs",
              isOverdue(task) ? "font-semibold text-rose-600 dark:text-rose-300" : "text-content-secondary"
            )}
          >
            <FiCalendar size={12} />{task?.dueDate ? formatDate(task.dueDate) : "Без срока"}
            {task?.estimateHours > 0 && <><FiClock size={12} />{task.estimateHours} ч</>}
            {isOverdue(task) && <span>Просрочено</span>}
          </span>
          {task?.project?.name && (
            <p className='mt-3 line-clamp-1 text-xs text-content-muted'>
              {task.project.code ? `${task.project.code} · ` : ""}
              {task.project.name}
            </p>
          )}
        </>

        <div className='my-3 w-full border-t border-line' />
        <div className='mb-2 flex items-center justify-between'>
          <TaskAssets
            activities={task?.activities?.length}
            subTasks={task?.subTasks}
            assets={task?.assets?.length}
          />

          <div className='flex flex-row-reverse pl-2'>
            {task?.team?.length > 0 &&
              task?.team?.map((m, index) => (
                <div
                  key={index}
                  className={clsx(
                    "w-7 h-7 rounded-full text-white flex items-center justify-center text-sm -mr-1",
                    BGS[index % BGS?.length]
                  )}
                >
                  <UserInfo user={m} />
                </div>
              ))}
          </div>
        </div>

        {/* subtasks */}
        {task?.subTasks?.length > 0 ? (
          <div className='border-t border-line py-3'>
            <h5 className='line-clamp-1 text-sm font-semibold text-content'>
              {task?.subTasks[0].title}
            </h5>

            <div className='mt-2 flex flex-wrap gap-2'>
              <span className='text-sm text-content-secondary'>
                {formatDate(task?.subTasks[0]?.date)}
              </span>
              <span className='rounded-md bg-teal-600/10 px-2 py-1 text-xs font-semibold text-teal-700 dark:text-teal-200'>
                {task?.subTasks[0]?.tag}
              </span>
            </div>
          </div>
        ) : null}

        {/* Перетаскивание на тач-экранах не работает, поэтому на мобильных
            даём кнопки перевода задачи между этапами. */}
        {canUpdateProgress && (
          <div className='flex flex-wrap gap-2 border-t border-line py-3 lg:hidden'>
            {STAGE_ORDER.filter((item) => item !== task.stage).map((item) => (
              <button
                className='inline-flex min-h-9 items-center gap-1.5 rounded-md bg-surface-muted px-3 py-1.5 text-xs font-medium text-content-secondary hover:bg-surface-raised disabled:opacity-50'
                disabled={isMoving}
                key={item}
                onClick={() => moveTo(item)}
                type='button'
              >
                <FiArrowRight />{STAGE_LABELS[item]}
              </button>
            ))}
          </div>
        )}

        {canEdit && <div className='w-full border-t border-line pt-2'>
          <button
            onClick={() => setOpen(true)}
            className='flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm font-semibold text-content-muted hover:bg-surface-muted hover:text-content'
            type='button'
          >
            <IoMdAdd className='text-lg' />
            <span className='text-xs'>Подзадача</span>
          </button>
        </div>}
      </div>

      {canEdit && <AddSubTask open={open} setOpen={setOpen} id={task._id} />}
    </>
  );
};

export default TaskCard;
