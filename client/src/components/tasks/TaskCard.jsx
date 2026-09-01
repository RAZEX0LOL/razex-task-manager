import clsx from "clsx";
import {useState} from "react";
import {IoMdAdd} from "react-icons/io";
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
  TASK_TYPE,
} from "../../utils/index.js";
import UserInfo from "../UserInfo.jsx";
import {AddSubTask, TaskAssets, TaskColor, TaskDialog} from "./index";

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
      <div className='w-full h-fit bg-surface shadow-md p-4 rounded'>
        <div className='w-full flex justify-between'>
          <div
            className={clsx(
              "flex flex-1 gap-1 items-center text-sm font-medium",
              PRIOTITYSTYELS[task?.priority]
            )}
          >
            <span className='text-lg'>{ICONS[task?.priority]}</span>
            <span className='uppercase'>
              {PRIORITY_LABELS[task?.priority] || task?.priority} приоритет
            </span>
          </div>
          <TaskDialog task={task} />
        </div>
        <>
          <Link to={`/task/${task._id}`}>
            <div className='flex items-center gap-2'>
              <TaskColor className={TASK_TYPE[task.stage]} />
              <h4 className='line-clamp-1 text-base font-medium text-content'>
                {task?.title}
              </h4>
            </div>
          </Link>
          <span
            className={clsx(
              "text-sm",
              isOverdue(task) ? "font-semibold text-rose-400" : "text-content"
            )}
          >
            {task?.dueDate ? `Срок: ${formatDate(task.dueDate)}` : "Без срока"}
            {task?.estimateHours ? ` · ${task.estimateHours} ч` : ""}
            {isOverdue(task) && " · просрочено"}
          </span>
          {task?.project?.name && (
            <p className='text-xs text-blue-300 mt-1 line-clamp-1'>
              {task.project.code ? `${task.project.code} · ` : ""}
              {task.project.name}
            </p>
          )}
        </>

        <div className='w-full border-t border-line my-2' />
        <div className='flex items-center justify-between mb-2'>
          <TaskAssets
            activities={task?.activities?.length}
            subTasks={task?.subTasks}
            assets={task?.assets?.length}
          />

          <div className='flex flex-row-reverse'>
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
          <div className='py-4 border-t border-line'>
            <h5 className='text-base line-clamp-1 text-content'>
              {task?.subTasks[0].title}
            </h5>

            <div className='p-4 space-x-8'>
              <span className='text-sm text-content-secondary'>
                {formatDate(task?.subTasks[0]?.date)}
              </span>
              <span className='bg-blue-600/10 px-3 py-1 rounded-full text-blue-700 font-medium'>
                {task?.subTasks[0]?.tag}
              </span>
            </div>
          </div>
        ) : (
          <div>
            <div className='py-4 border-t border-line'>
              <span className='text-content-muted'>Нет подзадач</span>
            </div>
          </div>
        )}

        {/* Перетаскивание на тач-экранах не работает, поэтому на мобильных
            даём кнопки перевода задачи между этапами. */}
        {canUpdateProgress && (
          <div className='flex flex-wrap gap-2 border-t border-line py-3 md:hidden'>
            {STAGE_ORDER.filter((item) => item !== task.stage).map((item) => (
              <button
                className='rounded-full bg-surface-muted px-3 py-1 text-xs text-content-secondary hover:bg-surface-raised disabled:opacity-50'
                disabled={isMoving}
                key={item}
                onClick={() => moveTo(item)}
                type='button'
              >
                → {STAGE_LABELS[item]}
              </button>
            ))}
          </div>
        )}

        {canEdit && <div className='w-full pb-2'>
          <button
            onClick={() => setOpen(true)}
            className='w-full flex gap-4 items-center text-sm text-content-muted font-semibold'
          >
            <IoMdAdd className='text-lg' />
            <span>Добавить подзадачу</span>
          </button>
        </div>}
      </div>

      {canEdit && <AddSubTask open={open} setOpen={setOpen} id={task._id} />}
    </>
  );
};

export default TaskCard;
