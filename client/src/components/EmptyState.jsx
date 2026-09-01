import clsx from "clsx";
import { Link } from "react-router-dom";

// Единый вид пустых экранов: раньше на свежей установке пользователь видел
// либо пустоту, либо сухое «данных нет» без подсказки, что делать дальше.
const EmptyState = ({
  action,
  className,
  description,
  hint,
  icon,
  title,
}) => (
  <div
    className={clsx(
      "flex flex-col items-center rounded-md bg-surface px-6 py-12 text-center",
      className
    )}
  >
    {icon && (
      <span className='mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted text-2xl text-content-secondary'>
        {icon}
      </span>
    )}

    <p className='text-lg font-semibold text-content'>{title}</p>

    {description && (
      <p className='mt-2 max-w-md text-sm text-content-muted'>{description}</p>
    )}

    {action &&
      (action.to ? (
        <Link
          className='mt-5 rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500'
          to={action.to}
        >
          {action.label}
        </Link>
      ) : (
        <button
          className='mt-5 rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500'
          onClick={action.onClick}
          type='button'
        >
          {action.label}
        </button>
      ))}

    {hint && <p className='mt-4 text-xs text-content-muted'>{hint}</p>}
  </div>
);

export default EmptyState;
