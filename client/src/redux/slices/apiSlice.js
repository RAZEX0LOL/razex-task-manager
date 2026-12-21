import {createApi, fetchBaseQuery} from "@reduxjs/toolkit/query/react";
import {logout, setCredentials} from "./authSlice";

const getApiUrl = () => {
  const configuredUrl = import.meta.env.VITE_APP_BASE_URL;
  const browserHost = window.location.hostname;

  if (configuredUrl) {
    try {
      const url = new URL(configuredUrl);
      const isLocalApiHost = ["localhost", "127.0.0.1"].includes(url.hostname);
      const isLocalBrowserHost = ["localhost", "127.0.0.1"].includes(browserHost);

      if (isLocalApiHost && isLocalBrowserHost) {
        url.hostname = browserHost;
        return url.toString().replace(/\/$/, "");
      }
    } catch {
      return configuredUrl;
    }

    return configuredUrl;
  }

  return `${window.location.protocol}//${browserHost}:8800/api`;
};

const API_URL = getApiUrl();

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  credentials: "include",
});

const LOGIN_PATH = "/user/login";

const getRequestUrl = (args) => (typeof args === "string" ? args : args?.url || "");

// Кука JWT живет сутки. Без этой обертки протухшая сессия оставляла пользователя
// "залогиненным" в localStorage: страницы просто молча пустели вместо возврата на вход.
const baseQuery = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  const isLoginRequest = getRequestUrl(args).includes(LOGIN_PATH);

  if (result.error?.status === 401 && !isLoginRequest) {
    api.dispatch(logout());

    if (window.location.pathname !== "/log-in") {
      window.location.assign("/log-in");
    }
  }

  // Сервер может потребовать смену пароля, когда клиент об этом ещё не знает
  // (например, администратор выдал новый временный пароль).
  if (result.error?.data?.code === "PASSWORD_CHANGE_REQUIRED") {
    const currentUser = api.getState()?.auth?.user;

    if (currentUser && !currentUser.mustChangePassword) {
      api.dispatch(setCredentials({ ...currentUser, mustChangePassword: true }));
    }
  }

  return result;
};

export const apiSlice = createApi({
  baseQuery,
  tagTypes: ["Conversation", "Notification", "Project", "Task", "User", "Meeting", "TeamAnalytics"],
  endpoints: () => ({}),
});
