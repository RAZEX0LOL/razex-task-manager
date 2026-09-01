import express from "express"
import OpenAI from "openai"
import {protectRoute} from "../middleware/authMiddleware.js"
import createRateLimit from "../middleware/rateLimitMiddleware.js"
import Project from "../models/projectModel.js"
import Task from "../models/taskModel.js"
import {isAdminUser} from "../utils/accessControl.js"

const router = express.Router()
const assistantRateLimit = createRateLimit({
	keyPrefix: "assistant",
	limit: 30,
	windowMs: 60 * 1000,
	message: "Слишком много запросов к ассистенту, повторите позже",
})

const getVisibleProjectQuery = (user) => {
	if (isAdminUser(user)) return {}

	return {
		$or: [
			{owner: user.userId},
			{manager: user.userId},
			{members: user.userId},
			{clients: user.userId},
		],
	}
}

const buildAssistantContext = async (user) => {
	const projects = await Project.find({
		isArchived: false,
		...getVisibleProjectQuery(user),
	})
		.select("name code status budget startDate endDate")
		.sort({updatedAt: -1})
		.limit(8)

	const projectIds = projects.map((project) => project._id)
	const taskQuery = {isTrashed: false}

	if (!isAdminUser(user)) {
		const visibility = [{team: {$all: [user.userId]}}]

		if (projectIds.length) {
			visibility.push({project: {$in: projectIds}})
		}

		taskQuery.$or = visibility
	}

	const tasks = await Task.find(taskQuery)
		.populate({path: "project", select: "name code status"})
		.select("title stage priority date project")
		.sort({updatedAt: -1})
		.limit(12)

	const projectContext = projects.length
		? projects
				.map(
					(project) =>
						`- ${project.code ? `${project.code}: ` : ""}${project.name}; статус: ${
							project.status
						}; бюджет: ${project.budget || 0}`
				)
				.join("\n")
		: "Нет доступных проектов."

	const taskContext = tasks.length
		? tasks
				.map(
					(task) =>
						`- ${task.title}; этап: ${task.stage}; приоритет: ${
							task.priority
						}; проект: ${task.project?.name || "без проекта"}; срок: ${
							task.date ? task.date.toISOString().slice(0, 10) : "не указан"
						}`
				)
				.join("\n")
		: "Нет доступных задач."

	return `Доступные проекты:\n${projectContext}\n\nПоследние задачи:\n${taskContext}`
}

// Обработчик для POST-запроса на /api/assistant
router.post("/", protectRoute, assistantRateLimit, async (req, res) => {
	const { message } = req.body

	if (!message?.trim()) {
		return res.status(400).json({ error: "Введите вопрос" })
	}

	if (!process.env.OPENAI_API_KEY) {
		return res.status(503).json({ error: "Ассистент не настроен: не задан OPENAI_API_KEY." })
	}

	try {
		const openai = new OpenAI({apiKey: process.env.OPENAI_API_KEY})
		const context = await buildAssistantContext(req.user)

		const response = await openai.chat.completions.create({
			model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
			messages: [
				{
					role: "system",
					content:
						"Ты ассистент в системе управления проектами. Отвечай кратко, по делу и на русском языке. Используй контекст проектов и задач, если вопрос связан с текущей работой. Не выдумывай данные, которых нет в контексте.",
				},
				{
					role: "user",
					content: `Контекст системы:\n${context}\n\nВопрос пользователя:\n${message}`,
				},
			],
			max_completion_tokens: 300,
			temperature: 0.4,
		})
		const assistantReply = response.choices[0]?.message?.content?.trim() || ""
		res.json({ reply: assistantReply })
	} catch (error) {
		console.error("Ошибка при вызове OpenAI:", error)

		// Раньше любая проблема провайдера превращалась в 500 без пояснения:
		// пользователь видел "Assistant request failed" и не понимал, что делать.
		const status = error?.status

		if (status === 401 || status === 403) {
			return res.status(503).json({
				error: "Ассистент недоступен: ключ OpenAI отклонен. Проверьте OPENAI_API_KEY.",
			})
		}

		if (status === 429) {
			const isQuota = /credit|quota|billing/i.test(error?.message || "")

			return res.status(isQuota ? 503 : 429).json({
				error: isQuota
					? "Ассистент недоступен: на аккаунте OpenAI закончились кредиты."
					: "Слишком много запросов к ассистенту, повторите чуть позже.",
			})
		}

		if (status === 404) {
			return res.status(503).json({
				error: `Ассистент недоступен: модель "${
					process.env.OPENAI_MODEL || "gpt-5.4-mini"
				}" недоступна для этого ключа.`,
			})
		}

		res.status(502).json({
			error: "Ассистент временно недоступен, попробуйте позже.",
		})
	}
})

export default router
