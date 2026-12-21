import {Dialog} from "@headlessui/react";
import {useState} from "react";
import {useForm} from "react-hook-form";
import {BiImages} from "react-icons/bi";
import {
  FiAlertTriangle,
  FiCpu,
  FiPaperclip,
  FiPlus,
  FiUserCheck,
} from "react-icons/fi";
import {useSelector} from "react-redux";
import {useNavigate} from "react-router-dom";
import {toast} from "sonner";
import {
  useCreateTaskMutation,
  useSuggestTaskMutation as useSuggestTaskAssignmentMutation,
  useUpdateTaskMutation,
} from "../../redux/slices/api/taskApiSlice";
import {useGetProjectsQuery} from "../../redux/slices/api/projectApiSlice";
import {canManageWork, dateFormatter, isClient} from "../../utils";
import {getAssetName, isImageAsset, resolveAssetUrl, uploadFiles} from "../../utils/uploads";
import Button from "../Button";
import Loading from "../Loading";
import ModalWrapper from "../ModalWrapper";
import SelectList from "../SelectList";
import Textbox from "../Textbox";
import UserList from "./UsersSelect";

const LISTS = ["TODO", "IN PROGRESS", "COMPLETED"];
const PRIORIRY = ["HIGH", "MEDIUM", "NORMAL", "LOW"];

const MATCH_TONE = {
  high: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200",
  medium: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200",
  low: "border-line bg-surface-muted text-content-secondary",
};

const normalizeIds = (items) =>
  (Array.isArray(items) ? items : [])
    .map((item) => item?._id || item)
    .filter(Boolean);

const mergeIds = (items, item) => [
  ...new Set([...normalizeIds(items), item?._id || item].filter(Boolean)),
];

const formatPercent = (value) => `${Math.round((Number(value) || 0) * 100)}%`;

const formatDateSafe = (value) =>
  value ? new Date(value).toLocaleDateString("ru-RU") : "не указан";

const formatSkills = (skills = []) =>
  skills
    .map((skill) => (typeof skill === "string" ? skill : skill?.name))
    .filter(Boolean);

const DuplicateTasksModal = ({ duplicates, onClose }) => {
  const navigate = useNavigate();

  return (
    <ModalWrapper open onClose={onClose}>
      <div className='relative p-2'>
        <button
          aria-label='Закрыть'
          className='absolute right-0 top-0 text-xl text-content-secondary hover:text-content'
          onClick={onClose}
          type='button'
        >
          ×
        </button>
        <h3 className='text-lg font-bold text-content'>Найдены похожие задачи</h3>
        <p className='mt-2 text-sm text-content-secondary'>
          Проверьте дубликаты перед созданием новой задачи.
        </p>
        <div className='mt-4 max-h-72 space-y-3 overflow-y-auto'>
          {duplicates.map((duplicate) => (
            <div
              key={duplicate._id}
              className='flex flex-col gap-3 rounded-lg border border-line bg-surface-muted/30 p-4 md:flex-row md:items-center md:justify-between'
            >
              <div>
                <p className='font-semibold text-content'>{duplicate.title}</p>
                <p className='mt-1 text-sm text-content-secondary'>
                  {duplicate.description?.slice(0, 120) || "Без описания"}
                </p>
              </div>
              <button
                className='ui-button ui-button-primary px-3 py-2'
                onClick={() => {
                  navigate(`/task/${duplicate._id}`);
                  onClose();
                }}
                type='button'
              >
                Открыть
              </button>
            </div>
          ))}
        </div>
      </div>
    </ModalWrapper>
  );
};

