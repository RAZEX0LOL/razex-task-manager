import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  FiArrowRight,
  FiCheckSquare,
  FiEye,
  FiEyeOff,
  FiLoader,
} from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Textbox } from "../components";
import ThemeToggle from "../components/ThemeToggle";
import { useLoginMutation } from "../redux/slices/api/authApiSlice";
import { setCredentials } from "../redux/slices/authSlice";

const Login = () => {
  const { user } = useSelector((state) => state.auth);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm();
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [login, { isLoading }] = useLoginMutation();
  const handleLogin = async (data) => {
    try {
      const result = await login(data).unwrap();
      dispatch(setCredentials(result));
      navigate("/", { replace: true });
    } catch (error) {
      toast.error(
        error?.data?.message ||
          "Не удалось войти. Проверьте данные и соединение.",
      );
    }
  };
  useEffect(() => {
    if (user) navigate("/", { replace: true });
  }, [user, navigate]);

  return (
    <div className='flex min-h-dvh flex-col bg-canvas'>
      <header className='flex h-20 items-center justify-between px-6 sm:px-10'>
        <div className='flex items-center gap-2 text-sm font-medium'>
          <FiCheckSquare className='text-brand' size={19} />
          Task Manager
        </div>
        <ThemeToggle />
      </header>
      <div className='flex flex-1 items-center justify-center px-6 py-14'>
        <form
          onSubmit={handleSubmit(handleLogin)}
          className='w-full max-w-[360px]'
        >
          <div className='mb-9'>
            <span className='mb-6 flex h-12 w-12 items-center justify-center rounded-lg bg-brand-strong text-white'>
              <FiCheckSquare size={25} />
            </span>
            <h1 className='text-3xl font-semibold text-content'>
              Task Manager
            </h1>
            <p className='mt-3 text-sm text-content-muted'>
              Вход в рабочее пространство
            </p>
          </div>
          <div className='space-y-5'>
            <Textbox
              name='email'
              type='email'
              autoComplete='username'
              label='Электронная почта'
              placeholder='name@company.ru'
              register={register("email", {
                required: "Введите электронную почту",
              })}
              error={errors.email?.message}
            />
            <div className='relative'>
              <Textbox
                name='password'
                type={showPassword ? "text" : "password"}
                autoComplete='current-password'
                label='Пароль'
                className='pr-12'
                register={register("password", { required: "Введите пароль" })}
                error={errors.password?.message}
              />
              <button
                type='button'
                onClick={() => setShowPassword((value) => !value)}
                className='ui-icon-button absolute right-1 top-6'
                aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                title={showPassword ? "Скрыть пароль" : "Показать пароль"}
              >
                {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
              </button>
            </div>
          </div>
          <button
            type='submit'
            disabled={isLoading}
            className='ui-button ui-button-primary mt-7 h-11 w-full'
          >
            {isLoading ? (
              <>
                <FiLoader className='animate-spin' />
                Вход…
              </>
            ) : (
              <>
                Войти
                <FiArrowRight />
              </>
            )}
          </button>
        </form>
      </div>
      <footer className='px-6 py-7 text-center text-xs text-content-muted'>
        Task Manager
      </footer>
    </div>
  );
};

export default Login;
