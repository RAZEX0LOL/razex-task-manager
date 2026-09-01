import {useEffect, useState} from "react";
import {FaList} from "react-icons/fa";
import {FiDownload} from "react-icons/fi";
import {IoMdAdd} from "react-icons/io";
import {MdGridView} from "react-icons/md";
import {useParams, useSearchParams} from "react-router-dom";
import {Button, EmptyState, Loading, Table, Tabs, Title} from "../components";
import {AddTask, BoardView, TaskFilters} from "../components/tasks";
import {useGetAllTaskQuery} from "../redux/slices/api/taskApiSlice";
import {canCreateTask, canManageWork} from "../utils";
import {buildApiUrl} from "../utils/uploads";
import {useSelector} from "react-redux";

const TABS = [
  { title: "Доска", icon: <MdGridView /> },
  { title: "Список", icon: <FaList /> },
];

const PAGE_SIZE = 50;
// Сервер ограничивает размер страницы, дальше наращивать нечего.
const MAX_PAGE_SIZE = 200;

const Tasks = () => {
  const params = useParams();
  const { user } = useSelector((state) => state.auth);
  const [searchParams, setSearchParams] = useSearchParams();
  const searchTerm = searchParams.get("search") || "";
  const projectId = searchParams.get("project") || "";

  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const status = params?.status || "";
  const canManage = canManageWork(user);
  const canCreate = canCreateTask(user);

  // Фильтры живут в URL: ссылку со срезом можно сохранить или переслать.
  const filters = {
    assignee: searchParams.get("assignee") || "",
    due: searchParams.get("due") || "",
    priority: searchParams.get("priority") || "",
    project: projectId,
    stage: status || searchParams.get("stage") || "",
  };

  const updateFilter = (name, value) => {
    const next = new URLSearchParams(searchParams);

    if (value) {
      next.set(name, value);
    } else {
      next.delete(name);
    }

    setSearchParams(next, { replace: true });
  };

  // Выгружаем ровно то, что сейчас отфильтровано, а не только текущую страницу.
  const exportCsv = () => {
    const params = new URLSearchParams(
      Object.entries({
        stage: filters.stage,
        project: filters.project,
        priority: filters.priority,
        assignee: filters.assignee,
        due: filters.due,
        search: searchTerm,
      }).filter(([, value]) => value)
    );

    window.open(buildApiUrl(`/task/export?${params.toString()}`), "_blank");
  };

  // Пустой результат из-за фильтра и пустой проект - разные ситуации.
  const hasActiveFilters = Boolean(
    filters.assignee || filters.due || filters.priority || filters.project || searchTerm
  );

  const resetFilters = () => {
    const next = new URLSearchParams();

    if (searchTerm) next.set("search", searchTerm);
    setSearchParams(next, { replace: true });
  };

  const { data, error, isLoading, isFetching, refetch } = useGetAllTaskQuery({
    strQuery: filters.stage,
    isTrashed: "",
    search: searchTerm,
    project: filters.project,
    priority: filters.priority,
    assignee: filters.assignee,
    due: filters.due,
    limit,
  });

  // Новый фильтр - снова с первой страницы.
  useEffect(() => {
    setLimit(PAGE_SIZE);
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }, [status, searchParams]);

  const statusMap = {
    "todo": "К выполнению",
    "in progress": "В работе",
    "completed": "Выполненные",
  };

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  if (error) {
    return (
      <div className='w-full rounded-md bg-surface p-8 text-center'>
        <p className='text-lg font-semibold text-content'>
          Не удалось загрузить задачи
        </p>
        <p className='mt-2 text-sm text-content-secondary'>
          {error?.data?.message || "Проверьте соединение с сервером и повторите."}
        </p>
        <button
          className='mt-5 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500'
          onClick={() => refetch()}
          type='button'
        >
          Повторить
        </button>
      </div>
    );
  }

  return (
    <div className='w-full'>
      <div className='flex items-center justify-between mb-4'>
        <Title
          title={
            projectId === "none"
              ? "Задачи без проекта"
              : projectId
              ? "Задачи проекта"
              : status
              ? `${statusMap[status.toLowerCase()] || status} задачи`
              : "задачи"
          }
        />

        <div className='flex flex-wrap items-center gap-2'>
          <button
            className='inline-flex items-center gap-2 rounded-md bg-surface px-4 py-2 text-sm font-semibold text-content-secondary hover:bg-surface-raised'
            onClick={exportCsv}
            title='Выгрузить задачи с учетом текущих фильтров'
            type='button'
          >
            <FiDownload />
            CSV
          </button>

          {!status && canCreate && (
            <Button
              label='Создать задачу'
              icon={<IoMdAdd className='text-lg' />}
              className='flex flex-row-reverse gap-1 items-center bg-blue-600 text-white rounded-md py-2 2xl:py-2.5'
              onClick={() => setOpen(true)}
            />
          )}
        </div>
      </div>

      {/* На страницах-срезах (/todo, /completed) этап задан маршрутом. */}
      {!status && (
        <TaskFilters
          filters={filters}
          onChange={updateFilter}
          onReset={resetFilters}
          user={user}
        />
      )}

      <div>
        <Tabs tabs={TABS} setSelected={setSelected}>
          {selected === 0 && !status && (
            <p className='py-3 text-sm text-content-muted'>
              Перетащите карточку в другую колонку, чтобы изменить этап задачи.
            </p>
          )}

          {!data?.tasks?.length ? (
            <EmptyState
              action={
                hasActiveFilters
                  ? { label: "Сбросить фильтры", onClick: resetFilters }
                  : canCreate
                    ? { label: "Создать задачу", onClick: () => setOpen(true) }
                    : null
              }
              description={
                hasActiveFilters
                  ? "Под текущие фильтры ничего не подошло. Измените условия или сбросьте их."
                  : canManage
                    ? "Создайте первую задачу, назначьте исполнителя и срок — она появится на доске."
                    : "Создайте задачу — она появится здесь и на доске."
              }
              icon={<FaList />}
              title={hasActiveFilters ? "Ничего не найдено" : "Задач пока нет"}
            />
          ) : selected === 0 ? (
              <BoardView tasks={data?.tasks} status={status} />
          ) : (
              <Table tasks={data?.tasks} />
          )}
        </Tabs>

        <div className='mt-6 flex flex-col items-center gap-3'>
          <p className='text-sm text-content-secondary'>
            Показано {data?.tasks?.length || 0} из {data?.total || 0}
          </p>

          {data?.hasMore && (
            <button
              className='rounded-md bg-surface-raised px-5 py-2 text-sm font-semibold text-content hover:bg-surface-raised disabled:opacity-60'
              disabled={isFetching || limit >= MAX_PAGE_SIZE}
              onClick={() => setLimit((value) => Math.min(value + PAGE_SIZE, MAX_PAGE_SIZE))}
              type='button'
            >
              {isFetching
                ? "Загрузка..."
                : limit >= MAX_PAGE_SIZE
                  ? "Достигнут предел выдачи — уточните фильтр"
                  : "Показать еще"}
            </button>
          )}
        </div>
      </div>

      <AddTask
          open={open}
          setOpen={setOpen}
          onCreated={refetch}
          defaultProjectId={projectId === "none" ? "" : projectId}
      />
    </div>
  );
};

export default Tasks;
