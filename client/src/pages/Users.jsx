import clsx from "clsx";
import {useEffect, useMemo, useState} from "react";
import {
  FiAlertTriangle,
  FiBriefcase,
  FiCheckCircle,
  FiClock,
  FiCpu,
  FiMail,
  FiUser,
} from "react-icons/fi";
import {IoMdAdd} from "react-icons/io";
import {useSelector} from "react-redux";
import {useSearchParams} from "react-router-dom";
import {toast} from "sonner";
import {
  AddUser,
  Button,
  ConfirmatioDialog,
  Loading,
  ModalWrapper,
  SuggestionQuality,
  Title,
  UserAction,
} from "../components";
import {
  useAnalyzeTeamMemberMutation,
  useDeleteUserMutation,
  useGetTeamListsQuery,
  useGetTeamMemberProfileQuery,
  useGetUserTaskStatusQuery,
  useUserActionMutation,
} from "../redux/slices/api/userApiSlice";
import {canManageUsers, countTasksByStage, formatDate, getInitials} from "../utils/index";

const formatSkills = (skills = []) =>
  skills
    .map((skill) => skill.name || skill)
    .filter(Boolean);

const getWorkload = (user) => {
  const tasks = user?.tasks || [];
  const counts = countTasksByStage(tasks);
  const active = counts.todo + counts.inProgress;
  const capacity = user?.capacity || 5;
  const utilization = capacity ? Math.round((active / capacity) * 100) : 0;
  const now = new Date();
  const overdue = tasks.filter(
    (task) =>
      task.stage !== "completed" && task.dueDate && new Date(task.dueDate) < now
  ).length;

  return {
    active,
    capacity,
    counts,
    overdue,
    total: tasks.length,
    utilization,
  };
};

const Metric = ({ icon, label, value }) => (
  <div className='rounded-md bg-surface-muted p-4'>
    <div className='flex items-center justify-between gap-3'>
      <p className='text-xs text-content-secondary'>{label}</p>
      <span className='text-blue-300'>{icon}</span>
    </div>
    <p className='mt-2 text-2xl font-semibold text-content'>{value}</p>
  </div>
);

const AnalysisList = ({ items = [], tone = "default" }) => (
  <div className='flex flex-col gap-2'>
    {items.map((item) => (
      <div
        className={clsx(
          "rounded-md px-3 py-2 text-sm",
          tone === "risk"
            ? "bg-rose-950/30 text-rose-100"
            : tone === "strength"
              ? "bg-emerald-950/30 text-emerald-100"
              : "bg-surface-muted text-content"
        )}
        key={item}
      >
        {item}
      </div>
    ))}
  </div>
);

