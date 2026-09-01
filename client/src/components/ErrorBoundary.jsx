import { Component } from "react";
import { isModuleLoadError, reloadOnceForUpdate } from "../utils/appUpdate";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Необработанная ошибка интерфейса:", error, info);

    // Не ошибка приложения, а устаревшая вкладка: перезагрузка всё чинит.
    if (isModuleLoadError(error)) {
      reloadOnceForUpdate();
    }
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;

    if (!error) {
      return this.props.children;
    }

    const isOutdatedTab = isModuleLoadError(error);

    if (isOutdatedTab) {
      return (
        <div className='flex min-h-screen items-center justify-center p-6'>
          <div className='w-full max-w-lg rounded-md bg-surface p-8 text-center'>
            <h1 className='text-xl font-semibold text-content'>
              Приложение обновилось
            </h1>
            <p className='mt-3 text-sm text-content-secondary'>
              Вкладка открыта на прошлой версии. Обновите страницу, чтобы
              продолжить работу.
            </p>
            <button
              className='mt-6 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500'
              onClick={this.handleReload}
              type='button'
            >
              Обновить страницу
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className='flex min-h-screen items-center justify-center p-6'>
        <div className='w-full max-w-lg rounded-md bg-surface p-8 text-center'>
          <h1 className='text-xl font-semibold text-content'>Что-то пошло не так</h1>
          <p className='mt-3 text-sm text-content-secondary'>
            Страница не смогла отрисоваться. Попробуйте повторить действие или
            вернуться на панель управления.
          </p>
          <pre className='mt-4 max-h-40 overflow-auto rounded bg-surface-muted p-3 text-left text-xs text-rose-200'>
            {error.message}
          </pre>
          <div className='mt-6 flex flex-wrap justify-center gap-3'>
            <button
              className='rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500'
              onClick={this.handleReset}
              type='button'
            >
              Повторить
            </button>
            <a
              className='rounded-md bg-surface-raised px-4 py-2 text-sm font-semibold text-content hover:bg-surface-raised'
              href='/dashboard'
            >
              На панель управления
            </a>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
