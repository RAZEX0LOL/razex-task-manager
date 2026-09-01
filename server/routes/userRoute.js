import express from "express";
import {
  activateUserProfile,
  analyzeTeamMemberProfile,
  changeUserPassword,
  deleteUserProfile,
  getNotificationsList,
  getTeamList,
  getTeamMemberProfile,
  getUserProfile,
  getUserTaskStatus,
  loginUser,
  logoutUser,
  markNotificationRead,
  registerUser,
  updateUserProfile,
} from "../controllers/userController.js";
import {
  isAdminRoute,
  protectRoute,
  requireSystemRole,
} from "../middleware/authMiddleware.js";
import createRateLimit from "../middleware/rateLimitMiddleware.js";

const router = express.Router();
const loginRateLimit = createRateLimit({
  keyPrefix: "login",
  limit: 20,
  windowMs: 5 * 60 * 1000,
  message: "Слишком много попыток входа, повторите позже",
});
// Платный OpenAI-вызов.
const aiRateLimit = createRateLimit({
  keyPrefix: "employee-analysis",
  limit: 10,
  windowMs: 60 * 1000,
  message: "Слишком много запросов AI-анализа, повторите позже",
});
// Перебор текущего пароля через смену пароля.
const passwordRateLimit = createRateLimit({
  keyPrefix: "change-password",
  limit: 10,
  windowMs: 15 * 60 * 1000,
  message: "Слишком много попыток смены пароля, повторите позже",
});

router.post("/register", protectRoute, isAdminRoute, registerUser);
router.post("/login", loginRateLimit, loginUser);
router.post("/logout", logoutUser);

router.get("/get-team", protectRoute, requireSystemRole("admin", "manager"), getTeamList);
router.get("/profile", protectRoute, getUserProfile);
router.get(
  "/team/:id/profile",
  protectRoute,
  requireSystemRole("admin", "manager"),
  getTeamMemberProfile
);
router.post(
  "/team/:id/ai-analysis",
  protectRoute,
  isAdminRoute,
  aiRateLimit,
  analyzeTeamMemberProfile
);
router.get("/notifications", protectRoute, getNotificationsList);
router.get("/get-status", protectRoute, requireSystemRole("admin", "manager"), getUserTaskStatus);

router.put("/profile", protectRoute, updateUserProfile);
router.put("/read-noti", protectRoute, markNotificationRead);
router.put("/change-password", protectRoute, passwordRateLimit, changeUserPassword);
//   FOR ADMIN ONLY - ADMIN ROUTES
router
  .route("/:id")
  .put(protectRoute, isAdminRoute, activateUserProfile)
  .delete(protectRoute, isAdminRoute, deleteUserProfile);

export default router;
