import { useState } from "react";
import { AIText } from "../components/AIResponse";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { FiCpu, FiDownload, FiSave, FiTrendingUp } from "react-icons/fi";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { toast } from "sonner";
import { Title, Loading } from "../components";
import { useGetProjectsQuery } from "../redux/slices/api/projectApiSlice";
import { useGetTeamAnalyticsQuery, useSaveTeamGoalsMutation, useAnalyzeTeamMutation } from "../redux/slices/api/meetingApiSlice";

const value = (number, suffix = "") => number == null ? "Нет данных" : `${number}${suffix}`;
const Goals = ({ project, goals }) => {
  const [onTimePercent, setOnTimePercent] = useState(goals.onTimePercent);
  const [completionCount, setCompletionCount] = useState(goals.completionCount);
  const [save, { isLoading }] = useSaveTeamGoalsMutation();
  return <form className='flex flex-wrap items-end gap-3' onSubmit={async (event) => {
    event.preventDefault();
    try { await save({ project, onTimePercent: Number(onTimePercent), completionCount: Number(completionCount) }).unwrap(); toast.success("Цели сохранены"); }
    catch (error) { toast.error(error?.data?.message || "Не удалось сохранить цели"); }
  }}>
    <label className='text-sm'>Выполнение в срок, %<input className='ui-input mt-1 w-36' type='number' required min={0} max={100} value={onTimePercent} onChange={(event) => setOnTimePercent(event.target.value)} /></label>
    <label className='text-sm'>Завершённых задач<input className='ui-input mt-1 w-36' type='number' required min={0} max={100000} value={completionCount} onChange={(event) => setCompletionCount(event.target.value)} /></label>
    <button type='submit' disabled={isLoading} className='ui-button ui-button-secondary'><FiSave />Сохранить цели</button>
  </form>;
};
const TeamAnalytics = () => {
  const { user } = useSelector((state) => state.auth);
  const { data: projectData } = useGetProjectsQuery();
  const [selected, setSelected] = useState("");
  const [from, setFrom] = useState(() => new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [analysis, setAnalysis] = useState(null);
  const projects = (projectData?.projects || []).filter((project) => user.isAdmin || user.systemRole === "admin" || (project.owner?._id || project.owner) === user._id || (project.manager?._id || project.manager) === user._id);
  const project = selected || projects[0]?._id || "";
  const params = { project, from, to };
  const periodKey = JSON.stringify(params);
  const { currentData: data, isFetching, error } = useGetTeamAnalyticsQuery(params, { skip: !project || !from || !to });
  const [analyze, { isLoading: analyzing }] = useAnalyzeTeamMutation();
  const exportData = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `team-statistics-${from}-${to}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <div className='space-y-6'>
    <div className='flex flex-wrap justify-between gap-3'><Title title='Аналитика команд' /><button disabled={!data} className='ui-button ui-button-secondary' onClick={exportData}><FiDownload />Экспорт</button></div>
    <div className='grid gap-3 border-y border-line py-4 sm:grid-cols-3'>
      <label className='text-sm'>Команда проекта<select aria-label='Команда проекта' className='ui-input mt-1' value={project} onChange={(event) => setSelected(event.target.value)}><option value=''>Выбрать проект</option>{projects.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
      <label className='text-sm'>Начало периода<input type='date' className='ui-input mt-1' value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
      <label className='text-sm'>Конец периода<input type='date' className='ui-input mt-1' value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label>
    </div>
    {!project ? <p className='text-content-secondary'>Нет проектов под вашим управлением</p> : isFetching ? <Loading /> : error ? <p role='alert' className='text-rose-600'>{error?.data?.message || "Не удалось загрузить статистику"}</p> : data && <>
      <div className='grid grid-cols-2 gap-x-4 gap-y-5 border-b border-line pb-5 lg:grid-cols-4'>
        {[
          ["Завершено за период", data.summary.completed, `Предыдущий период: ${data.previous.completed}`],
          ["Выполнено в срок", value(data.summary.onTimePercent, "%"), `Завершённых задач со сроком: ${data.summary.withDeadline}`],
          ["Сейчас в работе", data.summary.active, `Просрочено: ${data.summary.overdue}`],
          ["Медиана времени выполнения", value(data.summary.medianCycleDays, " дн."), "От создания до завершения"],
        ].map(([label, number, note]) => <div key={label} className='min-w-0'><p className='text-sm text-content-secondary'>{label}</p><p className='mt-2 break-words text-2xl font-semibold'>{number}</p><p className='mt-1 text-xs text-content-secondary'>{note}</p></div>)}
      </div>
      <section className='space-y-4'><h2 className='text-base font-semibold'>Цели KPI</h2><Goals key={`${project}-${data.goals.updatedAt || "default"}`} project={project} goals={data.goals} />
        <div className='grid gap-4 sm:grid-cols-2'>{[
          ["Завершённые задачи", data.summary.completed, data.goals.completionCount],
          ["В срок, %", data.summary.onTimePercent, data.goals.onTimePercent],
        ].map(([label, actual, target]) => <div key={label}><div className='flex justify-between gap-3 text-sm'><span>{label}</span><span>{value(actual)} / {target}</span></div><progress className='mt-2 h-2 w-full accent-teal-600' max={target || 1} value={actual == null ? 0 : Math.min(actual, target || 1)} aria-label={label} /></div>)}</div>
      </section>
      <section className='border-t border-line pt-5'><h2 className='mb-4 flex items-center gap-2 text-base font-semibold'><FiTrendingUp />Динамика завершения</h2><div className='h-64 min-w-0'><ResponsiveContainer width='100%' height='100%'><LineChart data={data.trend}><CartesianGrid strokeDasharray='3 3' opacity={0.3} /><XAxis dataKey='date' tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={32} /><Tooltip /><Line dataKey='completed' name='Завершено' stroke='#0d9488' strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div></section>
      <section className='border-t border-line pt-5'><h2 className='mb-3 text-base font-semibold'>Участники команды</h2><div className='overflow-x-auto'><table className='w-full min-w-[680px] text-left text-sm'><thead className='border-b border-line text-content-secondary'><tr>{["Сотрудник", "Завершено", "В срок", "В работе сейчас", "Просрочено", "План, ч", "Указанный факт, ч"].map((label) => <th className='px-3 py-3 font-medium' key={label}>{label}</th>)}</tr></thead><tbody>{data.members.map((member) => <tr key={member._id} className='border-b border-line'><td className='px-3 py-3'>{member.name}</td><td className='px-3 py-3'>{member.completed}</td><td className='px-3 py-3'>{value(member.onTimePercent, "%")}</td><td className='px-3 py-3'>{member.active}</td><td className='px-3 py-3'>{member.overdue}</td><td className='px-3 py-3'>{value(member.estimateHours)}</td><td className='px-3 py-3'>{member.spentHours}</td></tr>)}</tbody></table></div><p className='mt-3 text-xs text-content-secondary'>Общие задачи учитываются у каждого назначенного участника. Часы относятся ко всей задаче и не являются персональными трудозатратами.</p></section>
      <div className='grid gap-3 border-y border-line py-4 sm:grid-cols-3'><p className='text-sm'>Приёмка завершённых задач: <strong>{data.summary.approved}</strong></p><p className='text-sm'>Сейчас требуют доработки: <strong>{data.summary.changesRequested}</strong></p><p className='text-sm'>Без даты завершения: <strong>{data.summary.unknownCompletionDates}</strong></p></div>
      <section className='space-y-3'><div className='flex flex-wrap items-center justify-between gap-3'><h2 className='text-base font-semibold'>ИИ-анализ показателей</h2><button disabled={analyzing} className='ui-button ui-button-secondary' onClick={async () => {
        try { const result = await analyze(params).unwrap(); setAnalysis({ key: periodKey, reply: result.reply }); }
        catch (failure) { toast.error(failure?.data?.message || "Анализ недоступен"); }
      }}><FiCpu />{analyzing ? "Анализ…" : "Проанализировать"}</button></div>{analysis?.key === periodKey && <AIText>{analysis.reply}</AIText>}</section>
      <details className='border-t border-line pt-4'><summary className='cursor-pointer font-medium'>Завершённые задачи периода ({data.tasks.length})</summary><div className='mt-3 divide-y divide-line'>{data.tasks.map((task) => <Link className='block py-3 text-sm hover:text-brand' to={`/task/${task._id}`} key={task._id}>{task.title}</Link>)}</div></details>
    </>}
  </div>;
};
export default TeamAnalytics;
