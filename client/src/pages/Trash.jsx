import clsx from "clsx";
import {useState} from "react";
import {
  MdDelete,
  MdKeyboardArrowDown,
  MdKeyboardArrowUp,
  MdKeyboardDoubleArrowUp,
  MdOutlineRestore,
} from "react-icons/md";
import {toast} from "sonner";
import {Button, ConfirmatioDialog, Loading, Title,} from "../components";
import {TaskColor} from "../components/tasks";
import {useDeleteRestoreTastMutation, useGetAllTaskQuery,} from "../redux/slices/api/taskApiSlice";
import {formatDate, PRIORITY_LABELS, PRIOTITYSTYELS, STAGE_LABELS, TASK_TYPE} from "../utils/index";
import {useSearchParams} from "react-router-dom";

const ICONS = {
  high: <MdKeyboardDoubleArrowUp />,
  medium: <MdKeyboardArrowUp />,
  low: <MdKeyboardArrowDown />,
};

const Trash = () => {
  const [openDialog, setOpenDialog] = useState(false);
  const [msg, setMsg] = useState(null);
  const [type, setType] = useState("delete");
  const [selected, setSelected] = useState("");
  const [searchParams] = useSearchParams();
  const searchTerm = searchParams.get("search") || "";

  const { data, isLoading, refetch } = useGetAllTaskQuery({
    strQuery: "",
    isTrashed: "true",
    search: searchTerm,
  });
  const [deleteRestoreTask] = useDeleteRestoreTastMutation();

  const deleteAllClick = () => {
    setType("deleteAll");
    setMsg("Вы уверены, что хотите безвозвратно удалить все задачи?");
    setOpenDialog(true);
  };

  const restoreAllClick = () => {
    setType("restoreAll");
    setMsg("Вы хотите восстановить все задачи из корзины?");
    setOpenDialog(true);
  };

  const deleteClick = (id) => {
    setType("delete");
    setSelected(id);
    setMsg("Вы уверены, что хотите безвозвратно удалить эту задачу?");
    setOpenDialog(true);
  };

  const restoreClick = (id) => {
    setSelected(id);
    setType("restore");
    setMsg("Вы хотите восстановить выбранную задачу?");
    setOpenDialog(true);
  };

  const deleteRestoreHandler = async () => {
    try {
      let res = null;

      switch (type) {
        case "delete":
          res = await deleteRestoreTask({
            id: selected,
            actionType: "delete",
          }).unwrap();
          break;
        case "deleteAll":
          res = await deleteRestoreTask({
            id: "",
            actionType: "deleteAll",
          }).unwrap();
          break;
        case "restore":
          res = await deleteRestoreTask({
            id: selected,
            actionType: "restore",
          }).unwrap();
          break;
        case "restoreAll":
          res = await deleteRestoreTask({
            id: "",
            actionType: "restoreAll",
          }).unwrap();
          break;
      }

      toast.success(res?.message);

      setTimeout(() => {
        setOpenDialog(false);
        refetch();
      }, 500);
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || err.error);
    }
  };

  const TableHeader = () => (
      <thead className='border-b border-line'>
      <tr className='text-content text-left'>
        <th className='py-2'>Название задачи</th>
        <th className='py-2'>Приоритет</th>
        <th className='py-2'>Этап</th>
        <th className='py-2 line-clamp-1'>Дедлайн</th>
        <th className='py-2 text-right'>Действия</th>
      </tr>
      </thead>
  );

  const TableRow = ({ item }) => (
      <tr className='border-b border-line text-content-secondary hover:bg-surface-muted'>
        <td className='py-2'>
          <div className='flex items-center gap-2'>
            <TaskColor className={TASK_TYPE[item.stage]} />
            <p className='w-full line-clamp-2 text-base text-content'>
              {item?.title}
            </p>
          </div>
        </td>

        <td className='py-2 capitalize'>
          <div className={"flex gap-1 items-center"}>
          <span className={clsx("text-lg", PRIOTITYSTYELS[item?.priority])}>
            {ICONS[item?.priority]}
          </span>
            <span className=''>{PRIORITY_LABELS[item?.priority] || item?.priority}</span>
          </div>
        </td>

        <td className='py-2 text-center md:text-start'>
          {STAGE_LABELS[item?.stage] || item?.stage}
        </td>
        <td className='py-2 text-sm'>{formatDate(item?.date)}</td>

        <td className='py-2 flex gap-1 justify-end'>
          <Button
              icon={<MdOutlineRestore className='text-xl text-content-muted' />}
              onClick={() => restoreClick(item._id)}
          />
          <Button
              icon={<MdDelete className='text-xl text-red-600' />}
              onClick={() => deleteClick(item._id)}
          />
        </td>
      </tr>
  );

  return isLoading ? (
      <div className='py-10'>
        <Loading />
      </div>
  ) : (
      <>
        <div className='w-full md:px-1 px-0 mb-6'>
          <div className='flex items-center justify-between mb-8'>
            <Title title='Удалённые задачи' />

            {data?.tasks?.length > 0 && (
                <div className='flex gap-2 md:gap-4 items-center'>
                  <Button
                      label='Восстановить всё'
                      icon={<MdOutlineRestore className='text-lg hidden md:flex' />}
                      className='flex flex-row-reverse gap-1 items-center text-content text-sm md:text-base rounded-md 2xl:py-2.5'
                      onClick={() => restoreAllClick()}
                  />
                  <Button
                      label='Удалить всё'
                      icon={<MdDelete className='text-lg hidden md:flex' />}
                      className='flex flex-row-reverse gap-1 items-center text-red-600 text-sm md:text-base rounded-md 2xl:py-2.5'
                      onClick={() => deleteAllClick()}
                  />
                </div>
            )}
          </div>
          {data?.tasks?.length > 0 ? (
              <>
                {/* Мобильный список: таблица из пяти колонок сюда не влезает. */}
                <div className='flex flex-col gap-3 md:hidden'>
                  {data?.tasks?.map((item) => (
                      <article className='rounded-md bg-surface p-4' key={item._id}>
                        <div className='flex items-start gap-2'>
                          <TaskColor className={clsx("mt-1.5 shrink-0", TASK_TYPE[item.stage])} />
                          <p className='font-medium text-content'>{item?.title}</p>
                        </div>

                        <p className='mt-2 text-sm text-content-muted'>
                          {STAGE_LABELS[item?.stage] || item?.stage} ·{" "}
                          {PRIORITY_LABELS[item?.priority] || item?.priority} ·{" "}
                          {item?.dueDate ? formatDate(item.dueDate) : "без срока"}
                        </p>

                        <div className='mt-3 flex justify-end gap-2 border-t border-line pt-3'>
                          <Button
                              icon={<MdOutlineRestore className='text-xl text-content-secondary' />}
                              onClick={() => restoreClick(item._id)}
                          />
                          <Button
                              icon={<MdDelete className='text-xl text-red-600' />}
                              onClick={() => deleteClick(item._id)}
                          />
                        </div>
                      </article>
                  ))}
                </div>

                <div className='hidden bg-surface px-2 md:block md:px-6 py-4 shadow-md rounded'>
                  <div className='overflow-x-auto'>
                    <table className='w-full mb-5'>
                      <TableHeader />
                      <tbody>
                      {data?.tasks?.map((tk) => (
                          <TableRow key={tk._id} item={tk} />
                      ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
          ) : (
              <div className='w-full flex justify-center py-10'>
                <p className='text-lg text-content'>Нет удалённых задач</p>
              </div>
          )}
        </div>
        <ConfirmatioDialog
            open={openDialog}
            setOpen={setOpenDialog}
            msg={msg}
            setMsg={setMsg}
            type={type}
            setType={setType}
            onClick={() => deleteRestoreHandler()}
        />
      </>
  );
};

export default Trash;
