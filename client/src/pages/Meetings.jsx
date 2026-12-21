import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { FiArrowLeft, FiPhone, FiPlus, FiCpu, FiCircle, FiCheck, FiDownload } from "react-icons/fi";
import { Title, Loading } from "../components";
import MeetingRoom from "../components/MeetingRoom";
import { useGetMeetingsQuery, useGetMeetingQuery, useCreateMeetingMutation, useMeetingActionMutation } from "../redux/slices/api/meetingApiSlice";
import { useGetConversationsQuery } from "../redux/slices/api/conversationApiSlice";
import { useGetProjectsQuery, useGetProjectQuery } from "../redux/slices/api/projectApiSlice";
import { resolveAssetUrl } from "../utils/uploads";

const processingLabels = { idle: "Без протокола", queued: "В очереди", transcribing: "Распознавание речи", analyzing: "Анализ разговора", ready: "Протокол готов", failed: "Ошибка обработки" };
const recordingLabels = { none: "Без записи", starting: "Запуск записи", recording: "Идёт запись", stopping: "Сохранение записи", ready: "Запись готова", failed: "Ошибка записи" };

const ProposedTask = ({ item, index, meeting, users }) => {
  const [title, setTitle] = useState(item.title);
  const [assignee, setAssignee] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [created, setCreated] = useState(null);
  const [action, { isLoading }] = useMeetingActionMutation();
  return <form className='border-b border-line py-4' onSubmit={async (event) => {
    event.preventDefault();
    try { const result = await action({ id: meeting._id, action: "tasks", index, title, assignee, dueDate }).unwrap(); setCreated(result.task); toast.success("Задача создана"); }
    catch (error) { toast.error(error?.data?.message || "Не удалось создать задачу"); }
  }}>
    <p className='text-sm font-medium'>{item.title}</p><blockquote className='mt-2 border-l-2 border-line pl-3 text-sm text-content-secondary'>{item.source}</blockquote>
    {item.assignee && <p className='mt-2 text-xs text-content-secondary'>Упоминание исполнителя: {item.assignee}</p>}
    {item.dueDate && <p className='text-xs text-content-secondary'>Упоминание срока: {item.dueDate}</p>}
    {created ? <Link className='ui-button ui-button-secondary mt-3' to={`/task/${created._id}`}><FiCheck />Открыть задачу</Link> : users?.length > 0 && <div className='mt-3 grid gap-3 sm:grid-cols-2'>
      <label className='text-xs'>Задача<input className='ui-input mt-1' required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className='text-xs'>Исполнитель<select className='ui-input mt-1' required value={assignee} onChange={(event) => setAssignee(event.target.value)}><option value=''>Выбрать</option>{users.map((user) => <option key={user._id} value={user._id}>{user.name}</option>)}</select></label>
      <label className='text-xs'>Срок<input type='date' className='ui-input mt-1' value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
      <button disabled={isLoading} className='ui-button ui-button-primary self-end' type='submit'><FiPlus />Подтвердить задачу</button>
    </div>}
  </form>;
};

