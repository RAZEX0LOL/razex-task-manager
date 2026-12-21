import express from "express"
import assistantRoute from "./assistantRoute.js"
import conversationRoutes from "./conversationRoute.js"
import projectRoutes from "./projectRoute.js"
import taskRoutes from "./taskRoute.js"
import uploadRoutes from "./uploadRoute.js"
import meetingRoutes from "./meetingRoute.js"
import analyticsRoutes from "./teamAnalyticsRoute.js"
import userRoutes from "./userRoute.js"

const router = express.Router()

router.use("/user", userRoutes)
router.use("/task", taskRoutes)
router.use("/project", projectRoutes)
router.use("/assistant", assistantRoute)
router.use("/conversation", conversationRoutes)
router.use("/upload", uploadRoutes)
router.use("/meeting", meetingRoutes)
router.use("/analytics", analyticsRoutes)

export default router