const TeamMemberProfile = ({ canAnalyze, id, onClose }) => {
  const { data, isFetching } = useGetTeamMemberProfileQuery(id, {
    skip: !id,
  });
  const [analyzeTeamMember, { isLoading: isAnalyzing }] =
    useAnalyzeTeamMemberMutation();
  const [analysis, setAnalysis] = useState(null);
  const user = data?.user;
  const profile = data?.profile || {};
  const summary = profile.summary || {};
  const tasks = profile.tasks || [];
  const skills = formatSkills(user?.skills || []);

  useEffect(() => {
    setAnalysis(null);
  }, [id]);

  const runAnalysis = async () => {
    if (!id) return;

    try {
      const res = await analyzeTeamMember(id).unwrap();
      setAnalysis(res.analysis);
      toast.success("AI-анализ сотрудника обновлен");
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось выполнить AI-анализ");
    }
  };

  return (
    <ModalWrapper maxWidth='sm:max-w-4xl' onClose={onClose} open={Boolean(id)}>
      {isFetching || !user ? (
        <div className='py-8'>
          <Loading />
        </div>
      ) : (
        <div className='flex flex-col gap-5'>
          <div className='flex flex-col gap-4 md:flex-row md:items-center md:justify-between'>
            <div className='flex items-center gap-4'>
              <div className='flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-xl font-semibold text-white'>
                {getInitials(user.name)}
              </div>
              <div>
                <h3 className='text-xl font-semibold text-content'>{user.name}</h3>
                <div className='mt-2 flex flex-wrap gap-2 text-sm text-content-secondary'>
                  <span className='inline-flex items-center gap-1'>
                    <FiMail />
                    {user.email}
                  </span>
                  <span className='inline-flex items-center gap-1'>
                    <FiBriefcase />
                    {user.title}
                  </span>
                  <span className='rounded-full bg-blue-600/20 px-2 py-1 text-blue-200'>
                    {user.systemRole}
                  </span>
                </div>
              </div>
            </div>
            <button
              className='rounded-md bg-surface-raised px-4 py-2 text-sm font-semibold text-content hover:bg-surface-raised md:w-fit'
              onClick={onClose}
              type='button'
            >
              Закрыть
            </button>
          </div>

          <div className='grid grid-cols-2 gap-3 md:grid-cols-5'>
            <Metric icon={<FiUser />} label='Всего' value={summary.totalTasks || 0} />
            <Metric icon={<FiBriefcase />} label='Активные' value={summary.activeTasks || 0} />
            <Metric icon={<FiAlertTriangle />} label='Просрочено' value={summary.overdueTasks || 0} />
            <Metric icon={<FiClock />} label='До 7 дней' value={summary.dueSoonTasks || 0} />
            <Metric icon={<FiCheckCircle />} label='Готово' value={summary.completedTasks || 0} />
          </div>

          {canAnalyze && (
            <section className='rounded-md border border-violet-800 bg-violet-950/20 p-4'>
              <div className='flex flex-col gap-3 md:flex-row md:items-center md:justify-between'>
                <div className='flex items-center gap-2 text-content'>
                  <FiCpu />
                  <div>
                    <p className='font-semibold'>AI-анализ сотрудника</p>
                    <p className='text-sm text-content-secondary'>
                      Оценка нагрузки, рисков, сильных сторон и зон развития.
                    </p>
                  </div>
                </div>
                <button
                  className='rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60'
                  disabled={isAnalyzing}
                  onClick={runAnalysis}
                  type='button'
                >
                  {isAnalyzing ? "Анализ..." : "Запустить анализ"}
                </button>
              </div>

              {analysis && (
                <div className='mt-4 flex flex-col gap-4'>
                  <p className='rounded-md bg-surface p-3 text-sm leading-6 text-content'>
                    {analysis.summary}
                  </p>
                  <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-emerald-200'>
                        Сильные стороны
                      </p>
                      <AnalysisList items={analysis.strengths || []} tone='strength' />
                    </div>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-rose-200'>
                        Риски
                      </p>
                      <AnalysisList items={analysis.risks || []} tone='risk' />
                    </div>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-blue-200'>
                        Рекомендации
                      </p>
                      <AnalysisList items={analysis.recommendations || []} />
                    </div>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-violet-200'>
                        Фокус развития
                      </p>
                      <div className='flex flex-wrap gap-2'>
                        {(analysis.focusAreas || []).map((item) => (
                          <span
                            className='rounded-full bg-violet-600/20 px-3 py-1 text-xs text-violet-100'
                            key={item}
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          <div className='grid grid-cols-1 gap-4 lg:grid-cols-[0.8fr_1.2fr]'>
            <section className='rounded-md border border-line p-4'>
              <p className='text-sm font-semibold text-content'>Компетенции</p>
              <div className='mt-3 flex flex-wrap gap-2'>
                {skills.length ? (
                  skills.map((skill) => (
                    <span
                      className='rounded-full bg-blue-600/15 px-3 py-1 text-xs text-blue-200'
                      key={skill}
                    >
                      {skill}
                    </span>
                  ))
                ) : (
                  <span className='text-sm text-content-muted'>Навыки не заполнены</span>
                )}
              </div>
              <div className='mt-4 rounded-md bg-surface-muted p-3 text-sm text-content-secondary'>
                <p className='text-content-muted'>Рабочая емкость</p>
                <p className='mt-1 text-lg font-semibold text-content'>
                  {summary.capacity || user.capacity || 5} задач
                </p>
                <p className='mt-1 text-content-muted'>
                  Текущая загрузка: {summary.utilization || 0}%
                </p>
              </div>
            </section>

            <section className='rounded-md border border-line p-4'>
              <div className='mb-3 flex items-center justify-between'>
                <p className='text-sm font-semibold text-content'>Задачи сотрудника</p>
                <span className='text-xs text-content-muted'>{tasks.length} всего</span>
              </div>
              <div className='flex max-h-96 flex-col gap-2 overflow-y-auto'>
                {tasks.length ? (
                  tasks.map((task) => (
                    <div className='rounded-md bg-surface-muted p-3' key={task._id}>
                      <div className='flex flex-col gap-2 md:flex-row md:items-center md:justify-between'>
                        <p className='font-medium text-content'>{task.title}</p>
                        <span className='rounded-full bg-surface px-2 py-1 text-xs text-content-secondary'>
                          {task.priority}
                        </span>
                      </div>
                      <p className='mt-1 text-xs text-content-muted'>
                        {task.stage} · {task.dueDate ? formatDate(task.dueDate) : "без срока"}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className='rounded-md bg-surface-muted p-4 text-sm text-content-muted'>
                    У сотрудника пока нет задач.
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </ModalWrapper>
  );
};

const Users = () => {
  const [searchParams] = useSearchParams();
  const searchTerm = searchParams.get("search") || "";
  const [activeTab, setActiveTab] = useState(
    searchParams.get("tab") === "workload" ? "workload" : "members"
  );
  const { user: currentUser } = useSelector((state) => state.auth);
  const canAdmin = canManageUsers(currentUser);

  const { data, isLoading, refetch } = useGetTeamListsQuery({
    search: searchTerm,
  });
  const { data: statusData, isLoading: isStatusLoading } = useGetUserTaskStatusQuery();
  const [deleteUser] = useDeleteUserMutation();
  const [userAction] = useUserActionMutation();

  const [openDialog, setOpenDialog] = useState(false);
  const [open, setOpen] = useState(false);
  const [openAction, setOpenAction] = useState(false);
  const [selected, setSelected] = useState(null);
  const [profileId, setProfileId] = useState(null);

  useEffect(() => {
    setActiveTab(searchParams.get("tab") === "workload" ? "workload" : "members");
  }, [searchParams]);

  const statusById = useMemo(() => {
    const map = new Map();
    (statusData || []).forEach((item) => map.set(item._id, item));
    return map;
  }, [statusData]);

  const team = useMemo(
    () =>
      (data?.users || []).map((user) => ({
        ...user,
        tasks: statusById.get(user._id)?.tasks || [],
      })),
    [data, statusById]
  );

  const teamSummary = useMemo(() => {
    const activeUsers = team.filter((user) => user.isActive).length;
    const overloaded = team.filter((user) => getWorkload(user).utilization >= 100).length;
    const overdue = team.reduce((sum, user) => sum + getWorkload(user).overdue, 0);

    return {
      activeUsers,
      overloaded,
      overdue,
      // Общее число берем с сервера: список может быть отдан страницей.
      total: data?.total ?? team.length,
    };
  }, [data?.total, team]);

  const deleteClick = (id) => {
    setSelected(id);
    setOpenDialog(true);
  };

  const editClick = (event, user) => {
    event.stopPropagation();
    setSelected(user);
    setOpen(true);
  };

  const userStatusClick = (event, user) => {
    event.stopPropagation();
    setSelected(user);
    setOpenAction(true);
  };

  const deleteHandler = async () => {
    try {
      const res = await deleteUser(selected).unwrap();

      toast.success(res?.message || "Пользователь удален");
      setSelected(null);
      setOpenDialog(false);
      refetch();
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || "Не удалось удалить пользователя");
    }
  };

  const userActionHandler = async () => {
    try {
      const res = await userAction({
        isActive: !selected?.isActive,
        id: selected?._id,
      }).unwrap();

      toast.success(res?.message || "Статус аккаунта обновлен");
      setSelected(null);
      setOpenAction(false);
      refetch();
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || "Не удалось изменить статус аккаунта");
    }
  };

  useEffect(() => {
    refetch();
  }, [open, refetch]);

  const MemberCard = ({ user }) => {
    const workload = getWorkload(user);
    const skills = formatSkills(user.skills);

    return (
      <button
        className='rounded-md border border-line bg-surface p-4 text-left shadow hover:border-blue-700 hover:bg-surface-raised/80'
        onClick={() => setProfileId(user._id)}
        type='button'
      >
        <div className='flex items-start justify-between gap-3'>
          <div className='flex min-w-0 items-center gap-3'>
            <div className='flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-semibold text-white'>
              {getInitials(user.name)}
            </div>
            <div className='min-w-0'>
              <p className='truncate font-semibold text-content'>{user.name}</p>
              <p className='truncate text-sm text-content-muted'>{user.title}</p>
            </div>
          </div>
          <span
            className={clsx(
              "rounded-full px-2 py-1 text-xs",
              user.isActive
                ? "bg-emerald-600/20 text-emerald-200"
                : "bg-amber-600/20 text-amber-200"
            )}
          >
            {user.isActive ? "Активен" : "Не активен"}
          </span>
        </div>

        <div className='mt-4 grid grid-cols-3 gap-2 text-xs text-content-secondary'>
          <span className='rounded-md bg-surface-muted px-2 py-2'>
            Активно: {workload.active}
          </span>
          <span className='rounded-md bg-surface-muted px-2 py-2'>
            Емкость: {workload.capacity}
          </span>
          <span
            className={clsx(
              "rounded-md px-2 py-2",
              workload.utilization >= 100
                ? "bg-rose-950/50 text-rose-200"
                : "bg-surface-muted"
            )}
          >
            {workload.utilization}%
          </span>
        </div>

        <div className='mt-3 flex flex-wrap gap-2'>
          {skills.slice(0, 4).map((skill) => (
            <span
              className='rounded-full bg-blue-600/15 px-2 py-1 text-xs text-blue-200'
              key={skill}
            >
              {skill}
            </span>
          ))}
          {!skills.length && (
            <span className='text-xs text-content-muted'>Навыки не заполнены</span>
          )}
        </div>

        <div className='mt-4 flex flex-wrap gap-3 text-sm'>
          <span className='text-content-muted'>{user.email}</span>
          <span className='text-content-muted'>{user.systemRole || "employee"}</span>
        </div>

        {canAdmin && (
          <div className='mt-4 flex justify-end gap-3 border-t border-line pt-3'>
            <Button
              className='text-blue-500 hover:text-blue-400 sm:px-0'
              label='Редактировать'
              onClick={(event) => editClick(event, user)}
              type='button'
            />
            <Button
              className='text-amber-500 hover:text-amber-400 sm:px-0'
              label={user.isActive ? "Отключить" : "Активировать"}
              onClick={(event) => userStatusClick(event, user)}
              type='button'
            />
            <Button
              className='text-red-500 hover:text-red-400 sm:px-0'
              label='Удалить'
              onClick={(event) => {
                event.stopPropagation();
                deleteClick(user._id);
              }}
              type='button'
            />
          </div>
        )}
      </button>
    );
  };

  // На телефоне таблица нагрузки не помещается — там та же информация
  // отдаётся карточками профилей, поэтому таблицу просто скрываем.
  const WorkloadTable = () => (
    <div className='hidden overflow-x-auto rounded-md bg-surface px-2 py-4 shadow md:block md:px-4'>
      <table className='w-full min-w-[760px]'>
        <thead className='border-b border-line'>
          <tr className='text-left text-content-secondary'>
            <th className='py-2'>Сотрудник</th>
            <th className='py-2'>Роль</th>
            <th className='py-2'>Загрузка</th>
            <th className='py-2'>Статусы</th>
            <th className='py-2'>Просрочки</th>
            <th className='py-2'>Профиль</th>
          </tr>
        </thead>
        <tbody>
          {team.map((user) => {
            const workload = getWorkload(user);
            const counts = workload.counts;

            return (
              <tr
                className='border-b border-line text-content-secondary hover:bg-surface-muted/60'
                key={user._id}
              >
                <td className='p-2'>
                  <div className='flex items-center gap-3'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-full bg-blue-700 text-sm text-white'>
                      {getInitials(user.name)}
                    </div>
                    <div>
                      <p className='font-semibold text-content'>{user.name}</p>
                      <p className='text-xs text-content-muted'>{user.title}</p>
                    </div>
                  </div>
                </td>
                <td className='p-2'>{user.role}</td>
                <td className='p-2'>
                  <div className='min-w-40'>
                    <div className='mb-1 flex justify-between text-xs text-content-muted'>
                      <span>{workload.active}/{workload.capacity}</span>
                      <span>{workload.utilization}%</span>
                    </div>
                    <div className='h-2 overflow-hidden rounded-full bg-surface-muted'>
                      <div
                        className={clsx(
                          "h-full",
                          workload.utilization >= 100
                            ? "bg-rose-500"
                            : "bg-emerald-500"
                        )}
                        style={{ width: `${Math.min(workload.utilization, 100)}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td className='p-2'>
                  <div className='flex flex-wrap gap-2 text-xs text-white'>
                    <span className='rounded bg-blue-600 px-2 py-1'>todo {counts.todo}</span>
                    <span className='rounded bg-amber-600 px-2 py-1'>
                      progress {counts.inProgress}
                    </span>
                    <span className='rounded bg-emerald-600 px-2 py-1'>
                      done {counts.completed}
                    </span>
                  </div>
                </td>
                <td className='p-2'>
                  <span
                    className={clsx(
                      "rounded-full px-3 py-1 text-xs",
                      workload.overdue
                        ? "bg-rose-600/20 text-rose-200"
                        : "bg-surface-muted text-content-secondary"
                    )}
                  >
                    {workload.overdue}
                  </span>
                </td>
                <td className='p-2'>
                  <button
                    className='rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-500'
                    onClick={() => setProfileId(user._id)}
                    type='button'
                  >
                    Открыть
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  if (isLoading || isStatusLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <>
      <div className='mb-6 w-full px-0 md:px-1'>
        <div className='mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between'>
          <div>
            <Title title='Команда' />
            <p className='mt-2 text-sm text-content-muted'>
              Профили, компетенции и нагрузка сотрудников в одном разделе.
            </p>
          </div>

          {canAdmin && (
            <Button
              className='flex flex-row-reverse items-center gap-1 rounded-md bg-blue-600 text-white 2xl:py-2.5'
              icon={<IoMdAdd className='text-lg' />}
              label='Добавить пользователя'
              onClick={() => {
                setSelected(null);
                setOpen(true);
              }}
            />
          )}
        </div>

        <div className='mb-5 grid grid-cols-1 gap-4 md:grid-cols-4'>
          <Metric icon={<FiUser />} label='Всего сотрудников' value={teamSummary.total} />
          <Metric icon={<FiCheckCircle />} label='Активные' value={teamSummary.activeUsers} />
          <Metric icon={<FiAlertTriangle />} label='Перегружены' value={teamSummary.overloaded} />
          <Metric icon={<FiClock />} label='Просрочки' value={teamSummary.overdue} />
        </div>

        {/* Цифры по качеству подбора видны там же, где нагрузка команды. */}
        {canAdmin && (
          <div className='mb-5'>
            <SuggestionQuality />
          </div>
        )}

        <div className='mb-5 flex flex-wrap gap-2'>
          <button
            className={clsx(
              "rounded-md px-4 py-2 text-sm font-semibold",
              activeTab === "members"
                ? "bg-blue-600 text-white"
                : "bg-surface text-content-secondary hover:bg-surface-raised"
            )}
            onClick={() => setActiveTab("members")}
            type='button'
          >
            Профили команды
          </button>
          <button
            className={clsx(
              "rounded-md px-4 py-2 text-sm font-semibold",
              activeTab === "workload"
                ? "bg-blue-600 text-white"
                : "bg-surface text-content-secondary hover:bg-surface-raised"
            )}
            onClick={() => setActiveTab("workload")}
            type='button'
          >
            Нагрузка и статусы
          </button>
        </div>

        {activeTab === "members" ? (
          <div className='grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3'>
            {team.map((user) => (
              <MemberCard key={user._id} user={user} />
            ))}
          </div>
        ) : (
          <>
            <WorkloadTable />

            {/* Мобильная версия таблицы нагрузки. */}
            <div className='flex flex-col gap-3 md:hidden'>
              {team.map((user) => {
                const workload = getWorkload(user);

                return (
                  <button
                    className='rounded-md bg-surface p-4 text-left'
                    key={user._id}
                    onClick={() => setProfileId(user._id)}
                    type='button'
                  >
                    <div className='flex items-center justify-between gap-3'>
                      <div className='min-w-0'>
                        <p className='truncate font-semibold text-content'>{user.name}</p>
                        <p className='truncate text-xs text-content-muted'>{user.title}</p>
                      </div>
                      <span
                        className={clsx(
                          "shrink-0 rounded-full px-2 py-1 text-xs",
                          workload.utilization >= 100
                            ? "bg-rose-600/20 text-rose-300"
                            : "bg-surface-muted text-content-secondary"
                        )}
                      >
                        {workload.utilization}%
                      </span>
                    </div>

                    <div className='mt-3 h-2 overflow-hidden rounded-full bg-surface-muted'>
                      <div
                        className={clsx(
                          "h-full",
                          workload.utilization >= 100 ? "bg-rose-500" : "bg-emerald-500"
                        )}
                        style={{ width: `${Math.min(workload.utilization, 100)}%` }}
                      />
                    </div>

                    <p className='mt-2 text-xs text-content-muted'>
                      Активных {workload.active} из {workload.capacity}
                      {workload.overdue > 0 && ` · просрочено ${workload.overdue}`}
                    </p>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <AddUser
        key={selected?._id || "new-user"}
        open={open}
        setOpen={setOpen}
        userData={selected}
      />

      <ConfirmatioDialog
        onClick={deleteHandler}
        open={openDialog}
        setOpen={setOpenDialog}
      />

      <UserAction
        onClick={userActionHandler}
        open={openAction}
        setOpen={setOpenAction}
      />

      <TeamMemberProfile
        canAnalyze={canAdmin}
        id={profileId}
        onClose={() => setProfileId(null)}
      />
    </>
  );
};

export default Users;