const MeetingDetail = ({ id }) => {
  const { user } = useSelector((state) => state.auth);
  const { data, isLoading, error } = useGetMeetingQuery(id, { pollingInterval: 10000 });
  const [action, { isLoading: busy }] = useMeetingActionMutation();
  const [connection, setConnection] = useState(null);
  const [text, setText] = useState("");
  const meeting = data?.meeting;
  const { data: projectData } = useGetProjectQuery(meeting?.project?._id, { skip: !meeting?.project?._id });
  if (isLoading) return <Loading />;
  if (error || !meeting) return <p role='alert'>{error?.data?.message || "Встреча недоступна"}</p>;
  const own = meeting.participants.find((item) => item.user?._id === user._id);
  const host = meeting.createdBy === user._id;
  const allConsent = meeting.participants.every((item) => item.consentAt);
  const project = projectData?.project;
  const canManage = project && (user.isAdmin || user.systemRole === "admin" || project.owner?._id === user._id || project.manager?._id === user._id);
  const members = [...new Map([project?.owner, project?.manager, ...(project?.members || [])].filter((item) => item?._id).map((item) => [item._id, item])).values()];
  const perform = async (kind, body = {}) => {
    try { const result = await action({ id, action: kind, ...body }).unwrap(); if (kind === "join") setConnection(result); if (kind === "end") setConnection(null); return result; }
    catch (failure) { toast.error(failure?.data?.message || "Не удалось выполнить действие"); return null; }
  };
  return <div className='space-y-5'>
    <Link to='/meetings' className='inline-flex items-center gap-2 text-sm text-content-secondary'><FiArrowLeft />Встречи</Link>
    <div className='flex flex-wrap items-start justify-between gap-4'><div><Title title={meeting.title} /><p className='mt-2 text-sm text-content-secondary'>{meeting.project?.name || "Встреча беседы"} · {meeting.status === "live" ? "Открыта" : "Завершена"}</p></div>
      <div className='flex flex-wrap gap-2'>{meeting.status === "live" && !connection && <button disabled={busy} className='ui-button ui-button-primary' onClick={() => perform("join")}><FiPhone />Присоединиться</button>}{host && meeting.status === "live" && <button disabled={busy} className='ui-button ui-button-secondary' onClick={() => perform("end")}>Завершить встречу</button>}</div>
    </div>
    {connection && meeting.status === "live" && <MeetingRoom connection={connection} onLeave={() => setConnection(null)} />}
    <section className='border-y border-line py-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'><h2 className='flex items-center gap-2 text-base font-semibold'><FiCpu />Ассистент встречи</h2><span className={`text-sm ${meeting.recording.status === "recording" ? "text-rose-600" : "text-content-secondary"}`}>{recordingLabels[meeting.recording.status]} · {processingLabels[meeting.processing.status]}</span></div>
      <div className='my-3 flex flex-wrap gap-3'>{meeting.participants.map((item) => <span key={item._id} className='inline-flex items-center gap-1 text-sm text-content-secondary'>{item.consentAt ? <FiCheck className='text-emerald-600' /> : <FiCircle />}{item.user?.name || "Участник"}</span>)}</div>
      {meeting.status === "live" && meeting.recording.status === "none" && <div className='flex flex-wrap gap-3'>
        <label className='flex min-w-0 items-start gap-2 text-sm'><input type='checkbox' className='mt-1' checked={Boolean(own?.consentAt)} disabled={busy || Boolean(own?.consentAt)} onChange={() => perform("consent", { agree: true })} />Согласен на запись разговора и обработку расшифровки выбранной моделью ИИ</label>
        {host && <button disabled={busy || !allConsent} className='ui-button ui-button-secondary' onClick={() => perform("record")}><FiCpu />Добавить ИИ-ассистента</button>}
      </div>}
      {meeting.recording.error && <p role='alert' className='mt-3 text-sm text-rose-600'>{meeting.recording.error}</p>}
      {meeting.processing.error && <p role='alert' className='mt-3 text-sm text-rose-600'>{meeting.processing.error}</p>}
      {meeting.status === "ended" && host && ["idle", "failed"].includes(meeting.processing.status) && <div className='mt-4 space-y-3'>
        <details><summary className='cursor-pointer text-sm'>Импорт расшифровки</summary><textarea aria-label='Расшифровка встречи' className='ui-input mt-3 min-h-32' maxLength={100000} value={text} onChange={(event) => setText(event.target.value)} /><button disabled={busy || !text.trim()} className='ui-button ui-button-secondary mt-2' onClick={() => perform("transcript", { text })}>Сохранить расшифровку</button></details>
        <button disabled={busy || !allConsent || (!meeting.transcript && meeting.recording.status !== "ready")} className='ui-button ui-button-primary' onClick={() => perform("process")}><FiCpu />{meeting.processing.status === "failed" ? "Повторить обработку" : "Составить протокол"}</button>
      </div>}
      {meeting.recording.status === "ready" && <a href={resolveAssetUrl(`/api/meeting/${id}/recording`)} className='ui-button ui-button-secondary mt-3'><FiDownload />Скачать запись</a>}
    </section>
    {meeting.analysis && <section className='space-y-5'><h2 className='text-lg font-semibold'>Протокол встречи</h2><p className='whitespace-pre-wrap text-sm leading-6'>{meeting.analysis.summary}</p>
      {[ ["decisions", "Решения"], ["questions", "Открытые вопросы"], ["risks", "Риски"] ].map(([key, label]) => <div key={key}><h3 className='font-semibold'>{label}</h3>{meeting.analysis[key].length ? meeting.analysis[key].map((item, index) => <div className='border-b border-line py-3' key={index}><p className='text-sm'>{item.text}</p><blockquote className='mt-2 border-l-2 border-line pl-3 text-xs text-content-secondary'>{item.source}</blockquote></div>) : <p className='mt-2 text-sm text-content-secondary'>Не зафиксированы</p>}</div>)}
      <div><h3 className='font-semibold'>Предложения задач</h3>{meeting.analysis.tasks.length ? meeting.analysis.tasks.map((item, index) => <ProposedTask key={index} item={item} index={index} meeting={meeting} users={canManage ? members : []} />) : <p className='mt-2 text-sm text-content-secondary'>Нет предложений</p>}</div>
    </section>}
    {meeting.transcript && <details className='border-t border-line pt-4'><summary className='cursor-pointer font-medium'>Расшифровка</summary><p className='mt-3 whitespace-pre-wrap text-sm leading-6'>{meeting.transcript}</p></details>}
  </div>;
};

