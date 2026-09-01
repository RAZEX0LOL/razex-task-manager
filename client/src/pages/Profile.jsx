import {useEffect, useMemo, useState} from "react";
import {
  FiAlertTriangle,
  FiBriefcase,
  FiCalendar,
  FiCheckCircle,
  FiEdit3,
  FiKey,
  FiMail,
  FiSave,
  FiUser,
} from "react-icons/fi";
import {useDispatch, useSelector} from "react-redux";
import {toast} from "sonner";
import {Button, ChangePassword, Loading, Title} from "../components";
import {
  useGetProfileQuery,
  useUpdateUserMutation,
} from "../redux/slices/api/userApiSlice";
import {setCredentials} from "../redux/slices/authSlice";
import {formatDate, getInitials} from "../utils";

const Metric = ({ icon, label, value }) => (
  <div className='rounded-md bg-surface-muted p-4'>
    <div className='flex items-center justify-between gap-3'>
      <p className='text-xs text-content-secondary'>{label}</p>
      <span className='text-blue-300'>{icon}</span>
    </div>
    <p className='mt-2 text-2xl font-semibold text-content'>{value}</p>
  </div>
);

const normalizeSkillsText = (skills = []) =>
  skills
    .map((skill) => skill.name || skill)
    .filter(Boolean)
    .join(", ");

const parseSkills = (value) =>
  value
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ name }));

const formatTaskDate = (value) =>
  value ? formatDate(new Date(value)) : "Срок не указан";

