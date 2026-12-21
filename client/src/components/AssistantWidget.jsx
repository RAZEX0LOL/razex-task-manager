import clsx from "clsx";
import { Dialog } from "@headlessui/react";
import { useEffect, useRef, useState } from "react";
import { FiCpu, FiSend, FiX, FiCopy, FiTrash2, FiRefreshCw } from "react-icons/fi";
import { toast } from "sonner";
import AIResponse from "./AIResponse";
import { useAskAssistantMutation } from "../redux/slices/api/assistantApiSlice";

const WELCOME = {
  role: "assistant",
  text: "Что посмотрим сегодня?",
};

const SUGGESTIONS = [
  "Какие задачи просрочены?",
  "Что в работе по моим проектам?",
  "На чем сфокусироваться сегодня?",
];

const AssistantWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([WELCOME]);
  const [askAssistant, { isLoading }] = useAskAssistantMutation();
  const feedRef = useRef(null);

  useEffect(() => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight });
  }, [messages, isOpen]);

  const send = async (text, retry = false) => {
    const question = text.trim();

    if (!question || isLoading) return;

    const history = messages.filter((item) => item !== WELCOME && ["user", "assistant"].includes(item.role)).slice(retry ? -9 : -8, retry ? -1 : undefined).map((item) => ({ role: item.role, content: item.text.slice(0, 8000) }));
    setMessages((items) => retry ? items.filter((item) => item.role !== "error") : [...items, { role: "user", text: question }]);
    setDraft("");

    try {
      const res = await askAssistant({ message: question, history }).unwrap();

      setMessages((items) => [
        ...items,
        { role: "assistant", text: res?.reply || "Пустой ответ ассистента.", answer: res?.answer, sources: res?.sources, asOf: res?.asOf },
      ]);
    } catch (error) {
      // Ассистент возвращает { error }, остальной API - { message }.
      const reason =
        error?.data?.error ||
        error?.data?.message ||
        (error?.status === 429
          ? "Слишком много запросов, повторите чуть позже."
          : "Не удалось получить ответ ассистента.");

      setMessages((items) => [...items, { role: "error", text: reason, question }]);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send(draft);
    }
  };

  return (
    <>
      <button
        aria-label='Открыть ассистента'
        className='ui-icon-button text-brand'
        title='Ассистент'
        aria-expanded={isOpen}
        onClick={() => setIsOpen((value) => !value)}
        type='button'
      >
        {isOpen ? <FiX size={22} /> : <FiCpu size={22} />}
      </button>

      {isOpen && (
        <Dialog open onClose={() => setIsOpen(false)} className='relative z-50'>
        <div className='fixed inset-0 bg-black/35' aria-hidden='true' />
        <Dialog.Panel className='fixed inset-y-0 right-0 flex w-full max-w-lg flex-col overflow-hidden border-l border-line bg-surface shadow-2xl'>
          <header className='flex items-center gap-2 border-b border-line px-4 py-3 text-content'>
            <FiCpu className='text-brand' />
            <div className='flex-1'>
              <Dialog.Title className='font-semibold'>Ассистент</Dialog.Title>
            </div>
            <button type='button' className='ui-icon-button' title='Очистить диалог' aria-label='Очистить диалог' disabled={isLoading || messages.length === 1} onClick={() => { setMessages([WELCOME]); setDraft(""); }}><FiTrash2 /></button>
            <button type='button' className='ui-icon-button' aria-label='Закрыть ассистента' onClick={() => setIsOpen(false)}><FiX /></button>
          </header>

          <div className='min-h-0 flex-1 overflow-y-auto p-4' ref={feedRef} role='log' aria-live='polite' aria-relevant='additions' aria-label='Диалог с ассистентом'>
            <div className='flex flex-col gap-3'>
              {messages.map((message, index) => (
                <div
                  className={clsx(
                    "min-w-0 max-w-[94%] rounded-md px-3 py-3 text-sm leading-6 break-words [overflow-wrap:anywhere]",
                    message.role === "user"
                      ? "self-end bg-teal-600 text-white"
                      : message.role === "error"
                        ? "self-start bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-100"
                        : "self-start bg-surface-muted text-content"
                  )}
                  key={`${message.role}-${index}`}
                >
                  {message.role === "assistant" ? <AIResponse answer={message.answer} text={message.text} sources={message.sources} /> : <p className='whitespace-pre-wrap'>{message.text}</p>}
                  {message.role === "assistant" && index > 0 && <div className='mt-3 flex items-center justify-between gap-3 border-t border-line pt-2'>
                    <span className='text-xs text-content-muted'>{message.asOf ? `Данные на ${new Date(message.asOf).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}` : ""}</span>
                    <button className='ui-icon-button h-7 w-7 text-content-secondary' type='button' title='Копировать ответ' aria-label='Копировать ответ' onClick={async () => { try { await navigator.clipboard.writeText(message.text); toast.success("Ответ скопирован"); } catch { toast.error("Не удалось скопировать ответ"); } }}><FiCopy size={14} /></button>
                  </div>}
                  {message.role === "error" && <button className='mt-2 inline-flex items-center gap-2 text-sm underline' type='button' disabled={isLoading} onClick={() => send(message.question, true)}><FiRefreshCw />Повторить</button>}
                </div>
              ))}

              {isLoading && (
                <div className='self-start rounded-md bg-surface-muted px-3 py-2 text-sm text-content-secondary'>
                  Готовлю ответ…
                </div>
              )}
            </div>
          </div>

          {messages.length === 1 && (
            <div className='flex flex-wrap gap-2 px-4 pb-2'>
              {SUGGESTIONS.map((item) => (
                <button
                  className='rounded-md bg-surface-muted px-3 py-1 text-xs font-medium text-content-secondary hover:bg-surface-raised'
                  key={item}
                  onClick={() => send(item)}
                  type='button'
                >
                  {item}
                </button>
              ))}
            </div>
          )}

          <div className='flex gap-2 border-t border-line p-3'>
            <textarea
              className='min-h-11 min-w-0 flex-1 resize-none rounded-md border border-line bg-surface-muted px-3 py-2 text-base text-content outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 md:text-sm'
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder='Ваш вопрос…'
              aria-label='Вопрос ассистенту'
              rows={2}
              maxLength={4000}
              value={draft}
            />
            <button
              aria-label='Отправить'
              className='ui-button ui-button-primary h-11 w-11 shrink-0'
              disabled={isLoading || !draft.trim()}
              onClick={() => send(draft)}
              type='button'
            >
              <FiSend />
            </button>
          </div>
        </Dialog.Panel>
        </Dialog>
      )}
    </>
  );
};

export default AssistantWidget;
