import clsx from "clsx";
import {useState} from "react";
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
        <thead className='w-full border-b border-line'>
        <tr className='w-full text-content text-left'>
            <th className='py-2'>Название задачи</th>
            <th className='py-2'>Проект</th>
            <th className='py-2'>Приоритет</th>
            <th className='py-2 line-clamp-1'>Дедлайн</th>
            <th className='py-2'>Активы</th>
            <th className='py-2'>Команда</th>
            <th className='py-2 text-right'>{canEditAny ? "Действия" : ""}</th>
        </tr>
        </thead>
    );

    const TableRow = ({ task }) => (
        <tr className='border-b border-line text-content hover:bg-surface-muted'>
            <td className='py-2'>
                <Link to={`/task/${task._id}`}>
                    <div className='flex items-center gap-2'>
                        <TaskColor className={TASK_TYPE[task.stage]} />
                        <p className='w-full line-clamp-2 text-base text-content'>
                            {task?.title}
                        </p>
                    </div>
                </Link>
            </td>

            <td className='py-2'>
                <span className='text-sm text-content-secondary'>
                    {task?.project?.name || "Без проекта"}
                </span>
            </td>

            <td className='py-2'>
                <div className={"flex gap-1 items-center"}>
          <span className={clsx("text-lg", PRIOTITYSTYELS[task?.priority])}>
            {ICONS[task?.priority]}
          </span>
                    <span className='line-clamp-1'>
            {PRIORITY_LABELS[task?.priority] || task?.priority} приоритет
          </span>
                </div>
            </td>

            <td className='py-2'>
        <span
            className={clsx(
                "text-sm",
                isOverdue(task) ? "font-semibold text-rose-400" : "text-content"
            )}
        >
          {formatDate(task?.dueDate)}
            {isOverdue(task) && " · просрочено"}
        </span>
            </td>

            <td className='py-2'>
                <TaskAssets
                    activities={task?.activities?.length}
                    subTasks={task?.subTasks}
                    assets={task?.assets?.length}
                />
            </td>

            <td className='py-2'>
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

            <td className='py-2 flex gap-2 md:gap-4 justify-end'>
                {canEditTask(user, task) && (
                    <>
                        <Button
                            className='text-blue-600 hover:text-blue-500 sm:px-0 text-sm md:text-base'
                            label='Редактировать'
                            type='button'
                            onClick={() => editClickHandler(task)}
                        />

                        <Button
                            className='text-red-700 hover:text-red-500 sm:px-0 text-sm md:text-base'
                            label='Удалить'
                            type='button'
                            onClick={() => deleteClicks(task._id)}
                        />
                    </>
                )}
            </td>
        </tr>
    );

    // На телефоне таблица уезжала в горизонтальный скролл, поэтому там
    // показываем те же данные карточками.
    const MobileCard = ({ task }) => (
        <article className='rounded-md bg-surface p-4 shadow-sm'>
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
                <div className='mt-3 flex justify-end gap-4 border-t border-line pt-3'>
                    <Button
                        className='text-blue-500 text-sm sm:px-0'
                        label='Редактировать'
                        onClick={() => editClickHandler(task)}
                        type='button'
                    />
                    <Button
                        className='text-rose-500 text-sm sm:px-0'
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

            <div className='hidden bg-surface px-2 md:block md:px-4 pt-4 pb-9 shadow-md rounded'>
                <div className='overflow-x-auto'>
                    <table className='w-full'>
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