const Profile = () => {
  const dispatch = useDispatch();
  const { user: authUser } = useSelector((state) => state.auth);
  const { data, isLoading, refetch } = useGetProfileQuery();
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [form, setForm] = useState({
    capacity: 5,
    weeklyCapacityHours: 40,
    name: "",
    skillsText: "",
    title: "",
  });

  const user = data?.user || authUser;
  const profile = data?.profile || {};
  const summary = profile.summary || {};
  const tasks = useMemo(() => profile.tasks || [], [profile.tasks]);
  const activeTasks = useMemo(
    () => tasks.filter((task) => task.stage !== "completed").slice(0, 8),
    [tasks]
  );

  useEffect(() => {
    if (!user) return;

    setForm({
      capacity: user.capacity || 5,
      weeklyCapacityHours: user.weeklyCapacityHours || 40,
      name: user.name || "",
      skillsText: normalizeSkillsText(user.skills || []),
      title: user.title || "",
    });
  }, [user]);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const saveProfile = async (event) => {
    event.preventDefault();

    if (!form.name.trim() || !form.title.trim()) {
      toast.error("Имя и специальность обязательны");
      return;
    }

    try {
      const res = await updateUser({
        capacity: Number(form.capacity) || 5,
        weeklyCapacityHours: Number(form.weeklyCapacityHours) || 40,
        name: form.name.trim(),
        skills: parseSkills(form.skillsText),
        title: form.title.trim(),
      }).unwrap();

      dispatch(setCredentials(res.user));
      await refetch();
      toast.success("Профиль обновлен");
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось обновить профиль");
    }
  };

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <div className='flex w-full flex-col gap-6'>
      <div className='flex flex-col gap-4 md:flex-row md:items-center md:justify-between'>
        <Title title='Профиль пользователя' />
        <Button
          className='inline-flex items-center gap-2 rounded-md bg-surface-raised px-4 py-2 text-sm font-semibold text-content hover:bg-surface-raised md:w-auto'
          icon={<FiKey />}
          label='Сменить пароль'
          onClick={() => setIsPasswordOpen(true)}
          type='button'
        />
      </div>

      <section className='rounded-md bg-surface p-6'>
        <div className='flex flex-col gap-5 md:flex-row md:items-center md:justify-between'>
          <div className='flex items-center gap-4'>
            <div className='flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-blue-600 text-2xl font-semibold text-white'>
              {getInitials(user?.name)}
            </div>
            <div>
              <h2 className='text-2xl font-semibold text-content'>{user?.name}</h2>
              <div className='mt-2 flex flex-wrap gap-2 text-sm text-content-secondary'>
                <span className='inline-flex items-center gap-1'>
                  <FiMail />
                  {user?.email}
                </span>
                <span className='inline-flex items-center gap-1'>
                  <FiBriefcase />
                  {user?.title}
                </span>
                <span className='rounded-full bg-blue-600/20 px-2 py-1 text-blue-200'>
                  {user?.systemRole || "employee"}
                </span>
              </div>
            </div>
          </div>

          <div className='rounded-md border border-line px-4 py-3 text-sm text-content-secondary'>
            <p className='text-content-muted'>Рабочая емкость</p>
            <p className='mt-1 text-lg font-semibold text-content'>
              {summary.capacity || user?.capacity || 5} задач
            </p>
          </div>
        </div>
      </section>

      <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5'>
        <Metric
          icon={<FiUser />}
          label='Всего задач'
          value={summary.totalTasks || 0}
        />
        <Metric
          icon={<FiBriefcase />}
          label='Активные'
          value={summary.activeTasks || 0}
        />
        <Metric
          icon={<FiAlertTriangle />}
          label='Просроченные'
          value={summary.overdueTasks || 0}
        />
        <Metric
          icon={<FiCalendar />}
          label='До 7 дней'
          value={summary.dueSoonTasks || 0}
        />
        <Metric
          icon={<FiCheckCircle />}
          label='Завершенные'
          value={summary.completedTasks || 0}
        />
      </div>

      <div className='grid grid-cols-1 gap-6 xl:grid-cols-[0.9fr_1.1fr]'>
        <section className='rounded-md bg-surface p-5'>
          <div className='mb-5 flex items-center gap-2 text-content'>
            <FiEdit3 />
            <h3 className='text-lg font-semibold'>Данные профиля</h3>
          </div>

          <form className='flex flex-col gap-4' onSubmit={saveProfile}>
            <label className='flex flex-col gap-2 text-sm text-content-secondary'>
              Имя
              <input
                className='rounded-md border border-line bg-surface-muted px-3 py-2 text-content outline-none focus:border-blue-500'
                onChange={(event) => updateField("name", event.target.value)}
                value={form.name}
              />
            </label>

            <label className='flex flex-col gap-2 text-sm text-content-secondary'>
              Специальность
              <input
                className='rounded-md border border-line bg-surface-muted px-3 py-2 text-content outline-none focus:border-blue-500'
                onChange={(event) => updateField("title", event.target.value)}
                value={form.title}
              />
            </label>

            <label className='flex flex-col gap-2 text-sm text-content-secondary'>
              Навыки
              <input
                className='rounded-md border border-line bg-surface-muted px-3 py-2 text-content outline-none focus:border-blue-500'
                onChange={(event) => updateField("skillsText", event.target.value)}
                placeholder='React, Node.js, QA, Docker'
                value={form.skillsText}
              />
            </label>

            <label className='flex flex-col gap-2 text-sm text-content-secondary'>
              Рабочая емкость задач
              <input
                className='rounded-md border border-line bg-surface-muted px-3 py-2 text-content outline-none focus:border-blue-500'
                max='20'
                min='1'
                onChange={(event) => updateField("capacity", event.target.value)}
                type='number'
                value={form.capacity}
              />
            </label>

            <label className='flex flex-col gap-2 text-sm text-content-secondary'>
              Недельная емкость, часов
              <input
                className='rounded-md border border-line bg-surface-muted px-3 py-2 text-content outline-none focus:border-blue-500'
                max='80'
                min='1'
                onChange={(event) =>
                  updateField("weeklyCapacityHours", event.target.value)
                }
                type='number'
                value={form.weeklyCapacityHours}
              />
            </label>

            <button
              className='mt-2 inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 md:w-fit'
              disabled={isUpdating}
              type='submit'
            >
              <FiSave />
              {isUpdating ? "Сохранение..." : "Сохранить профиль"}
            </button>
          </form>
        </section>

        <section className='rounded-md bg-surface p-5'>
          <div className='mb-5 flex items-center justify-between gap-3'>
            <div className='flex items-center gap-2 text-content'>
              <FiBriefcase />
              <h3 className='text-lg font-semibold'>Текущая нагрузка</h3>
            </div>
            <span className='text-sm text-content-muted'>{activeTasks.length} задач</span>
          </div>

          {activeTasks.length ? (
            <div className='flex flex-col gap-3'>
              {activeTasks.map((task) => (
                <div key={task._id} className='rounded-md border border-line p-4'>
                  <div className='flex flex-col gap-2 md:flex-row md:items-center md:justify-between'>
                    <p className='font-semibold text-content'>{task.title}</p>
                    <span className='rounded-full bg-surface-muted px-3 py-1 text-xs text-content-secondary'>
                      {task.priority}
                    </span>
                  </div>
                  <div className='mt-2 flex flex-wrap gap-2 text-sm text-content-muted'>
                    <span>{task.stage}</span>
                    <span>{formatTaskDate(task.dueDate)}</span>
                    {task.project && (
                      <span>
                        {task.project.code
                          ? `${task.project.code} · ${task.project.name}`
                          : task.project.name}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className='rounded-md border border-line p-5 text-sm text-content-muted'>
              Активных задач пока нет.
            </p>
          )}
        </section>
      </div>

      <ChangePassword open={isPasswordOpen} setOpen={setIsPasswordOpen} />
    </div>
  );
};

export default Profile;
