import {Menu, Transition} from "@headlessui/react";
import clsx from "clsx";
import {Fragment, useState} from "react";
import {AiTwotoneFolderOpen} from "react-icons/ai";
import {BsThreeDots} from "react-icons/bs";
import {FaExchangeAlt} from "react-icons/fa";
import {HiDuplicate} from "react-icons/hi";
import {MdAdd, MdOutlineEdit} from "react-icons/md";
import {RiDeleteBin6Line} from "react-icons/ri";
import {useNavigate} from "react-router-dom";
import {toast} from "sonner";
import {
  useChangeTaskStageMutation,
  useDuplicateTaskMutation,
  useTrashTastMutation,
} from "../../redux/slices/api/taskApiSlice";
import ConfirmatioDialog from "../ConfirmationDialog";
import AddSubTask from "./AddSubTask";
import AddTask from "./AddTask";
import TaskColor from "./TaskColor";
import {useSelector} from "react-redux";
import {canEditTask, canManageWork, canUpdateTaskProgress} from "../../utils";

const CustomTransition = ({ children }) => (
  <Transition
    as={Fragment}
    enter='transition ease-out duration-100'
    enterFrom='transform opacity-0 scale-95'
    enterTo='transform opacity-100 scale-100'
    leave='transition ease-in duration-75'
    leaveFrom='transform opacity-100 scale-100'
    leaveTo='transform opacity-0 scale-95'
  >
    {children}
  </Transition>
);

