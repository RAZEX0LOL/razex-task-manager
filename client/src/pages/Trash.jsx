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
import {Button, ConfirmatioDialog, EmptyState, Loading, Title,} from "../components";
import {TaskColor} from "../components/tasks";
import {useDeleteRestoreTastMutation, useGetAllTaskQuery,} from "../redux/slices/api/taskApiSlice";
import {formatDate, PRIORITY_LABELS, PRIOTITYSTYELS, STAGE_LABELS, TASK_TYPE} from "../utils/index";
import {useSearchParams} from "react-router-dom";
import SearchField from "../components/SearchField";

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
      <thead className='border-b border-line bg-surface-muted'>
      <tr className='text-left text-xs font-semibold uppercase tracking-normal text-content-muted'>
        <th className='px-3 py-3'>Название задачи</th>
        <th className='px-3 py-3'>Приоритет</th>
        <th className='px-3 py-3'>Этап</th>
        <th className='px-3 py-3 line-clamp-1'>Дедлайн</th>
        <th className='px-3 py-3 text-right'>Действия</th>
      </tr>
      </thead>
  );

  const TableRow = ({ item }) => (
      <tr className='border-b border-line text-content-secondary last:border-0 hover:bg-surface-muted/70'>
        <td className='px-3 py-3'>
          <div className='flex items-center gap-2'>
            <TaskColor className={TASK_TYPE[item.stage]} />
            <p className='w-full line-clamp-2 text-base text-content'>
              {item?.title}
            </p>
          </div>
        </td>

        <td className='px-3 py-3 capitalize'>
          <div className={"flex gap-1 items-center"}>
          <span className={clsx("text-lg", PRIOTITYSTYELS[item?.priority])}>
            {ICONS[item?.priority]}
          </span>
            <span className=''>{PRIORITY_LABELS[item?.priority] || item?.priority}</span>
          </div>
        </td>

        <td className='px-3 py-3 text-center md:text-start'>
          {STAGE_LABELS[item?.stage] || item?.stage}
        </td>
        <td className='px-3 py-3 text-sm'>{item?.dueDate ? formatDate(item.dueDate) : "без срока"}</td>

        <td className='flex justify-end gap-1 px-3 py-3'>
          <Button
              className='h-9 w-9 p-0 text-content-muted hover:bg-surface-muted hover:text-emerald-600'
              icon={<MdOutlineRestore className='text-xl' />}
              title='Восстановить задачу'
              aria-label='Восстановить задачу'
              onClick={() => restoreClick(item._id)}
          />
          <Button
              className='h-9 w-9 p-0 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'
              icon={<MdDelete className='text-xl' />}
              title='Удалить навсегда'
              aria-label='Удалить навсегда'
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
        <div className='mb-6 flex w-full flex-col gap-6 px-0 md:px-1'>
          <div className='flex flex-col justify-between gap-4 md:flex-row md:items-start'>
            <div>
              <Title title='Удалённые задачи' />
            </div>

            {data?.tasks?.length > 0 && (
                <div className='flex gap-2 md:gap-4 items-center'>
                  <Button
                      label='Восстановить всё'
                      icon={<MdOutlineRestore className='text-lg hidden md:flex' />}
                      className='ui-button-secondary flex-row-reverse'
                      onClick={() => restoreAllClick()}
                  />
                  <Button
                      label='Удалить всё'
                      icon={<MdDelete className='text-lg hidden md:flex' />}
                      className='flex-row-reverse text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'
                      onClick={() => deleteAllClick()}
                  />
                </div>
            )}
          </div>
          <SearchField placeholder='Найти удалённую задачу…' className='w-full sm:max-w-sm' />
          {data?.tasks?.length > 0 ? (
              <>
                {/* Мобильный список: таблица из пяти колонок сюда не влезает. */}
                <div className='flex flex-col gap-3 md:hidden'>
                  {data?.tasks?.map((item) => (
                      <article className='ui-card p-4' key={item._id}>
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
                              className='h-9 w-9 p-0 text-content-secondary hover:bg-surface-muted hover:text-emerald-600'
                              icon={<MdOutlineRestore className='text-xl' />}
                              onClick={() => restoreClick(item._id)}
                          />
                          <Button
                              className='h-9 w-9 p-0 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                              icon={<MdDelete className='text-xl' />}
                              onClick={() => deleteClick(item._id)}
                          />
                        </div>
                      </article>
                  ))}
                </div>

                <div className='ui-card hidden overflow-hidden md:block'>
                  <div className='overflow-x-auto'>
                    <table className='w-full min-w-[760px]'>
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
              <EmptyState title='Нет удалённых задач' description='Корзина пуста. Удаленные задачи будут отображаться здесь.' />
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
