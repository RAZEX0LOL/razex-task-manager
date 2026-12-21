import express from "express"
import {getOpenAIClient, getOpenAIModel, getAssistantConnectionError} from "../utils/openaiClient.js"
import {protectRoute} from "../middleware/authMiddleware.js"
import createRateLimit from "../middleware/rateLimitMiddleware.js"
import {z} from "zod/v4"
import {AiRun} from "../models/workspaceModel.js"
import {ASSISTANT_INSTRUCTIONS, assistantRequestSchema, assistantAnswerSchema, buildAssistantContext, parseAssistantAnswer} from "../utils/assistantResponse.js"

const router = express.Router()
const assistantRateLimit = createRateLimit({
	keyPrefix: "assistant",
	limit: 30,
	windowMs: 60 * 1000,
	message: "Слишком много запросов к ассистенту, повторите позже",
})

// Обработчик для POST-запроса на /api/assistant
router.post("/", protectRoute, assistantRateLimit, async (req, res) => {
	const parsedRequest = assistantRequestSchema.safeParse(req.body)
	if (!parsedRequest.success) {
		return res.status(400).json({ error: "Введите вопрос до 4000 символов; история должна содержать не более 8 коротких реплик." })
	}
	const {message, history} = parsedRequest.data

	const openai = getOpenAIClient()
	if (!openai) {
		return res.status(503).json({ error: "Ассистент не настроен: не задан API-ключ." })
	}

	let runId
	try {
		const context = await buildAssistantContext(req.user, message)

		const response = await openai.chat.completions.create({
			model: getOpenAIModel(),
			messages: [
				{
					role: "system",
					content: ASSISTANT_INSTRUCTIONS,
				},
				...history,
				{
					role: "user",
					content: JSON.stringify({context, question: message}),
				},
			],
			response_format: {type: "json_schema", json_schema: {name: "assistant_answer", strict: true, schema: z.toJSONSchema(assistantAnswerSchema)}},
			max_completion_tokens: 2200,
			temperature: 0.4,
		})
		runId = response.gateway?.runId
		res.json({...parseAssistantAnswer(response, context.sources), asOf: context.asOf})
	} catch (error) {
		console.error("Ошибка ассистента:", {
			type: error?.constructor?.name,
			status: error?.status,
			code: error?.code,
		})

		const connectionError = getAssistantConnectionError(error)
		if (connectionError) {
			return res.status(connectionError.status).json({error: connectionError.error})
		}
		if (["ASSISTANT_INCOMPLETE", "ASSISTANT_INVALID_SOURCE"].includes(error.message) || error instanceof z.ZodError || error instanceof SyntaxError) {
			if (runId) await AiRun.updateOne({_id: runId, actor: req.user.userId}, {$set: {status: "failed"}, $unset: {result: ""}})
			return res.status(502).json({error: "Ассистент вернул неполный или некорректный ответ. Повторите запрос или задайте более узкий вопрос."})
		}
		const policyErrors = new Set([
			"Внешний анализ без выбранного проекта отключён",
			"Внешний AI отключён в настройках проекта",
			"Проект недоступен для AI-анализа",
			"Дневной лимит AI исчерпан",
		])
		if (policyErrors.has(error?.message)) {
			return res.status(error.message === "Дневной лимит AI исчерпан" ? 429 : 403).json({error: error.message})
		}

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
					getOpenAIModel()
				}" недоступна для этого ключа.`,
			})
		}

		res.status(502).json({
			error: "Ассистент временно недоступен, попробуйте позже.",
		})
	}
})

export default router
