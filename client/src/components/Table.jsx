import clsx from "clsx";
import {useState} from "react";
import {FiEdit2, FiTrash2} from "react-icons/fi";
import {MdKeyboardArrowDown, MdKeyboardArrowUp, MdKeyboardDoubleArrowUp,} from "react-icons/md";
import {toast} from "sonner";
import {useTrashTastMutation} from "../redux/slices/api/taskApiSlice.js";
import {BGS, canEditTask, formatDate, isOverdue, PRIORITY_LABELS, PRIOTITYSTYELS, TASK_TYPE} from "../utils/index.js";

import {Button, ConfirmatioDialog, UserInfo} from "./index";
import {AddTask, TaskAssets, TaskColor} from "./tasks";
import {Link} from "react-router-dom";
import {useSelector} from "react-redux";

const ICONS = {
    high: <MdKeyboardDoubleArrowUp />,
    medium: <MdKeyboardArrowUp />,
    low: <MdKeyboardArrowDown />,
};

const Table = ({ tasks }) => {
    const { user } = useSelector((state) => state.auth);
    // Право зависит от конкретной задачи: автор правит свою, менеджер — любую.
    const canEditAny = (tasks || []).some((task) => canEditTask(user, task));
    const [openDialog, setOpenDialog] = useState(false);
    const [selected, setSelected] = useState(null);
    const [openEdit, setOpenEdit] = useState(false);

    const [deleteTask] = useTrashTastMutation();

    const deleteClicks = (id) => {
        setSelected(id);
        setOpenDialog(true);
    };

    const editClickHandler = (el) => {
        setSelected(el);
        setOpenEdit(true);
    };

    const deleteHandler = async () => {
        try {
            const res = await deleteTask({
                id: selected,
                isTrashed: "trash",
            }).unwrap();

            toast.success(res?.message || "Задача перемещена в корзину");
            setOpenDialog(false);
            setSelected(null);
        } catch (err) {
            console.log(err);
            toast.error(err?.data?.message || err.error);
        }
    };

    const TableHeader = () => (
        <thead className='w-full border-b border-line bg-surface-muted'>
        <tr className='w-full text-left text-xs font-medium text-content-muted'>
            <th className='px-3 py-3'>Название задачи</th>
            <th className='px-3 py-3'>Проект</th>
            <th className='px-3 py-3'>Приоритет</th>
            <th className='px-3 py-3'>Срок</th>
            <th className='px-3 py-3'>Активность</th>
            <th className='px-3 py-3'>Команда</th>
            <th className='px-3 py-3 text-right'>{canEditAny ? "Действия" : ""}</th>
        </tr>
        </thead>
    );

    const TableRow = ({ task }) => (
        <tr className='border-b border-line text-content transition last:border-0 hover:bg-surface-muted/70'>
            <td className='px-3 py-3'>
                <Link to={`/task/${task._id}`}>
                    <div className='flex items-center gap-2'>
                        <TaskColor className={TASK_TYPE[task.stage]} />
                        <p className='w-full line-clamp-2 text-sm font-medium text-content hover:text-brand'>
                            {task?.title}
                        </p>
                    </div>
                </Link>
            </td>

            <td className='px-3 py-3'>
                <span className='text-sm text-content-secondary'>
                    {task?.project?.name || "Без проекта"}
                </span>
            </td>

            <td className='px-3 py-3'>
                <div className={"flex gap-1 items-center"}>
          <span className={clsx("text-lg", PRIOTITYSTYELS[task?.priority])}>
            {ICONS[task?.priority]}
          </span>
                    <span className='line-clamp-1'>
            {PRIORITY_LABELS[task?.priority] || task?.priority}
          </span>
                </div>
            </td>

            <td className='px-3 py-3'>
        <span
            className={clsx(
                "text-sm",
                isOverdue(task) ? "font-semibold text-rose-600 dark:text-rose-300" : "text-content"
            )}
        >
          {task?.dueDate ? formatDate(task.dueDate) : "Без срока"}
            {isOverdue(task) && " · просрочено"}
        </span>
            </td>

            <td className='px-3 py-3'>
                <TaskAssets
                    activities={task?.activities?.length}
                    subTasks={task?.subTasks}
                    assets={task?.assets?.length}
                />
            </td>

            <td className='px-3 py-3'>
                <div className='flex'>
                    {task?.team?.map((m, index) => (
                        <div
                            key={m._id}
                            className={clsx(
                                "w-7 h-7 rounded-full text-white flex items-center justify-center text-sm -mr-1",
                                BGS[index % BGS?.length]
                            )}
                        >
                            <UserInfo user={m} />
                        </div>
                    ))}
                </div>
            </td>

            <td className='px-3 py-3'>
              <div className='flex justify-end gap-1'>
                {canEditTask(user, task) && (
                    <>
                        <Button
                            className='px-2 py-1 text-teal-600 hover:bg-teal-50 hover:text-teal-500 dark:text-teal-300 dark:hover:bg-teal-500/10 sm:px-2 text-sm'
                            icon={<FiEdit2 />}
                            aria-label='Редактировать задачу'
                            title='Редактировать задачу'
                            type='button'
                            onClick={() => editClickHandler(task)}
                        />

                        <Button
                            className='px-2 py-1 text-rose-600 hover:bg-rose-50 hover:text-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10 sm:px-2 text-sm'
                            icon={<FiTrash2 />}
                            aria-label='Удалить задачу'
                            title='Удалить задачу'
                            type='button'
                            onClick={() => deleteClicks(task._id)}
                        />
                    </>
                )}
              </div>
            </td>
        </tr>
    );

    // На телефоне таблица уезжала в горизонтальный скролл, поэтому там
    // показываем те же данные карточками.
    const MobileCard = ({ task }) => (
        <article className='ui-card p-4'>
            <Link to={`/task/${task._id}`}>
                <div className='flex items-start gap-2'>
                    <TaskColor className={clsx("mt-1.5 shrink-0", TASK_TYPE[task.stage])} />
                    <p className='font-medium text-content'>{task?.title}</p>
                </div>
            </Link>

            <dl className='mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm'>
                <div>
                    <dt className='text-xs text-content-muted'>Проект</dt>
                    <dd className='text-content-secondary'>
                        {task?.project?.name || "Без проекта"}
                    </dd>
                </div>
                <div>
                    <dt className='text-xs text-content-muted'>Приоритет</dt>
                    <dd className={clsx("flex items-center gap-1", PRIOTITYSTYELS[task?.priority])}>
                        {ICONS[task?.priority]}
                        {PRIORITY_LABELS[task?.priority] || task?.priority}
                    </dd>
                </div>
                <div>
                    <dt className='text-xs text-content-muted'>Срок</dt>
                    <dd className={clsx(isOverdue(task) ? "font-semibold text-rose-500" : "text-content-secondary")}>
                        {task?.dueDate ? formatDate(task.dueDate) : "не указан"}
                    </dd>
                </div>
                <div>
                    <dt className='text-xs text-content-muted'>Команда</dt>
                    <dd className='flex'>
                        {task?.team?.map((m, index) => (
                            <div
                                key={m._id}
                                className={clsx(
                                    "w-7 h-7 rounded-full text-white flex items-center justify-center text-sm -mr-1",
                                    BGS[index % BGS?.length]
                                )}
                            >
                                <UserInfo user={m} />
                            </div>
                        ))}
                    </dd>
                </div>
            </dl>

            {canEditTask(user, task) && (
                <div className='mt-3 flex justify-end gap-3 border-t border-line pt-3'>
                    <Button
                        className='px-2 py-1 text-sm text-teal-600 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10'
                        label='Редактировать'
                        onClick={() => editClickHandler(task)}
                        type='button'
                    />
                    <Button
                        className='px-2 py-1 text-sm text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'
                        label='Удалить'
                        onClick={() => deleteClicks(task._id)}
                        type='button'
                    />
                </div>
            )}
        </article>
    );

    return (
        <>
            <div className='flex flex-col gap-3 md:hidden'>
                {tasks?.map((task) => (
                    <MobileCard key={task._id} task={task} />
                ))}
            </div>

            <div className='ui-table-shell hidden md:block'>
                <div className='overflow-x-auto'>
                    <table className='w-full min-w-[850px] text-sm'>
                        <TableHeader />
                        <tbody>
                        {tasks?.map((task) => (
                            <TableRow key={task._id} task={task} />
                        ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <ConfirmatioDialog
                open={openDialog}
                setOpen={setOpenDialog}
                onClick={deleteHandler}
            />

            {canEditAny && <AddTask
                open={openEdit}
                setOpen={setOpenEdit}
                task={selected}
                key={selected?._id || "new-task"}
            />}
        </>
    );
};

export default Table;
