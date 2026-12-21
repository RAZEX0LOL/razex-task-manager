import clsx from "clsx";
import {useEffect, useMemo, useRef, useState} from "react";
import {
  FiArrowLeft,
  FiEdit3,
  FiMessageCircle,
  FiPaperclip,
  FiPlus,
  FiSearch,
  FiSend,
  FiUsers,
  FiPhone,
} from "react-icons/fi";
import {useSelector} from "react-redux";
import {Link} from "react-router-dom";
import {toast} from "sonner";
import {EmptyState, Loading, ModalWrapper, Title} from "../components";
import {
  useCreateConversationMutation,
  useGetConversationContactsQuery,
  useGetConversationMessagesQuery,
  useGetConversationsQuery,
  useMarkConversationReadMutation,
  useSendConversationMessageMutation,
} from "../redux/slices/api/conversationApiSlice";
import {formatDate, getInitials} from "../utils";
import {isImageAsset, resolveAssetUrl, uploadFiles} from "../utils/uploads";

const MAX_ATTACHMENTS = 10;
const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;

const formatFileSize = (size) =>
  size >= 1024 * 1024
    ? `${(size / (1024 * 1024)).toFixed(1)} МБ`
    : `${Math.max(1, Math.round(size / 1024))} КБ`;

// Картинки показываем сразу, остальное — ссылкой с именем и размером.
const MessageAttachments = ({ attachments, isMine }) => {
  if (!attachments?.length) return null;

  return (
    <div className='mt-2 flex flex-col gap-2'>
      {attachments.map((attachment) => {
        const url = resolveAssetUrl(attachment.url);

        if (isImageAsset(attachment.url)) {
          return (
            <a href={url} key={attachment.url} rel='noreferrer' target='_blank'>
              <img
                alt={attachment.name}
                className='max-h-60 w-auto max-w-full rounded-md object-cover'
                loading='lazy'
                src={url}
              />
            </a>
          );
        }

        return (
          <a
            className={clsx(
              "flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:underline",
              isMine ? "bg-brand-soft text-content" : "border border-line bg-surface text-content"
            )}
            href={url}
            key={attachment.url}
            rel='noreferrer'
            target='_blank'
          >
            <FiPaperclip className='shrink-0' />
            <span className='truncate'>{attachment.name}</span>
            <span className='shrink-0 opacity-70'>{formatFileSize(attachment.size)}</span>
          </a>
        );
      })}
    </div>
  );
};

const getConversationTitle = (conversation, currentUserId) => {
  if (conversation?.title) return conversation.title;

  return (conversation?.participants || [])
    .filter((participant) => participant._id !== currentUserId)
    .map((participant) => participant.name)
    .join(", ") || "Беседа";
};

const formatMessageDate = (value) => {
  if (!value) return "";

  const date = new Date(value);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return date.toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return formatDate(date);
};