const Meetings = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data, isLoading, error } = useGetMeetingsQuery();
  const { data: conversations } = useGetConversationsQuery();
  const { data: projects } = useGetProjectsQuery();
  const [title, setTitle] = useState("");
  const [conversation, setConversation] = useState(params.get("conversation") || "");
  const [project, setProject] = useState("");
  const [create, { isLoading: creating }] = useCreateMeetingMutation();
  if (id) return <MeetingDetail key={id} id={id} />;
  return <div className='space-y-6'><Title title='Встречи' />
    <form className='grid items-end gap-3 border-y border-line py-5 sm:grid-cols-2 lg:grid-cols-4' onSubmit={async (event) => {
      event.preventDefault();
      try { const result = await create({ title, conversation, project }).unwrap(); navigate(`/meetings/${result.meeting._id}`); }
      catch (failure) { toast.error(failure?.data?.message || "Не удалось создать встречу"); }
    }}>
      <label className='text-sm'>Название<input className='ui-input mt-1' required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className='text-sm'>Беседа<select className='ui-input mt-1' required value={conversation} onChange={(event) => setConversation(event.target.value)}><option value=''>Выбрать беседу</option>{conversations?.conversations?.map((item) => <option value={item._id} key={item._id}>{item.title || item.participants.map((person) => person.name).join(", ")}</option>)}</select></label>
      <label className='text-sm'>Проект<select className='ui-input mt-1' value={project} onChange={(event) => setProject(event.target.value)}><option value=''>Без проекта</option>{projects?.projects?.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
      <button disabled={creating} type='submit' className='ui-button ui-button-primary'><FiPlus />Создать встречу</button>
    </form>
    {data?.configured === false && <p role='status' className='text-sm text-amber-700 dark:text-amber-300'>Звонки недоступны: медиасервер не настроен.</p>}
    {data?.configured && data.available === false && <p role='status' className='text-sm text-amber-700 dark:text-amber-300'>Медиасервер не отвечает. Новые звонки пока недоступны; сохранённые протоколы можно открыть.</p>}
    {isLoading ? <Loading /> : error ? <p role='alert'>{error?.data?.message || "Не удалось загрузить встречи"}</p> : !data?.meetings?.length ? <p className='py-8 text-content-secondary'>Пока нет встреч</p> : <div className='grid gap-3 md:grid-cols-2'>{data.meetings.map((meeting) => <Link to={`/meetings/${meeting._id}`} key={meeting._id} className='min-w-0 rounded-md border border-line p-4 hover:bg-surface-muted'><div className='flex items-start gap-3'><FiPhone className='mt-1 shrink-0 text-brand' /><div className='min-w-0'><h2 className='break-words font-semibold'>{meeting.title}</h2><p className='mt-1 text-sm text-content-secondary'>{meeting.status === "live" ? "Открыта" : "Завершена"} · {processingLabels[meeting.processing.status]}</p><p className='mt-2 text-xs text-content-secondary'>{new Date(meeting.createdAt).toLocaleString("ru-RU")} · Участников: {meeting.participants.length}</p></div></div></Link>)}</div>}
  </div>;
};
export default Meetings;
