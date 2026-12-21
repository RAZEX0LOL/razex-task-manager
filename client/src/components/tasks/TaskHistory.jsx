import moment from "moment/moment";
import { FiClock } from "react-icons/fi";
import { useGetTaskAuditQuery } from "../../redux/slices/api/taskApiSlice";
import { formatDate, PRIORITY_LABELS, STAGE_LABELS } from "../../utils";
import Loading from "../Loading";

const FIELD_LABELS = {
  description: "Описание",
  dueDate: "Срок",
  isTrashed: "Корзина",
  priority: "Приоритет",
  project: "Проект",
  stage: "Этап",
  team: "Исполнители",
  title: "Название",
  "clientReview.status": "Статус приемки",
  "clientReview.note": "Комментарий приемки",
};

const REVIEW_LABELS = {
  "not requested": "не запрошена",
  pending: "на приемке",
  approved: "принято",
  "changes requested": "нужны доработки",
};

const isIdList = (value) =>
  typeof value === "string" && /^[a-f\d]{24}(,[a-f\d]{24})*$/i.test(value);

// Значения приходят как есть, поэтому переводим их в человекочитаемый вид.
const formatValue = (field, value) => {
  if (value === null || value === undefined || value === "") return "не задано";
  if (field === "dueDate") return formatDate(value);
  if (field === "stage") return STAGE_LABELS[value] || value;
  if (field === "priority") return PRIORITY_LABELS[value] || value;
  if (field === "isTrashed") return value === true || value === "true" ? "да" : "нет";
  if (field === "clientReview.status") return REVIEW_LABELS[value] || value;

  const text = Array.isArray(value) ? value.join(", ") : String(value);

  if (isIdList(text)) {
    const count = text.split(",").length;
    return `${count} чел.`;
  }

  return text.length > 60 ? `${text.slice(0, 60)}...` : text;
};

const TaskHistory = ({ id }) => {
  const { data, isLoading } = useGetTaskAuditQuery(id, { skip: !id });
  const audit = data?.audit || [];

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <div className='rounded-md bg-surface p-6'>
      <div className='mb-5 flex items-center gap-2 text-content'>
        <FiClock />
        <h4 className='text-lg font-semibold'>История изменений</h4>
      </div>

      {audit.length ? (
        <ol className='flex flex-col gap-4'>
          {audit.map((entry) => (
            <li className='border-l-2 border-line pl-4' key={entry._id}>
              <div className='flex flex-wrap items-baseline gap-x-2'>
                <span className='font-medium text-content'>
                  {entry.actor?.name || "Система"}
                </span>
                <span className='text-sm text-content-muted'>
                  {moment(entry.createdAt).fromNow()}
                </span>
              </div>

              <p className='mt-1 text-sm text-content-secondary'>{entry.message}</p>

              {entry.changes?.length > 0 && (
                <ul className='mt-2 flex flex-col gap-1'>
                  {entry.changes.map((change, index) => (
                    <li
                      className='text-sm text-content-muted'
                      key={`${change.field}-${index}`}
                    >
                      <span className='text-content-secondary'>
                        {FIELD_LABELS[change.field] || change.field}:
                      </span>{" "}
                      {formatValue(change.field, change.from)}
                      {" → "}
                      <span className='text-content'>
                        {formatValue(change.field, change.to)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className='text-sm text-content-muted'>
          Изменений пока не было — здесь появятся правки срока, исполнителей,
          приоритета и этапа.
        </p>
      )}
    </div>
  );
};

export default TaskHistory;
