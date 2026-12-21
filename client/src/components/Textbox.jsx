import React from "react";
import clsx from "clsx";

const Textbox = React.forwardRef(
  (
    { type, placeholder, label, className, labelClass, register, name, error, autoComplete },
    ref
  ) => {
    return (
      <div className='w-full flex flex-col gap-1'>
        {label && (
          <label
            htmlFor={name}
            className={clsx("text-sm font-medium text-content-secondary", labelClass)}
          >
            {label}
          </label>
        )}

        <div>
          <input
            id={name}
            type={type || "text"}
            name={name}
            autoComplete={autoComplete}
            placeholder={placeholder}
            ref={ref}
            className={clsx(
              "ui-input",
              className
            )}
            {...register}
            aria-invalid={error ? "true" : "false"}
            aria-describedby={error ? `${name}-error` : undefined}
          />
        </div>
        {error && (
          <span id={`${name}-error`} className='mt-0.5 text-xs font-medium text-rose-600 dark:text-rose-300'>{error}</span>
        )}
      </div>
    );
  }
);

Textbox.displayName = "Textbox";

export default Textbox;