const CreateConversationModal = ({ onClose, onCreated, open }) => {
  const [contactSearch, setContactSearch] = useState("");
  const [message, setMessage] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [title, setTitle] = useState("");
  const { data, isFetching } = useGetConversationContactsQuery(contactSearch);
  const [createConversation, { isLoading }] = useCreateConversationMutation();
  const contacts = data?.contacts || [];

  const toggleContact = (id) => {
    setSelectedIds((items) =>
      items.includes(id) ? items.filter((item) => item !== id) : [...items, id]
    );
  };

  const submit = async (event) => {
    event.preventDefault();

    if (!selectedIds.length) {
      toast.error("Выберите хотя бы одного участника");
      return;
    }

    try {
      const res = await createConversation({
        message,
        participantIds: selectedIds,
        title,
      }).unwrap();
      toast.success("Беседа создана");
      onCreated(res.conversation);
      onClose();
      setMessage("");
      setSelectedIds([]);
      setTitle("");
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось создать беседу");
    }
  };

  return (
    <ModalWrapper maxWidth='sm:max-w-2xl' onClose={onClose} open={open}>
      <form className='flex flex-col gap-4' onSubmit={submit}>
        <div className='flex items-center gap-2 text-content'>
          <FiEdit3 />
          <h3 className='text-lg font-semibold'>Новая беседа</h3>
        </div>

        <label className='flex flex-col gap-2 text-sm text-content-secondary'>
          Название беседы
          <input
            className='ui-input'
            onChange={(event) => setTitle(event.target.value)}
            placeholder='Необязательно для личной переписки'
            value={title}
          />
        </label>

        <div>
          <label className='text-sm text-content-secondary'>Участники</label>
          <div className='mt-2 flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 focus-within:border-teal-500 focus-within:ring-4 focus-within:ring-teal-500/10'>
            <FiSearch className='text-content-muted' />
            <input
              className='flex-1 bg-transparent text-sm text-content outline-none placeholder:text-content-muted'
              onChange={(event) => setContactSearch(event.target.value)}
              placeholder='Поиск по имени, роли или email'
              value={contactSearch}
            />
          </div>

          <div className='mt-3 max-h-64 overflow-y-auto rounded-md border border-line'>
            {isFetching ? (
              <div className='p-4'>
                <Loading />
              </div>
            ) : contacts.length ? (
              contacts.map((contact) => (
                <button
                  className={clsx(
                    "flex w-full items-center justify-between gap-3 border-b border-line px-3 py-3 text-left hover:bg-surface-raised",
                    selectedIds.includes(contact._id) && "bg-teal-50 dark:bg-teal-500/10"
                  )}
                  key={contact._id}
                  onClick={() => toggleContact(contact._id)}
                  type='button'
                >
                  <div className='flex items-center gap-3'>
                    <div className='flex h-9 w-9 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white'>
                      {getInitials(contact.name)}
                    </div>
                    <div>
                      <p className='font-semibold text-content'>{contact.name}</p>
                      <p className='text-xs text-content-muted'>
                        {contact.title} · {contact.email}
                      </p>
                    </div>
                  </div>
                  <span
                    className={clsx(
                      "rounded-full px-2 py-1 text-xs",
                      selectedIds.includes(contact._id)
                        ? "bg-teal-600 text-white"
                        : "bg-surface-muted text-content-secondary"
                    )}
                  >
                    {selectedIds.includes(contact._id) ? "Выбран" : "Выбрать"}
                  </span>
                </button>
              ))
            ) : (
              <p className='p-4 text-sm text-content-muted'>Контакты не найдены</p>
            )}
          </div>
        </div>

        <label className='flex flex-col gap-2 text-sm text-content-secondary'>
          Первое сообщение
          <textarea
            className='ui-input min-h-24'
            onChange={(event) => setMessage(event.target.value)}
            placeholder='Можно оставить пустым'
            value={message}
          />
        </label>

        <div className='flex justify-end gap-3'>
          <button
            className='ui-button ui-button-secondary'
            onClick={onClose}
            type='button'
          >
            Отмена
          </button>
          <button
            className='ui-button ui-button-primary disabled:opacity-60'
            disabled={isLoading}
            type='submit'
          >
            {isLoading ? "Создание..." : "Создать"}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
};

const Messages = () => {
  const { user } = useSelector((state) => state.auth);
  const [activeId, setActiveId] = useState("");
  const [drafts, setDrafts] = useState({});
  const draft = drafts[activeId] || "";
  const setDraft = (value) => setDrafts((previous) => ({ ...previous, [activeId]: value }));
  const [attachmentsByConversation, setAttachmentsByConversation] = useState({});
  const pendingFiles = attachmentsByConversation[activeId] || [];
  const setPendingFiles = (value) => setAttachmentsByConversation((previous) => ({ ...previous, [activeId]: typeof value === "function" ? value(previous[activeId] || []) : value }));
  const [conversationSearch, setConversationSearch] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(
    () => typeof document === "undefined" || document.visibilityState === "visible"
  );
  const fileInputRef = useRef(null);
  const {
    data,
    isLoading,
    refetch: refetchConversations,
  } = useGetConversationsQuery();
  const conversations = useMemo(() => data?.conversations || [], [data?.conversations]);
  const visibleConversations = conversations.filter((conversation) =>
    getConversationTitle(conversation, user?._id)
      .toLocaleLowerCase("ru")
      .includes(conversationSearch.trim().toLocaleLowerCase("ru"))
  );
  const {
    data: messageData,
    isFetching: isMessagesFetching,
    refetch: refetchMessages,
  } = useGetConversationMessagesQuery(activeId, { skip: !activeId });
  const [sendMessage, { isLoading: isSending }] = useSendConversationMessageMutation();
  const [markConversationRead] = useMarkConversationReadMutation();
  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation._id === activeId),
    [activeId, conversations]
  );
  const messages = useMemo(() => messageData?.messages || [], [messageData?.messages]);
  const messagesEndRef = useRef(null);

  // Лента открывается и обновляется на самом свежем сообщении, а не на самом старом.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [activeId, messages.length]);

  useEffect(() => {
    const sync = () => setIsTabVisible(document.visibilityState === "visible");

    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);

    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  // Прочитанной беседу делает не загрузка сообщений, а человек, который на неё
  // смотрит. Иначе свёрнутая вкладка гасила уведомление за доли секунды после
  // прихода сообщения, и его никто не успевал увидеть.
  useEffect(() => {
    if (!activeId || !isTabVisible) return;
    if (!activeConversation?.unreadCount) return;

    markConversationRead(activeId);
  }, [activeId, activeConversation?.unreadCount, isTabVisible, markConversationRead]);

  const handleFilesSelected = (event) => {
    const selected = Array.from(event.target.files || []);

    // Поле сбрасываем сразу: иначе повторный выбор того же файла не сработает.
    event.target.value = "";

    const tooBig = selected.find((file) => file.size > MAX_ATTACHMENT_SIZE);

    if (tooBig) {
      toast.error(`Файл «${tooBig.name}» больше 5 МБ`);
      return;
    }

    setPendingFiles((current) => {
      const merged = [...current, ...selected];

      if (merged.length > MAX_ATTACHMENTS) {
        toast.error(`За раз можно приложить не больше ${MAX_ATTACHMENTS} файлов`);
        return merged.slice(0, MAX_ATTACHMENTS);
      }

      return merged;
    });
  };

  const removePendingFile = (index) =>
    setPendingFiles((current) => current.filter((_, position) => position !== index));

  const submitMessage = async (event) => {
    event.preventDefault();

    const text = draft.trim();

    // Сообщение может состоять из одних файлов.
    if ((!text && !pendingFiles.length) || !activeId) return;

    try {
      setIsUploading(true);

      const attachments = pendingFiles.length ? await uploadFiles(pendingFiles) : [];

      await sendMessage({ id: activeId, text, attachments }).unwrap();
      setDraft("");
      setPendingFiles([]);
      await refetchMessages();
      await refetchConversations();
    } catch (error) {
      toast.error(
        error?.data?.message || error?.message || "Не удалось отправить сообщение"
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleDraftKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitMessage(event);
    }
  };

  const handleConversationCreated = async (conversation) => {
    await refetchConversations();
    setActiveId(conversation._id);
  };

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <>
      <div className='flex h-[calc(100dvh-112px)] min-h-[420px] flex-col gap-5'>
        <div className='flex flex-col gap-4 md:flex-row md:items-center md:justify-between'>
          <div>
            <Title title='Сообщения' />
          </div>
          <button
            className='ui-button ui-button-primary md:w-fit'
            onClick={() => setIsCreateOpen(true)}
            type='button'
          >
            <FiPlus />
            Новая беседа
          </button>
        </div>

        <div className='grid min-h-0 flex-1 grid-cols-1 border-y border-line md:grid-cols-[280px_minmax(0,1fr)]'>
          <aside className={clsx('min-h-0 flex-col overflow-hidden md:flex md:border-r md:border-line', activeId ? 'hidden' : 'flex')}>
            <div className='border-b border-line p-4'>
              <div className='flex items-center gap-2 text-content'>
                <FiMessageCircle />
                <h3 className='font-semibold'>Беседы</h3>
              </div>
              <input type='search' aria-label='Найти беседу' placeholder='Найти беседу…' className='ui-input mt-3' value={conversationSearch} onChange={(event) => setConversationSearch(event.target.value)} />
            </div>

            <div className='min-h-0 flex-1 overflow-y-auto'>
              {visibleConversations.length ? (
                visibleConversations.map((conversation) => (
                  <button
                    className={clsx(
                      "flex w-full gap-3 border-b border-line p-4 text-left last:border-0 hover:bg-surface-muted",
                      conversation._id === activeId && "bg-brand-soft"
                    )}
                    key={conversation._id}
                    onClick={() => setActiveId(conversation._id)}
                    type='button'
                  >
                    <div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white'>
                      {conversation.type === "group" ? (
                        <FiUsers />
                      ) : (
                        getInitials(getConversationTitle(conversation, user?._id))
                      )}
                    </div>
                    <div className='min-w-0 flex-1'>
                      <div className='flex items-center justify-between gap-2'>
                        <p className='truncate font-semibold text-content'>
                          {getConversationTitle(conversation, user?._id)}
                        </p>
                        {conversation.unreadCount > 0 && (
                          <span className='rounded-md bg-teal-600 px-2 py-0.5 text-xs font-semibold text-white'>
                            {conversation.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className='mt-1 truncate text-sm text-content-muted'>
                        {conversation.lastMessage?.text || "Сообщений пока нет"}
                      </p>
                      <p className='mt-1 text-xs text-content-secondary'>
                        {formatMessageDate(conversation.lastMessage?.createdAt)}
                      </p>
                    </div>
                  </button>
                ))
              ) : (
                <div className='p-6 text-center text-sm text-content-muted'>
                  {conversationSearch.trim() ? "Беседы не найдены" : "Бесед пока нет"}
                </div>
              )}
            </div>
          </aside>

          <section className={clsx('min-h-0 min-w-0 flex-col overflow-hidden md:flex', activeId ? 'flex' : 'hidden')}>
            {activeConversation ? (
              <>
                <div className='flex items-center gap-3 border-b border-line p-4'>
                  <Link to={`/meetings?conversation=${activeId}`} className='ui-icon-button' title='Создать встречу' aria-label='Создать встречу'><FiPhone /></Link>
                  <button type='button' onClick={() => setActiveId("")} className='ui-icon-button md:hidden' aria-label='Назад к беседам'><FiArrowLeft /></button>
                  <div className='min-w-0'>
                  <h3 className='font-semibold text-content'>
                    {getConversationTitle(activeConversation, user?._id)}
                  </h3>
                  <p className='mt-1 text-sm text-content-muted'>
                    Участников: {(activeConversation.participants || []).length}
                  </p>
                  </div>
                </div>

                <div className='min-h-0 flex-1 overflow-y-auto p-4'>
                  {isMessagesFetching && !messages.length ? (
                    <Loading />
                  ) : messages.length ? (
                    <div className='flex flex-col gap-3'>
                      {messages.map((message) => {
                        const isMine = message.sender?._id === user?._id;

                        return (
                          <div
                            className={clsx(
                              "flex",
                              isMine ? "justify-end" : "justify-start"
                            )}
                            key={message._id}
                          >
                            <div
                              className={clsx(
                                "min-w-0 max-w-[88%] rounded-lg px-4 py-3 md:max-w-[75%]",
                                isMine
                                  ? "bg-brand-soft text-content"
                                  : "bg-surface-muted text-content"
                              )}
                            >
                              {!isMine && (
                                <p className='mb-1 text-xs font-semibold text-teal-600 dark:text-teal-200'>
                                  {message.sender?.name || "Пользователь"}
                                </p>
                              )}
                              {message.text && (
                                <p className='whitespace-pre-wrap text-sm leading-6'>
                                  {message.text}
                                </p>
                              )}
                              <MessageAttachments
                                attachments={message.attachments}
                                isMine={isMine}
                              />
                              <p
                                className={clsx(
                                  "mt-2 text-right text-xs",
                                  "text-content-muted"
                                )}
                              >
                                {formatMessageDate(message.createdAt)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </div>
                  ) : (
                    <div className='flex h-full items-center justify-center text-sm text-content-muted'>
                      Сообщений пока нет.
                    </div>
                  )}
                </div>

                <form
                  className='flex flex-col gap-3 border-t border-line py-3 md:p-4'
                  onSubmit={submitMessage}
                >
                  {pendingFiles.length > 0 && (
                    <div className='flex flex-col gap-2'>
                      {pendingFiles.map((file, index) => (
                        <div
                          className='flex items-center justify-between gap-3 rounded-md bg-surface-muted px-3 py-2 text-sm text-content-secondary'
                          key={`${file.name}-${index}`}
                        >
                          <span className='truncate'>
                            {file.name} · {formatFileSize(file.size)}
                          </span>
                          <button
                            className='shrink-0 text-rose-400 hover:text-rose-300'
                            onClick={() => removePendingFile(index)}
                            type='button'
                          >
                            Убрать
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className='flex items-end gap-2'>
                    <input
                      className='hidden'
                      multiple
                      onChange={handleFilesSelected}
                      ref={fileInputRef}
                      type='file'
                    />
                    <button
                      className='ui-icon-button h-10 w-10 shrink-0 disabled:opacity-60'
                      disabled={isUploading || isSending}
                      onClick={() => fileInputRef.current?.click()}
                      title='Прикрепить файл'
                      type='button'
                    >
                      <FiPaperclip />
                    </button>
                    <textarea
                      className='min-h-10 min-w-0 flex-1 resize-none rounded-md border border-line bg-surface px-3 py-2 text-base text-content outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 md:text-sm'
                      aria-label='Сообщение'
                      rows={2}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={handleDraftKeyDown}
                      placeholder='Сообщение…'
                      value={draft}
                    />
                    <button
                      className='ui-button ui-button-primary h-10 w-10 shrink-0 px-0 disabled:opacity-60 md:w-auto md:px-4'
                      aria-label={isUploading ? "Загрузка вложений" : "Отправить"}
                      title={isUploading ? "Загрузка вложений" : "Отправить"}
                      disabled={
                        isSending ||
                        isUploading ||
                        (!draft.trim() && !pendingFiles.length)
                      }
                      type='submit'
                    >
                      <FiSend />
                      <span className='hidden md:inline'>{isUploading ? "Загрузка..." : "Отправить"}</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <EmptyState
                action={{ label: "Новая беседа", onClick: () => setIsCreateOpen(true) }}
                className='h-full justify-center bg-transparent'
                icon={<FiMessageCircle />}
                title='Выберите беседу или создайте новую'
              />
            )}
          </section>
        </div>
      </div>

      <CreateConversationModal
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleConversationCreated}
        open={isCreateOpen}
      />
    </>
  );
};

export default Messages;
