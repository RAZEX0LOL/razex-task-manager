import clsx from "clsx";
import { useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { useChangeTaskStageMutation } from "../../redux/slices/api/taskApiSlice";
import { canUpdateTaskProgress, TASK_TYPE } from "../../utils";
import TaskCard from "./TaskCard";

const STAGES = [
  { key: "todo", title: "К выполнению" },
  { key: "in progress", title: "В работе" },
  { key: "completed", title: "Выполнено" },
];

const BoardView = ({ tasks, status }) => {
  const { user } = useSelector((state) => state.auth);
  const [changeStage] = useChangeTaskStageMutation();
  const [draggedTask, setDraggedTask] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);

  // Фильтр по статусу задан извне - показываем плоскую сетку без колонок.
  if (status) {
    return (
      <div className='grid w-full grid-cols-1 gap-4 py-4 sm:grid-cols-2 lg:grid-cols-3 2xl:gap-6'>
        {tasks?.map((task) => (
          <TaskCard key={task._id} task={task} />
        ))}
      </div>
    );
  }

  const moveTask = async (task, stage) => {
    if (!task || task.stage === stage) return;

    try {
      const res = await changeStage({ id: task._id, stage }).unwrap();
      toast.success(res?.message || "Этап задачи изменен");
    } catch (err) {
      toast.error(err?.data?.message || "Не удалось изменить этап задачи");
    }
  };

  const handleDrop = (event, stage) => {
    event.preventDefault();
    setDropTarget(null);

    const task = draggedTask;
    setDraggedTask(null);

    if (task) moveTask(task, stage);
  };

  return (
    <div className='mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3'>
      {STAGES.map((stage) => {
        const stageTasks = tasks?.filter((task) => task.stage === stage.key) || [];
        const isTarget = dropTarget === stage.key;

        return (
          <section
            className={clsx(
              "flex min-w-0 flex-col gap-3 border-t-2 border-line pt-3 transition-colors lg:min-h-[360px]",
              isTarget ? "border-teal-500 bg-teal-50 ring-4 ring-teal-500/10 dark:bg-teal-500/10" : ""
            )}
            key={stage.key}
            onDragLeave={() => setDropTarget((current) => (current === stage.key ? null : current))}
            onDragOver={(event) => {
              if (!draggedTask) return;
              // Без preventDefault браузер не считает область зоной сброса.
              event.preventDefault();
              setDropTarget(stage.key);
            }}
            onDrop={(event) => handleDrop(event, stage.key)}
          >
            <header className='flex min-h-8 items-center justify-between gap-2 pb-2'>
              <div className='flex items-center gap-2'>
                <span className={clsx("h-3 w-3 rounded-full", TASK_TYPE[stage.key])} />
                <h2 className='text-sm font-semibold text-content'>{stage.title}</h2>
              </div>
              <span className='rounded-md bg-surface px-2 py-1 text-xs font-semibold text-content-secondary'>
                {stageTasks.length}
              </span>
            </header>

            <div className='flex flex-col gap-3'>
              {stageTasks.length ? (
                stageTasks.map((task) => {
                  const canDrag = canUpdateTaskProgress(user, task);

                  return (
                    <div
                      className={clsx(
                        canDrag && "cursor-grab active:cursor-grabbing",
                        draggedTask?._id === task._id && "opacity-50"
                      )}
                      draggable={canDrag}
                      key={task._id}
                      onDragEnd={() => {
                        setDraggedTask(null);
                        setDropTarget(null);
                      }}
                      onDragStart={() => setDraggedTask(task)}
                    >
                      <TaskCard task={task} />
                    </div>
                  );
                })
              ) : (
                <p className='rounded-md border border-dashed border-line bg-surface/70 p-6 text-center text-sm text-content-muted'>
                  {isTarget ? "Отпустите, чтобы перенести" : "Задач нет"}
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};

export default BoardView;
