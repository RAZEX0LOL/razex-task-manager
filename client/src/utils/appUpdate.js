const RELOAD_FLAG = "task-manager:chunk-reload";

// Страницы грузятся кусками по требованию. После выката новой версии файлы
// старой сборки исчезают, и уже открытая вкладка не может догрузить нужный
// кусок — переход по меню падает с «Importing a module script failed».
const MODULE_ERROR_PATTERN =
  /(importing a module script failed|failed to fetch dynamically imported module|error loading dynamically imported module|loading chunk \S+ failed)/i;

const isModuleLoadError = (error) =>
  MODULE_ERROR_PATTERN.test(error?.message || String(error || ""));

// Одна перезагрузка забирает свежую сборку. Флаг в sessionStorage не даёт
// зациклиться, если причина всё-таки не в обновлении.
const reloadOnceForUpdate = () => {
  if (sessionStorage.getItem(RELOAD_FLAG)) return false;

  sessionStorage.setItem(RELOAD_FLAG, "1");
  window.location.reload();

  return true;
};

const clearUpdateReloadFlag = () => sessionStorage.removeItem(RELOAD_FLAG);

const listenForModuleLoadErrors = () => {
  // Vite сообщает о неудачной подгрузке куска отдельным событием.
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    reloadOnceForUpdate();
  });

  // Тот же сбой может прилететь необработанным промисом из ленивого импорта.
  window.addEventListener("unhandledrejection", (event) => {
    if (isModuleLoadError(event.reason)) {
      event.preventDefault();
      reloadOnceForUpdate();
    }
  });

  // Приложение поднялось — значит сборка целая, флаг больше не нужен.
  window.addEventListener("load", () => {
    window.setTimeout(clearUpdateReloadFlag, 5000);
  });
};

export {
  clearUpdateReloadFlag,
  isModuleLoadError,
  listenForModuleLoadErrors,
  reloadOnceForUpdate,
};
