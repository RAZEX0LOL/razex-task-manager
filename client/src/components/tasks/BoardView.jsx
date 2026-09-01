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
      <div className='w-full py-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 2xl:gap-6'>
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
    <div className='mt-4 grid grid-cols-1 gap-4 md:grid-cols-3'>
      {STAGES.map((stage) => {
        const stageTasks = tasks?.filter((task) => task.stage === stage.key) || [];
        const isTarget = dropTarget === stage.key;

        return (
          <section
            className={clsx(
              "flex flex-col gap-3 rounded-md p-2 transition-colors",
              isTarget ? "bg-blue-950/40 ring-2 ring-blue-600" : "bg-transparent"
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
            <header className='flex items-center justify-between gap-2 px-1'>
              <div className='flex items-center gap-2'>
                <span className={clsx("h-3 w-3 rounded-full", TASK_TYPE[stage.key])} />
                <h4 className='font-semibold text-content'>{stage.title}</h4>
              </div>
              <span className='rounded-full bg-surface-raised px-2 py-0.5 text-xs text-content-secondary'>
                {stageTasks.length}
              </span>
            </header>

            <div className='flex flex-col gap-4'>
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
                <p className='rounded-md border border-dashed border-line p-6 text-center text-sm text-content-muted'>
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
