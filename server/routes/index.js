import express from "express"
import assistantRoute from "./assistantRoute.js"
import conversationRoutes from "./conversationRoute.js"
import projectRoutes from "./projectRoute.js"
import taskRoutes from "./taskRoute.js"
import uploadRoutes from "./uploadRoute.js"
import userRoutes from "./userRoute.js"

const router = express.Router()

router.use("/user", userRoutes)
router.use("/task", taskRoutes)
router.use("/project", projectRoutes)
router.use("/assistant", assistantRoute)
router.use("/conversation", conversationRoutes)
router.use("/upload", uploadRoutes)

export default router
