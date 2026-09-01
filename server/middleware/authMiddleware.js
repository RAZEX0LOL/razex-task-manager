import asyncHandler from "express-async-handler";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import {
  getEffectiveSystemRole,
  isAdminUser,
  normalizeSystemRole,
} from "../utils/accessControl.js";
import { getPasswordVersion } from "../utils/index.js";

// Разрешённый минимум для аккаунта с временным паролем.
const PASSWORD_CHANGE_ALLOWLIST = [
  { method: "PUT", path: "/user/change-password" },
  { method: "GET", path: "/user/profile" },
  { method: "POST", path: "/user/logout" },
];

const isPasswordChangeFlow = (req) => {
  const path = req.baseUrl
    ? `${req.baseUrl.replace(/^\/api/, "")}${req.path}`
    : req.path;

  return PASSWORD_CHANGE_ALLOWLIST.some(
    (allowed) =>
      allowed.method === req.method && path.replace(/\/$/, "") === allowed.path
  );
};

const protectRoute = asyncHandler(async (req, res, next) => {
  let token = req.cookies.token;

  if (token) {
    try {
      const decodedToken = jwt.verify(token, process.env.JWT_SECRET);

      const resp = await User.findById(decodedToken.userId).select(
        "isAdmin systemRole email isActive passwordChangedAt mustChangePassword"
      );

      if (!resp || !resp.isActive) {
        return res
          .status(401)
          .json({ status: false, message: "Сессия истекла, войдите заново" });
      }

      if ((decodedToken.pv ?? 0) !== getPasswordVersion(resp.passwordChangedAt)) {
        return res.status(401).json({
          status: false,
          message: "Пароль был изменен, войдите заново",
        });
      }

      // Пока временный пароль не заменён, доступны только смена пароля,
      // собственный профиль и выход: иначе флаг обходится запросом к API мимо
      // интерфейса.
      if (resp.mustChangePassword && !isPasswordChangeFlow(req)) {
        return res.status(403).json({
          status: false,
          code: "PASSWORD_CHANGE_REQUIRED",
          message: "Смените временный пароль, чтобы продолжить",
        });
      }

      const systemRole = getEffectiveSystemRole(resp);

      req.user = {
        mustChangePassword: Boolean(resp.mustChangePassword),
        email: resp.email,
        isAdmin: isAdminUser(resp),
        systemRole,
        userId: decodedToken.userId,
      };

      next();
    } catch (error) {
      console.error(error);
      return res
        .status(401)
        .json({ status: false, message: "Сессия истекла, войдите заново" });
    }
  } else {
    return res
      .status(401)
      .json({ status: false, message: "Сессия истекла, войдите заново" });
  }
});

const isAdminRoute = (req, res, next) => {
  if (req.user && isAdminUser(req.user)) {
    next();
  } else {
    return res.status(401).json({
      status: false,
      message: "Требуются права администратора",
    });
  }
};

const requireSystemRole =
  (...roles) =>
  (req, res, next) => {
    const allowedRoles = roles.map((role) => normalizeSystemRole(role));

    if (
      req.user &&
      (isAdminUser(req.user) || allowedRoles.includes(req.user.systemRole))
    ) {
      next();
    } else {
      return res.status(403).json({
        status: false,
        message: "Недостаточно прав для этого действия",
      });
    }
  };

export { isAdminRoute, protectRoute, requireSystemRole };