const ChangeTaskActions = ({ _id, stage }) => {
  const [changeStage] = useChangeTaskStageMutation();

  const changeHanlder = async (val) => {
    try {
      const data = {
        id: _id,
        stage: val,
      };
      const res = await changeStage(data).unwrap();

      toast.success(res?.message || "Этап задачи изменен");
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  const items = [
    {
      label: "К выполнению",
      stage: "todo",
      icon: <TaskColor className='bg-teal-600' />,
      onClick: () => changeHanlder("todo"),
    },
    {
      label: "В работе",
      stage: "in progress",
      icon: <TaskColor className='bg-yellow-600' />,
      onClick: () => changeHanlder("in progress"),
    },
    {
      label: "Выполнено",
      stage: "completed",
      icon: <TaskColor className='bg-green-600' />,
      onClick: () => changeHanlder("completed"),
    },
  ];

  return (
    <>
      <Menu as='div' className='relative inline-block text-left'>
        <Menu.Button
          className={clsx(
            "inline-flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-content-secondary hover:bg-surface-muted hover:text-content"
          )}
        >
          <FaExchangeAlt />
          <span>Изменить статус</span>
        </Menu.Button>

        <CustomTransition>
          <Menu.Items className='absolute left-0 z-30 mt-2 w-44 overflow-hidden rounded-lg border border-line bg-surface p-2 shadow-2xl focus:outline-none'>
            <div className='px-1 py-1 space-y-2'>
              {items.map((el) => (
                <Menu.Item key={el.label} disabled={stage === el.stage}>
                  {({ active }) => (
                    <button
                      disabled={stage === el.stage}
                      onClick={el?.onClick}
                      className={clsx(
                        active ? "bg-surface-muted text-content" : "text-content",
                        "group flex gap-2 w-full items-center rounded-md px-2 py-2 text-sm disabled:opacity-50"
                      )}
                    >
                      {el.icon}
                      {el.label}
                    </button>
                  )}
                </Menu.Item>
              ))}
            </div>
          </Menu.Items>
        </CustomTransition>
      </Menu>
    </>
  );
};

export default function TaskDialog({ task }) {
  const { user } = useSelector((state) => state.auth);
  const canManage = canManageWork(user);
  // Автор правит свою задачу сам, даже если он не менеджер.
  const canEdit = canEditTask(user, task);
  const canUpdateProgress = canUpdateTaskProgress(user, task);
  const [open, setOpen] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);

  const navigate = useNavigate();

  const [deleteTask] = useTrashTastMutation();
  const [duplicateTask] = useDuplicateTaskMutation();

  const deleteClicks = () => {
    setOpenDialog(true);
  };

  const deleteHandler = async () => {
    try {
      const res = await deleteTask({
        id: task._id,
        isTrashed: "trash",
      }).unwrap();

      toast.success(res?.message || "Задача перемещена в корзину");
      setOpenDialog(false);
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  const duplicateHanlder = async () => {
    try {
      const res = await duplicateTask(task._id).unwrap();

      toast.success(res?.message || "Задача продублирована");
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  const items = [
    {
      label: "Открыть задачу",
      icon: <AiTwotoneFolderOpen className='mr-2 h-5 w-5' aria-hidden='true' />,
      onClick: () => navigate(`/task/${task._id}`),
    },
    {
      label: "Редактировать",
      icon: <MdOutlineEdit className='mr-2 h-5 w-5' aria-hidden='true' />,
      onClick: () => setOpenEdit(true),
      requiresEdit: true,
    },
    {
      label: "Добавить подзадачу",
      icon: <MdAdd className='mr-2 h-5 w-5' aria-hidden='true' />,
      onClick: () => setOpen(true),
      requiresEdit: true,
    },
    {
      label: "Дублировать",
      icon: <HiDuplicate className='mr-2 h-5 w-5' aria-hidden='true' />,
      onClick: () => duplicateHanlder(),
      requiresManage: true,
    },
  ];
  const visibleItems = items.filter(
    (item) =>
      (!item.requiresManage || canManage) && (!item.requiresEdit || canEdit)
  );

  return (
    <>
      <div className=''>
        <Menu as='div' className='relative inline-block text-left'>
          <Menu.Button aria-label='Действия с задачей' title='Действия с задачей' className='ui-icon-button'>
            <BsThreeDots />
          </Menu.Button>

          <CustomTransition>
            <Menu.Items className='absolute right-0 z-30 mt-2 w-56 origin-top-right rounded-lg border border-line bg-surface p-2 shadow-panel focus:outline-none'>
              <div className='space-y-1'>
                {visibleItems.map((el) => (
                  <Menu.Item key={el.label}>
                    {({ active }) => (
                      <button
                        onClick={el?.onClick}
                        className={`${
                          active ? "bg-surface-muted text-content" : "text-content-secondary"
                        } group flex w-full items-center rounded-md px-2 py-2 text-sm`}
                      >
                        {el.icon}
                        {el.label}
                      </button>
                    )}
                  </Menu.Item>
                ))}
              </div>

              {canUpdateProgress && (
                <div className='border-t border-line px-1 py-1'>
                  <Menu.Item>
                    <ChangeTaskActions id={task._id} {...task} />
                  </Menu.Item>
                </div>
              )}

              {canEdit && <div className='border-t border-line px-1 py-1'>
                <Menu.Item>
                  {({ active }) => (
                    <button
                      onClick={() => deleteClicks()}
                      className={`${
                        active ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" : "text-rose-600 dark:text-rose-300"
                      } group flex w-full items-center rounded-md px-2 py-2 text-sm`}
                    >
                      <RiDeleteBin6Line
                        className='mr-2 h-5 w-5 text-red-600'
                        aria-hidden='true'
                      />
                      В корзину
                    </button>
                  )}
                </Menu.Item>
              </div>}
            </Menu.Items>
          </CustomTransition>
        </Menu>
      </div>

      {canEdit && <AddTask
        open={openEdit}
        setOpen={setOpenEdit}
        task={task}
        key={task._id}
      />}
      {canEdit && <AddSubTask open={open} setOpen={setOpen} id={task._id} />}
      <ConfirmatioDialog
        open={openDialog}
        setOpen={setOpenDialog}
        onClick={deleteHandler}
      />
    </>
  );
}
