import {
  FiBell,
  FiCheckSquare,
  FiFolder,
  FiGrid,
  FiLayers,
  FiMessageSquare,
  FiTrash2,
  FiUser,
  FiUsers,
  FiPhone,
  FiTrendingUp,
} from "react-icons/fi";
import { canUseTrash, canViewTeamReports, isClient } from "./roles";

const staff = (user) => !isClient(user);

export const navigation = [
  { label: "Встречи", path: "/meetings", group: "Работа", icon: FiPhone },
  { label: "Аналитика команд", path: "/team-analytics", group: "Пространство", icon: FiTrendingUp, visible: canViewTeamReports },
  {
    label: "Обзор",
    path: "/dashboard",
    group: "Работа",
    icon: FiGrid,
    visible: canViewTeamReports,
  },
  {
    label: "Мои проекты",
    path: "/client",
    group: "Работа",
    icon: FiFolder,
    visible: isClient,
  },
  {
    label: "Мои задачи",
    path: "/my-tasks",
    group: "Работа",
    icon: FiCheckSquare,
    visible: staff,
  },
  {
    label: "Уведомления",
    path: "/notifications",
    group: "Работа",
    icon: FiBell,
  },
  {
    label: "Сообщения",
    path: "/messages",
    group: "Работа",
    icon: FiMessageSquare,
  },
  {
    label: "Проекты",
    path: "/projects",
    group: "Пространство",
    icon: FiFolder,
    visible: staff,
  },
  {
    label: "Все задачи",
    path: "/tasks",
    group: "Пространство",
    icon: FiLayers,
    visible: staff,
  },
  {
    label: "Команда",
    path: "/team",
    group: "Пространство",
    icon: FiUsers,
    visible: canViewTeamReports,
  },
  {
    label: "Портфель",
    path: "/portfolio",
    group: "Пространство",
    icon: FiGrid,
    visible: canViewTeamReports,
  },
  { label: "Профиль", path: "/profile", group: "Личное", icon: FiUser },
  {
    label: "Корзина",
    path: "/trashed",
    group: "Личное",
    icon: FiTrash2,
    visible: canUseTrash,
  },
];

export const getNavigation = (user) =>
  navigation.filter((item) => !item.visible || item.visible(user));

export const getCurrentSection = (pathname) => {
  if (/^\/(task|completed|in-progress|todo)(\/|$)/.test(pathname)) {
    return navigation.find((item) => item.path === "/tasks");
  }
  return navigation.find(
    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
  );
};
