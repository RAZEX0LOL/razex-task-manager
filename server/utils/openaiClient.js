import OpenAI from "openai";
import { guardedCompletion } from "./aiGateway.js";

// Клиент создавался в четырёх местах одинаково, и настройку приходилось бы
// править везде. Здесь же учтён обход региональной блокировки: OPENAI_BASE_URL
// уводит запросы на локальный туннель, который доставляет их до настоящего API.
const getOpenAIClient = (provider) => {
  const apiKey = provider ? provider.apiKey : process.env.AI_API_KEY || process.env.OPENAI_API_KEY;

  if (!apiKey) return null;

  const baseURL = provider ? provider.baseURL : process.env.AI_BASE_URL || process.env.OPENAI_BASE_URL;

  const client = new OpenAI({
    apiKey,
    ...(baseURL ? { baseURL } : {}),
    timeout: 45000,
    maxRetries: 0,
  });
  return { chat: { completions: { create: (params, context) => guardedCompletion(client, params, { ...context, endpoint: baseURL }) } } };
};

const getOpenAIModel = () => process.env.AI_MODEL || process.env.OPENAI_MODEL || "gpt-5.4-mini";

const getAssistantConnectionError = (error) => {
  if (error instanceof OpenAI.APIConnectionTimeoutError) {
    return { status: 504, error: "Ассистент не успел ответить за 45 секунд. Повторите запрос." };
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return { status: 503, error: "Не удалось соединиться с сервисом ИИ. Проверьте интернет-соединение и повторите запрос." };
  }
  return null;
};

export { getOpenAIClient, getOpenAIModel, getAssistantConnectionError };
