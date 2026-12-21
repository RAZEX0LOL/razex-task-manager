import { useState } from "react";
import { FiKey, FiShield } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { useChangePasswordMutation } from "../redux/slices/api/userApiSlice";
import { setCredentials } from "../redux/slices/authSlice";

const MIN_LENGTH = 8;

// Экран-заглушка поверх приложения: пока временный пароль не заменён,
// сервер всё равно отдаёт 403 на рабочие запросы, поэтому пускать
// пользователя дальше бессмысленно.
const ForcePasswordChange = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const [form, setForm] = useState({
    currentPassword: "",
    password: "",
    confirm: "",
  });

  if (!user?.mustChangePassword) return null;

  const update = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();

    if (form.password.length < MIN_LENGTH) {
      toast.error(`Новый пароль должен быть не короче ${MIN_LENGTH} символов`);
      return;
    }

    if (form.password !== form.confirm) {
      toast.error("Пароли не совпадают");
      return;
    }

    if (form.password === form.currentPassword) {
      toast.error("Новый пароль должен отличаться от временного");
      return;
    }

    try {
      await changePassword({
        currentPassword: form.currentPassword,
        password: form.password,
      }).unwrap();

      // Флаг снят на сервере — снимаем и локально, чтобы экран закрылся.
      dispatch(setCredentials({ ...user, mustChangePassword: false }));
      toast.success("Пароль изменён, добро пожаловать");
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось сменить пароль");
    }
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm'>
      <div className='ui-card w-full max-w-md p-6 shadow-2xl'>
        <div className='flex items-center gap-3 text-content'>
          <span className='flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300'>
            <FiShield size={22} />
          </span>
          <div>
            <h2 className='text-lg font-semibold'>Смените временный пароль</h2>
            <p className='text-sm text-content-muted'>
              Он был выдан администратором и действует только для первого входа.
            </p>
          </div>
        </div>

        <form className='mt-6 flex flex-col gap-4' onSubmit={submit}>
          <label className='flex flex-col gap-2 text-sm text-content-secondary'>
            Временный пароль
            <input
              autoComplete='current-password'
              className='ui-input'
              onChange={(event) => update("currentPassword", event.target.value)}
              required
              type='password'
              value={form.currentPassword}
            />
          </label>

          <label className='flex flex-col gap-2 text-sm text-content-secondary'>
            Новый пароль
            <input
              autoComplete='new-password'
              className='ui-input'
              minLength={MIN_LENGTH}
              onChange={(event) => update("password", event.target.value)}
              required
              type='password'
              value={form.password}
            />
            <span className='text-xs text-content-muted'>
              Минимум {MIN_LENGTH} символов.
            </span>
          </label>

          <label className='flex flex-col gap-2 text-sm text-content-secondary'>
            Повторите новый пароль
            <input
              autoComplete='new-password'
              className='ui-input'
              onChange={(event) => update("confirm", event.target.value)}
              required
              type='password'
              value={form.confirm}
            />
          </label>

          <button
            className='ui-button ui-button-primary mt-2 disabled:opacity-60'
            disabled={isLoading}
            type='submit'
          >
            <FiKey />
            {isLoading ? "Сохранение..." : "Сохранить и войти"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ForcePasswordChange;
