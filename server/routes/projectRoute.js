import express from "express";
import {
  analyzeProjectRisk,
  archiveProject,
  createProject,
  getPortfolio,
  getProject,
  getProjectAudit,
  getProjectRisks,
  getProjects,
  updateProjectMilestones,
  updateProject,
} from "../controllers/projectController.js";
import {
  protectRoute,
  requireSystemRole,
} from "../middleware/authMiddleware.js";
import createRateLimit from "../middleware/rateLimitMiddleware.js";
import workspaceRoute from "./workspaceRoute.js";

const router = express.Router();
router.use("/:id/workspace", workspaceRoute);
// Каждый вызов уходит в OpenAI и стоит денег, поэтому лимитируем по пользователю.
const aiRateLimit = createRateLimit({
  keyPrefix: "project-risk",
  limit: 10,
  windowMs: 60 * 1000,
  message: "Слишком много запросов анализа рисков, повторите позже",
});

router
  .route("/")
  .get(protectRoute, getProjects)
  .post(protectRoute, requireSystemRole("admin", "manager"), createProject);

router.get("/portfolio/summary", protectRoute, getPortfolio);

router
  .route("/:id")
  .get(protectRoute, getProject)
  .put(protectRoute, requireSystemRole("admin", "manager"), updateProject);

router.get("/:id/audit", protectRoute, getProjectAudit);
router.get("/:id/risks", protectRoute, getProjectRisks);
router.post("/:id/risk-analysis", protectRoute, aiRateLimit, analyzeProjectRisk);
router.put(
  "/:id/milestones",
  protectRoute,
  requireSystemRole("admin", "manager"),
  updateProjectMilestones
);

router.put(
  "/:id/archive",
  protectRoute,
  requireSystemRole("admin", "manager"),
  archiveProject
);

export default router;
