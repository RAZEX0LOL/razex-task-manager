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
      "flex min-w-0 flex-col items-center px-6 py-12 text-center",
      className
    )}
  >
    {icon && (
      <span className='mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-line text-xl text-content-muted'>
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
          className='ui-button ui-button-primary mt-5'
          to={action.to}
        >
          {action.label}
        </Link>
      ) : (
        <button
          className='ui-button ui-button-primary mt-5'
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
