import clsx from "clsx";
import { AIText } from "../components/AIResponse";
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
import {Link, useSearchParams} from "react-router-dom";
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
import {canManageUsers, countTasksByStage, formatDate, getInitials, PRIORITY_LABELS, STAGE_LABELS} from "../utils/index";
import {SYSTEM_ROLE_LABELS} from "../utils/roles";
import SearchField from "../components/SearchField";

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
  <div className='ui-stat'>
    <div className='flex items-center justify-between gap-3'>
      <p className='text-xs text-content-secondary'>{label}</p>
      <span className='text-teal-600 dark:text-teal-300'>{icon}</span>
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
            ? "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-100"
            : tone === "strength"
              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-100"
              : "bg-surface-muted text-content"
        )}
        key={item}
      >
        <AIText>{item}</AIText>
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
              <div className='flex h-16 w-16 items-center justify-center rounded-lg bg-teal-600 text-xl font-semibold text-white'>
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
                  <span className='rounded-md bg-teal-50 px-2 py-1 text-teal-700 dark:bg-teal-500/10 dark:text-teal-200'>
                    {SYSTEM_ROLE_LABELS[user.systemRole] || user.systemRole}
                  </span>
                </div>
              </div>
            </div>
            <button
            className='ui-button ui-button-secondary md:w-fit'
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
            <section className='border-y border-line py-4'>
              <div className='flex flex-col gap-3 md:flex-row md:items-center md:justify-between'>
                <div className='flex items-center gap-2 text-content'>
                  <FiCpu />
                  <div>
                    <p className='font-semibold'>AI-анализ сотрудника</p>
                  </div>
                </div>
                <button
                  className='ui-button ui-button-secondary disabled:opacity-60'
                  disabled={isAnalyzing}
                  onClick={runAnalysis}
                  type='button'
                >
                  {isAnalyzing ? "Анализ..." : "Запустить анализ"}
                </button>
              </div>

              {analysis && (
                <div className='mt-4 flex flex-col gap-4'>
                  <AIText className='rounded-md bg-surface p-3 text-content'>
                    {analysis.summary}
                  </AIText>
                  <div className='grid grid-cols-1 gap-4 lg:grid-cols-2'>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-emerald-700 dark:text-emerald-200'>
                        Сильные стороны
                      </p>
                      <AnalysisList items={analysis.strengths || []} tone='strength' />
                    </div>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-rose-700 dark:text-rose-200'>
                        Риски
                      </p>
                      <AnalysisList items={analysis.risks || []} tone='risk' />
                    </div>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-teal-700 dark:text-teal-200'>
                        Рекомендации
                      </p>
                      <AnalysisList items={analysis.recommendations || []} />
                    </div>
                    <div>
                      <p className='mb-2 text-sm font-semibold text-teal-700 dark:text-teal-200'>
                        Фокус развития
                      </p>
                      <div className='flex flex-wrap gap-2'>
                        {(analysis.focusAreas || []).map((item) => (
                          <span
                            className='rounded-md bg-teal-100 px-3 py-1 text-xs text-teal-700 dark:bg-teal-500/20 dark:text-teal-100'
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
            <section className='py-2'>
              <p className='text-sm font-semibold text-content'>Компетенции</p>
              <div className='mt-3 flex flex-wrap gap-2'>
                {skills.length ? (
                  skills.map((skill) => (
                    <span
                      className='rounded-md bg-teal-50 px-3 py-1 text-xs text-teal-700 dark:bg-teal-500/10 dark:text-teal-200'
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

            <section className='py-2'>
              <div className='mb-3 flex items-center justify-between'>
                <p className='text-sm font-semibold text-content'>Задачи сотрудника</p>
                <span className='text-xs text-content-muted'>{tasks.length} всего</span>
              </div>
              <div className='flex max-h-96 flex-col gap-2 overflow-y-auto'>
                {tasks.length ? (
                  tasks.map((task) => (
                    <div className='rounded-md bg-surface-muted p-3' key={task._id}>
                      <div className='flex flex-col gap-2 md:flex-row md:items-center md:justify-between'>
                        <Link className='font-medium text-content hover:text-brand hover:underline' to={`/task/${task._id}`} onClick={onClose}>{task.title}</Link>
                        <span className='rounded-full bg-surface px-2 py-1 text-xs text-content-secondary'>
                          {PRIORITY_LABELS[task.priority] || task.priority}
                        </span>
                      </div>
                      <p className='mt-1 text-xs text-content-muted'>
                        {STAGE_LABELS[task.stage] || task.stage} · {task.dueDate ? formatDate(task.dueDate) : "без срока"}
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
      <article className='ui-card ui-card-hover p-4 text-left'>
        <button
          className='flex w-full items-start justify-between gap-3 text-left'
          onClick={() => setProfileId(user._id)}
          aria-label={`Открыть профиль: ${user.name}`}
          type='button'
        >
          <div className='flex min-w-0 items-center gap-3'>
            <div className='flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-sm font-semibold text-white'>
              {getInitials(user.name)}
            </div>
            <div className='min-w-0'>
              <p className='truncate font-semibold text-content'>{user.name}</p>
              <p className='truncate text-sm text-content-muted'>{user.title}</p>
            </div>
          </div>
          <span
            className={clsx(
              "rounded-md px-2 py-1 text-xs font-semibold",
              user.isActive
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-200"
                : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-200"
            )}
          >
            {user.isActive ? "Активен" : "Не активен"}
          </span>
        </button>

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
                ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-200"
                : "bg-surface-muted"
            )}
          >
            {workload.utilization}%
          </span>
        </div>

        <div className='mt-3 flex flex-wrap gap-2'>
          {skills.slice(0, 4).map((skill) => (
            <span
              className='rounded-md bg-teal-50 px-2 py-1 text-xs text-teal-700 dark:bg-teal-500/10 dark:text-teal-200'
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
          <span className='text-content-muted'>{SYSTEM_ROLE_LABELS[user.systemRole || "employee"] || user.systemRole}</span>
        </div>

        {canAdmin && (
          <div className='mt-4 flex flex-wrap justify-end gap-3 border-t border-line pt-3'>
            <Button
              className='ui-button-ghost px-2 py-1 text-teal-600 dark:text-teal-300 sm:px-2'
              label='Редактировать'
              onClick={(event) => editClick(event, user)}
              type='button'
            />
            <Button
              className='px-2 py-1 text-amber-600 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10 sm:px-2'
              label={user.isActive ? "Отключить" : "Активировать"}
              onClick={(event) => userStatusClick(event, user)}
              type='button'
            />
            <Button
              className='px-2 py-1 text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10 sm:px-2'
              label='Удалить'
              onClick={(event) => {
                event.stopPropagation();
                deleteClick(user._id);
              }}
              type='button'
            />
          </div>
        )}
      </article>
    );
  };

  // На телефоне таблица нагрузки не помещается — там та же информация
  // отдаётся карточками профилей, поэтому таблицу просто скрываем.
  const WorkloadTable = () => (
    <div className='ui-table-shell hidden md:block'>
      <table className='w-full min-w-[760px]'>
        <thead className='border-b border-line bg-surface-muted'>
          <tr className='text-left text-xs font-semibold uppercase tracking-normal text-content-muted'>
            <th className='px-3 py-3'>Сотрудник</th>
            <th className='px-3 py-3'>Роль</th>
            <th className='px-3 py-3'>Загрузка</th>
            <th className='px-3 py-3'>Статусы</th>
            <th className='px-3 py-3'>Просрочки</th>
            <th className='px-3 py-3'>Профиль</th>
          </tr>
        </thead>
        <tbody>
          {team.map((user) => {
            const workload = getWorkload(user);
            const counts = workload.counts;

            return (
              <tr
                className='border-b border-line text-content-secondary last:border-0 hover:bg-surface-muted/60'
                key={user._id}
              >
                <td className='p-3'>
                  <div className='flex items-center gap-3'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-sm font-semibold text-white'>
                      {getInitials(user.name)}
                    </div>
                    <div>
                      <p className='font-semibold text-content'>{user.name}</p>
                      <p className='text-xs text-content-muted'>{user.title}</p>
                    </div>
                  </div>
                </td>
                <td className='p-3'>{user.role}</td>
                <td className='p-3'>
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
                <td className='p-3'>
                  <div className='flex flex-wrap gap-2 text-xs'>
                    <span className='ui-badge bg-surface-muted text-content-secondary'>К выполнению: {counts.todo}</span>
                    <span className='ui-badge bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200'>
                      В работе: {counts.inProgress}
                    </span>
                    <span className='ui-badge bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200'>
                      Готово: {counts.completed}
                    </span>
                  </div>
                </td>
                <td className='p-3'>
                  <span
                    className={clsx(
                      "rounded-md px-3 py-1 text-xs font-semibold",
                      workload.overdue
                        ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-200"
                        : "bg-surface-muted text-content-secondary"
                    )}
                  >
                    {workload.overdue}
                  </span>
                </td>
                <td className='p-3'>
                  <button
                    className='ui-button ui-button-primary px-3 py-2'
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
          </div>

          {canAdmin && (
            <Button
              className='ui-button-primary flex-row-reverse'
              icon={<IoMdAdd className='text-lg' />}
              label='Добавить пользователя'
              onClick={() => {
                setSelected(null);
                setOpen(true);
              }}
            />
          )}
        </div>

        <div className='mb-5 grid grid-cols-2 border-y border-line py-3 lg:grid-cols-4'>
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

        <div className='ui-toolbar mb-5'>
          <div className='ui-segment' role='group' aria-label='Раздел команды'>
          <button
            className={clsx(
              "ui-segment-button",
              activeTab === "members"
                ? "bg-surface text-content shadow-sm"
                : ""
            )}
            onClick={() => setActiveTab("members")}
            aria-pressed={activeTab === "members"}
            type='button'
          >
            Профили команды
          </button>
          <button
            className={clsx(
              "ui-segment-button",
              activeTab === "workload"
                ? "bg-surface text-content shadow-sm"
                : ""
            )}
            onClick={() => setActiveTab("workload")}
            aria-pressed={activeTab === "workload"}
            type='button'
          >
            Нагрузка и статусы
          </button>
          </div>
          <SearchField placeholder='Найти сотрудника…' className='w-full sm:max-w-xs' />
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
                    className='ui-card p-4 text-left'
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
                          "shrink-0 rounded-md px-2 py-1 text-xs font-semibold",
                          workload.utilization >= 100
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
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
