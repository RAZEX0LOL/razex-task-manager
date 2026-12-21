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
import SearchField from "../components/SearchField";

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

  const selected = searchParams.get("view") === "list" ? 1 : 0;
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
    review: searchParams.get("review") || "",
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
        review: filters.review,
        search: searchTerm,
      }).filter(([, value]) => value)
    );

    window.open(buildApiUrl(`/task/export?${params.toString()}`), "_blank");
  };

  // Пустой результат из-за фильтра и пустой проект - разные ситуации.
  const hasActiveFilters = Boolean(
    filters.assignee || filters.due || filters.priority || filters.project || filters.stage || filters.review || searchTerm
  );

  const resetFilters = () => {
    const next = new URLSearchParams();

    if (selected) next.set("view", "list");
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
    review: filters.review,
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
          className='mt-5 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500'
          onClick={() => refetch()}
          type='button'
        >
          Повторить
        </button>
      </div>
    );
  }

  return (
    <div className='flex w-full flex-col gap-5'>
      <div className='flex flex-col gap-4 md:flex-row md:items-start md:justify-between'>
        <div>
          <Title
            title={
              projectId === "none"
                ? "Задачи без проекта"
                : projectId
                ? "Задачи проекта"
                : status
                ? `${statusMap[status.toLowerCase()] || status} задачи`
                : "Задачи"
            }
          />
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <button
            className='ui-button ui-button-secondary'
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
              className='flex-row-reverse bg-teal-600 text-white hover:bg-teal-500'
              onClick={() => setOpen(true)}
            />
          )}
        </div>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-3'>
        <SearchField placeholder='Найти задачу…' className='w-full sm:max-w-sm' />
        <span className='text-xs text-content-muted' role='status'>{isFetching ? "Обновление…" : `Задач: ${data?.total || 0}`}</span>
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
        <Tabs tabs={TABS} selected={selected} setSelected={(index) => updateFilter("view", index ? "list" : "")}>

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

        <div className='mt-2 flex flex-col items-center gap-3'>
          <p className='text-sm text-content-secondary'>
            Показано {data?.tasks?.length || 0} из {data?.total || 0}
          </p>

          {data?.hasMore && (
            <button
              className='ui-button ui-button-secondary'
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