const AssignmentCandidate = ({ candidate, isSelected, onAdd, onAssign }) => {
  const skills = formatSkills(candidate.skills);
  const workload = candidate.workload || {};
  const match = candidate.match || {};

  return (
    <div className='rounded-lg border border-line bg-surface p-4 shadow-sm'>
      <div className='flex flex-col gap-3 md:flex-row md:items-start md:justify-between'>
        <div>
          <div className='flex flex-wrap items-center gap-2'>
            <p className='font-semibold text-content'>{candidate.name}</p>
            <span className='rounded-md bg-surface-muted px-2 py-0.5 text-xs text-content-secondary'>
              {candidate.role}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs ${
                MATCH_TONE[match.level] || MATCH_TONE.low
              }`}
            >
              {match.score || 0}% совпадение
            </span>
          </div>
          <p className='mt-1 text-sm text-content-secondary'>{candidate.title}</p>
          <p className='mt-3 text-sm text-content-secondary'>{match.reason}</p>
        </div>

        <div className='flex shrink-0 gap-2'>
          <button
            className='ui-button bg-emerald-600 px-3 py-2 text-white hover:bg-emerald-500'
            onClick={() => onAssign(candidate)}
            type='button'
          >
            <FiUserCheck />
            Назначить
          </button>
          <button
            className='ui-button ui-button-primary px-3 py-2 disabled:cursor-not-allowed disabled:opacity-50'
            disabled={isSelected}
            onClick={() => onAdd(candidate)}
            type='button'
          >
            <FiPlus />
            Добавить
          </button>
        </div>
      </div>

      <div className='mt-4 grid grid-cols-2 gap-2 text-xs text-content-secondary md:grid-cols-4'>
        <span className='rounded-md bg-surface-muted px-3 py-2'>
          Активно: {workload.active || 0}
        </span>
        <span className='rounded-md bg-surface-muted px-3 py-2'>
          Загрузка: {formatPercent(workload.utilization)}
          {workload.utilizationBasis === "hours" && " (по часам)"}
        </span>
        <span className='rounded-md bg-surface-muted px-3 py-2'>
          Просрочено: {workload.overdue || 0}
        </span>
        <span className='rounded-md bg-surface-muted px-3 py-2'>
          {workload.estimatedHours
            ? `Оценено: ${workload.estimatedHours} ч`
            : `До 7 дней: ${workload.dueSoon || 0}`}
        </span>
      </div>

      {skills.length > 0 && (
        <div className='mt-3 flex flex-wrap gap-2'>
          {skills.slice(0, 6).map((skill) => (
            <span
              key={skill}
              className='rounded-full bg-teal-600/15 px-2 py-1 text-xs text-teal-200'
            >
              {skill}
            </span>
          ))}
        </div>
      )}

      {match.warnings?.length > 0 && (
        <div className='mt-3 flex flex-col gap-1 text-xs text-amber-700 dark:text-amber-200'>
          {match.warnings.map((warning) => (
            <span key={warning} className='inline-flex items-center gap-1'>
              <FiAlertTriangle />
              {warning}
            </span>
          ))}
        </div>
      )}

      {candidate.tasks?.length > 0 && (
        <details className='mt-3 text-sm text-content-secondary'>
          <summary className='cursor-pointer text-content-secondary'>Текущие задачи</summary>
          <div className='mt-2 flex flex-col gap-2'>
            {candidate.tasks.map((task) => (
              <div key={task._id} className='rounded-md bg-surface-muted px-3 py-2'>
                <p className='text-content'>{task.title}</p>
                <p className='mt-1 text-xs text-content-muted'>
                  {task.priority} · {formatDateSafe(task.dueDate)}
                </p>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
};

const AssignmentAdvisor = ({
  isLoading,
  onAdd,
  onAssign,
  onSuggest,
  selectedTeam,
  suggestion,
}) => {
  const analysis = suggestion?.assignmentAnalysis;
  const candidates = suggestion?.assigneeSuggestions || [];
  const selectedIds = normalizeIds(selectedTeam);

  return (
    <section className='border-y border-line py-4'>
      <div className='flex flex-col gap-3 md:flex-row md:items-center md:justify-between'>
        <div className='flex items-center gap-2 text-content'>
          <FiCpu />
          <div>
            <p className='font-semibold'>AI-рекомендации исполнителей</p>
          </div>
        </div>
        <button
          className='ui-button ui-button-secondary disabled:opacity-60'
          disabled={isLoading}
          onClick={onSuggest}
          type='button'
        >
          {isLoading ? "Анализ..." : "Предложить исполнителей"}
        </button>
      </div>

      {analysis && (
        <div className='mt-4 rounded-md border border-line bg-surface p-3'>
          <div className='flex flex-wrap gap-2 text-xs'>
          <span className='rounded-md bg-teal-100 px-2 py-1 text-teal-700 dark:bg-teal-500/20 dark:text-teal-200'>
              Роль: {analysis.recommendedRole}
            </span>
            <span className='rounded-md bg-emerald-100 px-2 py-1 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200'>
              Уверенность: {formatPercent(analysis.confidence)}
            </span>
            <span className='rounded-full bg-surface-muted px-2 py-1 text-content-secondary'>
              Сложность: {analysis.complexity}
            </span>
          </div>
          <p className='mt-3 text-sm text-content-secondary'>{analysis.reason}</p>
          {analysis.requiredSkills?.length > 0 && (
            <div className='mt-3 flex flex-wrap gap-2'>
              {analysis.requiredSkills.map((skill) => (
                <span
                  key={skill}
                  className='rounded-full bg-surface-muted px-2 py-1 text-xs text-content-secondary'
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {suggestion?.noCandidates && (
        <div className='mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100'>
          Подходящих кандидатов не найдено. Выберите исполнителя вручную.
        </div>
      )}

      {candidates.length > 0 && (
        <div className='mt-4 flex flex-col gap-3'>
          {candidates.map((candidate) => (
            <AssignmentCandidate
              candidate={candidate}
              isSelected={selectedIds.includes(candidate._id)}
              key={candidate._id}
              onAdd={onAdd}
              onAssign={onAssign}
            />
          ))}
        </div>
      )}
    </section>
  );
};

const AddTask = ({ open, setOpen, task, onCreated, defaultProjectId = "" }) => {
  const defaultValues = {
    assets: [],
    dueDate: task?.dueDate ? dateFormatter(task.dueDate) : "",
    estimateHours: task?.estimateHours ?? "",
    spentHours: task?.spentHours ?? "",
    description: task?.description || "",
    links: Array.isArray(task?.links) ? task.links.join(", ") : task?.links || "",
    priority: "",
    project: task?.project?._id || task?.project || defaultProjectId,
    stage: "",
    team: [],
    title: task?.title || "",
  };
  const {
    getValues,
    handleSubmit,
    register,
    formState: { errors },
  } = useForm({ defaultValues });

  const [assets, setAssets] = useState([]);
  const [existingAssets, setExistingAssets] = useState(
    Array.isArray(task?.assets) ? task.assets : []
  );
  const [assignmentSuggestion, setAssignmentSuggestion] = useState(null);
  // Нужен, чтобы сервер сверил рекомендацию с фактическим назначением.
  const [suggestionId, setSuggestionId] = useState(null);
  const [dupTasks, setDupTasks] = useState([]);
  const [isDupModalOpen, setIsDupModalOpen] = useState(false);
  const [priority, setPriority] = useState(task?.priority?.toUpperCase() || PRIORIRY[2]);
  const [project, setProject] = useState(
    task?.project?._id || task?.project || defaultProjectId
  );
  const [stage, setStage] = useState(task?.stage?.toUpperCase() || LISTS[0]);
  const [team, setTeam] = useState(task?.team || []);
  const [uploading, setUploading] = useState(false);

  const { user } = useSelector((state) => state.auth);
  // Исполнителей и приоритет расставляет менеджер: сотрудник заводит работу
  // себе, заказчик — заявку, которую разберут.
  const canAssign = canManageWork(user);
  const isClientRequest = isClient(user);

  const [suggestTaskAssignment, { isLoading: isSuggesting }] =
    useSuggestTaskAssignmentMutation();
  const { data: projectsData } = useGetProjectsQuery();
  const [createTask, { isLoading }] = useCreateTaskMutation();
  const [updateTask, { isLoading: isUpdating }] = useUpdateTaskMutation();

  const handleOuterSetOpen = (nextOpen) => {
    if (nextOpen === false && !isDupModalOpen) {
      setOpen(false);
    }
  };

  const requestAssignmentSuggestion = async () => {
    const formData = getValues();
    const title = formData.title?.trim();
    const description = formData.description?.trim();

    if (!title && !description) {
      toast.error("Добавьте название или описание задачи для анализа");
      return;
    }

    try {
      const suggestion = await suggestTaskAssignment({
        description,
        priority: priority.toLowerCase(),
        project: project || undefined,
        title,
      }).unwrap();

      // Дубликаты показываем как подсказку, но рекомендации исполнителей
      // при этом не прячем: раньше любая похожая задача блокировала подбор.
      setAssignmentSuggestion(suggestion);
      setSuggestionId(suggestion.suggestionId || null);

      if (suggestion.duplicates?.length) {
        setDupTasks(suggestion.duplicates);
        setIsDupModalOpen(true);
      }

      if (suggestion.noCandidates) {
        toast.warning("Подходящих кандидатов не найдено");
      } else {
        toast.success("Рекомендации обновлены");
      }
    } catch (err) {
      console.error("Ошибка при получении рекомендаций:", err);
      toast.error(err?.data?.message || "Не удалось получить рекомендации");
    }
  };

  const finalizeCreate = async (formData, selectedTeam) => {
    const teamIds = normalizeIds(selectedTeam.length ? selectedTeam : team);

    if (canAssign && !teamIds.length) {
      toast.error("Выберите хотя бы одного исполнителя");
      return;
    }

    if (isClientRequest && !project) {
      toast.error("Выберите проект, к которому относится заявка");
      return;
    }

    const uploadedFileURLs = [...existingAssets];

    if (assets.length) {
      setUploading(true);

      try {
        const uploaded = await uploadFiles(assets);
        uploaded.forEach((file) => uploadedFileURLs.push(file.url));
      } catch (err) {
        console.error("Ошибка при загрузке файлов:", err);
        toast.error(err.message || "Не удалось загрузить файлы");
        return;
      } finally {
        setUploading(false);
      }
    }

    const payload = {
      ...formData,
      ...(suggestionId ? { suggestionId } : {}),
      assets: uploadedFileURLs,
      links: formData.links,
      priority,
      project: project || undefined,
      stage,
      // Состав исполнителей отправляет только тот, кто вправе его менять,
      // иначе сервер всё равно перезапишет его сам.
      ...(canAssign ? { team: teamIds } : {}),
    };

    try {
      const res = task
        ? await updateTask({ ...payload, _id: task._id }).unwrap()
        : await createTask(payload).unwrap();
      toast.success(res.message || (task ? "Задача обновлена" : "Задача создана"));
      setOpen(false);
      onCreated && onCreated();
    } catch (err) {
      console.error("Ошибка при сохранении задачи:", err);
      toast.error(err?.data?.message || "Не удалось сохранить задачу");
    }
  };

  const handleOnSubmit = async (data) => {
    await finalizeCreate(data, team);
  };

  const handleAssignCandidate = (candidate) => {
    setTeam([candidate._id]);
    toast.success(`${candidate.name} назначен исполнителем`);
  };

  const handleAddCandidate = (candidate) => {
    setTeam((items) => mergeIds(items, candidate));
    toast.success(`${candidate.name} добавлен в исполнители`);
  };

  const handleSelect = (event) => {
    setAssets(Array.from(event.target.files || []));
    // Сброс, чтобы повторный выбор того же файла тоже сработал.
    event.target.value = "";
  };

  const removeExistingAsset = (asset) => {
    setExistingAssets((items) => items.filter((item) => item !== asset));
  };

  const removePendingAsset = (index) => {
    setAssets((items) => items.filter((_, itemIndex) => itemIndex !== index));
  };

  const isSaving = isLoading || isUpdating || uploading;

  return (
    <>
      <ModalWrapper maxWidth='sm:max-w-4xl' open={open} setOpen={handleOuterSetOpen}>
        <form onSubmit={handleSubmit(handleOnSubmit)}>
          <Dialog.Title
            as='h2'
            className='mb-4 text-xl font-bold leading-6 text-content'
          >
            {task ? "Обновить задачу" : "Добавить задачу"}
          </Dialog.Title>

          <div className='mt-2 flex flex-col gap-6'>
            <Textbox
              className='w-full'
              error={errors.title ? errors.title.message : ""}
              label='Название'
              name='title'
              placeholder='Название задачи'
              register={register("title", {
                required: "Название обязательно!",
              })}
              type='text'
            />

            <div className='w-full'>
              <p className='mb-1 text-sm font-medium text-content-secondary'>Проект</p>
              <select
                className='ui-select'
                onChange={(e) => setProject(e.target.value)}
                value={project}
              >
                <option value=''>Без проекта</option>
                {projectsData?.projects?.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.code ? `${item.code} — ${item.name}` : item.name}
                  </option>
                ))}
              </select>
            </div>

            {canAssign ? (
              <>
                <UserList
                  autoSelectFirst={false}
                  label='Исполнители'
                  setTeam={setTeam}
                  team={team}
                />

                <AssignmentAdvisor
                  isLoading={isSuggesting}
                  onAdd={handleAddCandidate}
                  onAssign={handleAssignCandidate}
                  onSuggest={requestAssignmentSuggestion}
                  selectedTeam={team}
                  suggestion={assignmentSuggestion}
                />
              </>
            ) : (
              <p className='rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm text-content-secondary'>
                {isClientRequest
                  ? "Заявка попадёт к менеджеру проекта — он назначит исполнителей и приоритет."
                  : "Задача будет закреплена за вами. Передать её другому может менеджер."}
              </p>
            )}

            {!isClientRequest && (
              <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
                <SelectList
                  label='Этап задачи'
                  lists={LISTS}
                  selected={stage}
                  setSelected={setStage}
                />
                <SelectList
                  label='Уровень приоритета'
                  lists={PRIORIRY}
                  selected={priority}
                  setSelected={setPriority}
                />
              </div>
            )}

            <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4'>
              <div className='w-full'>
                <Textbox
                  className='w-full'
                  error={errors.dueDate ? errors.dueDate.message : ""}
                  label='Срок (необязательно)'
                  name='dueDate'
                  placeholder='Дата'
                  register={register("dueDate")}
                  type='date'
                />
              </div>

              <div className='w-full'>
                <Textbox
                  className='w-full'
                  error={errors.estimateHours ? errors.estimateHours.message : ""}
                  label='Оценка, ч'
                  name='estimateHours'
                  placeholder='например, 8'
                  register={register("estimateHours", {
                    min: { value: 0, message: "Не может быть отрицательной" },
                    max: { value: 1000, message: "Слишком большая оценка" },
                  })}
                  type='number'
                />
              </div>

              {task && (
                <div className='w-full'>
                  <Textbox
                    className='w-full'
                    error={errors.spentHours ? errors.spentHours.message : ""}
                    label='Затрачено, ч'
                    name='spentHours'
                    placeholder='0'
                    register={register("spentHours", {
                      min: { value: 0, message: "Не может быть отрицательным" },
                    })}
                    type='number'
                  />
                </div>
              )}
              <div className='mt-4 flex w-full items-center'>
                <label
                  className='ui-button ui-button-secondary my-4 cursor-pointer'
                  htmlFor='imgUpload'
                >
                  <input
                    accept='.jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.docx,.xlsx'
                    className='hidden'
                    id='imgUpload'
                    multiple
                    onChange={handleSelect}
                    type='file'
                  />
                  <BiImages />
                  <span>Добавить файлы</span>
                </label>
              </div>
            </div>

            {(existingAssets.length > 0 || assets.length > 0) && (
              <div className='w-full'>
                <p className='text-sm font-medium text-content-secondary'>Вложения</p>
                <div className='mt-2 flex flex-col gap-2'>
                  {existingAssets.map((asset) => (
                    <div
                      className='flex items-center justify-between gap-3 rounded-md border border-line bg-surface-muted px-3 py-2 text-sm'
                      key={asset}
                    >
                      <a
                        className='flex min-w-0 items-center gap-2 truncate text-teal-600 hover:underline dark:text-teal-300'
                        href={resolveAssetUrl(asset)}
                        rel='noreferrer'
                        target='_blank'
                      >
                        {isImageAsset(asset) ? <BiImages className='shrink-0' /> : <FiPaperclip className='shrink-0' />}
                        {getAssetName(asset)}
                      </a>
                      <button
                        className='shrink-0 text-rose-600 hover:text-rose-500 dark:text-rose-300'
                        onClick={() => removeExistingAsset(asset)}
                        type='button'
                      >
                        Удалить
                      </button>
                    </div>
                  ))}

                  {assets.map((file, index) => (
                    <div
                      className='flex items-center justify-between gap-3 rounded-md border border-line bg-surface-muted px-3 py-2 text-sm text-content-secondary'
                      key={`${file.name}-${index}`}
                    >
                      <span className='truncate'>
                        {file.name} · {Math.max(1, Math.round(file.size / 1024))} КБ
                      </span>
                      <button
                        className='shrink-0 text-rose-600 hover:text-rose-500 dark:text-rose-300'
                        onClick={() => removePendingAsset(index)}
                        type='button'
                      >
                        Убрать
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className='w-full'>
              <p className='mb-1 text-sm font-medium text-content-secondary'>Описание задачи</p>
              <textarea
                className='ui-input min-h-28'
                name='description'
                {...register("description")}
              />
            </div>

            <div className='w-full'>
              <p className='mb-1 text-sm font-medium text-content-secondary'>
                Добавить ссылки,{" "}
                <span className='text-content-secondary'>разделяя запятой (,)</span>
              </p>
              <textarea
                className='ui-input min-h-20'
                name='links'
                {...register("links")}
              />
            </div>
          </div>

          {isSaving ? (
            <div className='py-4'>
              <Loading />
            </div>
          ) : (
            <div className='mb-4 mt-6 flex flex-col gap-3 bg-surface sm:flex-row-reverse'>
              <Button
                className='bg-teal-600 px-8 text-white hover:bg-teal-500 sm:w-auto'
                label='Сохранить'
                type='submit'
              />

              <Button
                className='ui-button-secondary px-5 sm:w-auto'
                label='Отмена'
                onClick={() => setOpen(false)}
                type='button'
              />
            </div>
          )}
        </form>
      </ModalWrapper>

      {isDupModalOpen && (
        <DuplicateTasksModal
          duplicates={dupTasks}
          onClose={() => setIsDupModalOpen(false)}
        />
      )}
    </>
  );
};

export default AddTask;
