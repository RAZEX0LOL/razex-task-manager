import express from "express";
import {
  createSubTask,
  createTask,
  dashboardStatistics,
  exportTasks,
  deleteRestoreTask,
  duplicateTask,
  getTask,
  getSuggestionStats,
  getTaskAudit,
  getTasks,
  postTaskActivity,
  suggestTaskAssignment,
  trashTask,
  updateSubTaskStage,
  updateTask,
  updateTaskReview,
  updateTaskStage
} from "../controllers/taskController.js";
import {
  isAdminRoute,
  protectRoute,
  requireSystemRole,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.post(
  "/suggest",
  protectRoute,
  requireSystemRole("admin", "manager"),
  suggestTaskAssignment
);

// Создавать задачи может любой сотрудник и заказчик; что именно ему позволено
// указать (исполнителей, приоритет, проект) решает сам контроллер.
router.post("/create", protectRoute, createTask);
router.post(
  "/duplicate/:id",
  protectRoute,
  requireSystemRole("admin", "manager"),
  duplicateTask
);
router.post("/activity/:id", protectRoute, postTaskActivity);

router.get("/dashboard", protectRoute, dashboardStatistics);
// Выгрузка идёт до "/:id", иначе express примет export за идентификатор.
router.get("/export", protectRoute, exportTasks);
router.get(
  "/suggestions/stats",
  protectRoute,
  requireSystemRole("admin", "manager"),
  getSuggestionStats
);
router.get("/", protectRoute, getTasks);
router.get("/:id", protectRoute, getTask);
router.get("/:id/audit", protectRoute, getTaskAudit);

// Право на изменение зависит от самой задачи (автор или менеджер),
// поэтому проверка живёт в контроллере, а не в маршруте.
router.put("/create-subtask/:id", protectRoute, createSubTask);
router.put("/update/:id", protectRoute, updateTask);
router.put("/review/:id", protectRoute, updateTaskReview);
router.put("/change-stage/:id", protectRoute, updateTaskStage);
router.put(
  "/change-status/:taskId/:subTaskId",
  protectRoute,
  updateSubTaskStage
);
router.put("/:id", protectRoute, trashTask);

router.delete(
  "/delete-restore/:id?",
  protectRoute,
  isAdminRoute,
  deleteRestoreTask
);

export default router;
