import { FiSave, FiX } from "react-icons/fi";
import { cloneElement, useId } from "react";

export const Field = ({ label, children }) => {
  const generatedId = useId();
  const id = children.props.id || generatedId;
  return (
    <div className='flex min-w-0 flex-col gap-1.5 text-sm text-content-secondary'>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </div>
  );
};
export const Input = (props) => <input className='ui-input' {...props} />;
export const Area = (props) => (
  <textarea className='ui-input min-h-24 resize-y' {...props} />
);
export const Select = (props) => <select className='ui-select' {...props} />;
export const Save = ({ busy, children = "Сохранить" }) => (
  <button type='submit' className='ui-button ui-button-primary' disabled={busy}>
    <FiSave />
    {busy ? "Сохранение…" : children}
  </button>
);
export const Cancel = ({ onClick }) => (
  <button
    type='button'
    className='ui-icon-button'
    title='Закрыть'
    aria-label='Закрыть'
    onClick={onClick}
  >
    <FiX />
  </button>
);
export const Empty = ({ children }) => (
  <p className='py-8 text-sm text-content-muted'>{children}</p>
);
export const ErrorMessage = ({ error }) =>
  error ? (
    <p role='alert' className='my-3 text-sm text-rose-600 dark:text-rose-300'>
      {error}
    </p>
  ) : null;
