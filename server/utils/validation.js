import mongoose from "mongoose";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const flatten = (value) =>
  Array.isArray(value) ? value.flatMap((item) => flatten(item)) : [value];

const toComparableId = (value) =>
  value?._id?.toString?.() || value?.toString?.() || "";

const escapeRegex = (value) =>
  value.toString().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const isValidEmail = (value) =>
  typeof value === "string" && EMAIL_REGEX.test(value.trim());

const isValidObjectId = (value) => {
  const id = toComparableId(value);

  return (
    Boolean(id) &&
    mongoose.Types.ObjectId.isValid(id) &&
    new mongoose.Types.ObjectId(id).toString() === id
  );
};

const normalizeObjectIds = (value, label = "id") => {
  if (!value) return { ids: [] };

  const ids = [
    ...new Set(flatten(value).map(toComparableId).filter(Boolean)),
  ];
  const invalidIds = ids.filter((id) => !isValidObjectId(id));

  if (invalidIds.length) {
    return {
      ids: [],
      error: `Некорректное значение поля ${label}: ${invalidIds.join(", ")}`,
    };
  }

  return { ids };
};

const normalizeOptionalObjectId = (value, label = "id") => {
  if (value === undefined || value === null || value === "") {
    return { id: undefined };
  }

  const id = toComparableId(value);

  if (!isValidObjectId(id)) {
    return { error: `Некорректное значение поля ${label}: ${id}` };
  }

  return { id };
};

const parseOptionalDate = (value, label = "date") => {
  if (value === undefined || value === null || value === "") {
    return { date: undefined };
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return { error: `Некорректное значение поля ${label}` };
  }

  return { date };
};

const parseNonNegativeNumber = (value, label = "value") => {
  if (value === undefined || value === null || value === "") {
    return { value: undefined };
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return { error: `Поле ${label} должно быть неотрицательным числом` };
  }

  return { value: number };
};

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

const parsePagination = (query = {}, defaultLimit = DEFAULT_PAGE_SIZE) => {
  const page = query.page === undefined || query.page === "" ? 1 : Number(query.page);
  const limit =
    query.limit === undefined || query.limit === ""
      ? defaultLimit
      : Number(query.limit);

  if (!Number.isInteger(page) || page < 1) {
    return { error: "Некорректный номер страницы" };
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    return { error: `Размер страницы должен быть числом от 1 до ${MAX_PAGE_SIZE}` };
  }

  return { limit, page, skip: (page - 1) * limit };
};

const sendValidationError = (res, message, details) =>
  res.status(400).json({
    status: false,
    message,
    ...(details ? { details } : {}),
  });

export {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  escapeRegex,
  isNonEmptyString,
  isValidEmail,
  isValidObjectId,
  normalizeObjectIds,
  normalizeOptionalObjectId,
  parseNonNegativeNumber,
  parseOptionalDate,
  parsePagination,
  sendValidationError,
};
