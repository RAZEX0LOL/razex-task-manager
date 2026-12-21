// Единый формат дат по всему интерфейсу: раньше в разных местах
// соседствовали "21-Aug-2026", "Fri Aug 21 2026" и "21 августа 2026".
export const formatDate = (date) => {
  const value = date instanceof Date ? date : new Date(date);

  if (Number.isNaN(value.getTime())) return "—";

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(value);
};

export const isOverdue = (task) => {
  if (!task?.dueDate || task?.stage === "completed") return false;

  return new Date(task.dueDate).getTime() < Date.now();
};

export function dateFormatter(dateString) {
  const inputDate = new Date(dateString);

  if (isNaN(inputDate)) {
    return "Invalid Date";
  }

  const year = inputDate.getFullYear();
  const month = String(inputDate.getMonth() + 1).padStart(2, "0");
  const day = String(inputDate.getDate()).padStart(2, "0");

  const formattedDate = `${year}-${month}-${day}`;
  return formattedDate;
}

export function getInitials(fullName) {
  const names = fullName?.split(" ");

  const initials = names?.slice(0, 2).map((name) => name[0]?.toUpperCase());

  const initialsStr = initials?.join("");

  return initialsStr;
}

export const updateURL = ({ searchTerm, navigate, location }) => {
  const params = new URLSearchParams();

  if (searchTerm) {
    params.set("search", searchTerm);
  }

  const newURL = `${location?.pathname}?${params.toString()}`;
  navigate(newURL, { replace: true });

  return newURL;
};

export const PRIOTITYSTYELS = {
  high: "text-rose-600 dark:text-rose-300",
  medium: "text-amber-700 dark:text-amber-300",
  normal: "text-content-muted",
  low: "text-content-secondary",
};

export const TASK_TYPE = {
  todo: "bg-stone-400",
  "in progress": "bg-yellow-600",
  completed: "bg-green-600",
};

export const PRIORITY_LABELS = {
  high: "Высокий",
  medium: "Средний",
  normal: "Обычный",
  low: "Низкий",
};

export const STAGE_LABELS = {
  todo: "К выполнению",
  "in progress": "В работе",
  completed: "Выполнено",
};

export const BGS = [
  "bg-teal-600",
  "bg-yellow-600",
  "bg-red-600",
  "bg-green-600",
];

export const getCompletedSubTasks = (items) => {
  const totalCompleted = items?.filter((item) => item?.isCompleted).length;

  return totalCompleted;
};

export function countTasksByStage(tasks) {
  let inProgressCount = 0;
  let todoCount = 0;
  let completedCount = 0;

  tasks?.forEach((task) => {
    switch (task.stage.toLowerCase()) {
      case "in progress":
        inProgressCount++;
        break;
      case "todo":
        todoCount++;
        break;
      case "completed":
        completedCount++;
        break;
      default:
        break;
    }
  });

  return {
    inProgress: inProgressCount,
    todo: todoCount,
    completed: completedCount,
  };
}

export * from "./roles";
