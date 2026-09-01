import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { FiCpu, FiSend, FiX } from "react-icons/fi";
import { useAskAssistantMutation } from "../redux/slices/api/assistantApiSlice";

const WELCOME = {
  role: "assistant",
  text: "Спросите про ваши проекты, сроки или задачи. Я отвечаю по данным, доступным вашей роли.",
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

  const send = async (text) => {
    const question = text.trim();

    if (!question || isLoading) return;

    setMessages((items) => [...items, { role: "user", text: question }]);
    setDraft("");

    try {
      const res = await askAssistant(question).unwrap();

      setMessages((items) => [
        ...items,
        { role: "assistant", text: res?.reply || "Пустой ответ ассистента." },
      ]);
    } catch (error) {
      // Ассистент возвращает { error }, остальной API - { message }.
      const reason =
        error?.data?.error ||
        error?.data?.message ||
        (error?.status === 429
          ? "Слишком много запросов, повторите чуть позже."
          : "Не удалось получить ответ ассистента.");

      setMessages((items) => [...items, { role: "error", text: reason }]);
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
        className='fixed bottom-6 right-6 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-violet-600 text-white shadow-lg transition hover:bg-violet-500'
        onClick={() => setIsOpen((value) => !value)}
        type='button'
      >
        {isOpen ? <FiX size={22} /> : <FiCpu size={22} />}
      </button>

      {isOpen && (
        <div className='fixed bottom-24 right-6 z-20 flex h-[520px] w-[min(92vw,380px)] flex-col overflow-hidden rounded-lg bg-surface shadow-2xl ring-1 ring-black/20'>
          <header className='flex items-center gap-2 border-b border-line px-4 py-3 text-content'>
            <FiCpu className='text-violet-400' />
            <div>
              <p className='font-semibold'>Ассистент</p>
              <p className='text-xs text-content-muted'>Контекст: ваши проекты и задачи</p>
            </div>
          </header>

          <div className='flex-1 overflow-y-auto p-4' ref={feedRef}>
            <div className='flex flex-col gap-3'>
              {messages.map((message, index) => (
                <div
                  className={clsx(
                    "max-w-[85%] rounded-md px-3 py-2 text-sm leading-6 whitespace-pre-wrap",
                    message.role === "user"
                      ? "self-end bg-blue-600 text-white"
                      : message.role === "error"
                        ? "self-start bg-rose-950/40 text-rose-100"
                        : "self-start bg-surface-muted text-content"
                  )}
                  key={`${message.role}-${index}`}
                >
                  {message.text}
                </div>
              ))}

              {isLoading && (
                <div className='self-start rounded-md bg-surface-muted px-3 py-2 text-sm text-content-secondary'>
                  Думаю...
                </div>
              )}
            </div>
          </div>

          {messages.length === 1 && (
            <div className='flex flex-wrap gap-2 px-4 pb-2'>
              {SUGGESTIONS.map((item) => (
                <button
                  className='rounded-full bg-surface-raised px-3 py-1 text-xs text-content-secondary hover:bg-surface-raised'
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
              className='min-h-11 flex-1 resize-none rounded-md border border-line bg-surface-muted px-3 py-2 text-sm text-content outline-none focus:border-violet-500'
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder='Ваш вопрос... (Enter — отправить)'
              rows={1}
              value={draft}
            />
            <button
              aria-label='Отправить'
              className='flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-60'
              disabled={isLoading || !draft.trim()}
              onClick={() => send(draft)}
              type='button'
            >
              <FiSend />
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default AssistantWidget;
