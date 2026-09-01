import React from "react";
import clsx from "clsx";

const Textbox = React.forwardRef(
  (
    { type, placeholder, label, className, labelClass, register, name, error },
    ref
  ) => {
    return (
      <div className='w-full flex flex-col gap-1'>
        {label && (
          <span
            htmlFor={name}
            className={clsx("text-content ", labelClass)}
          >
            {label}
          </span>
        )}

        <div>
          <input
            type={type || "text"}
            name={name}
            placeholder={placeholder}
            ref={ref}
            className={clsx(
              "bg-transparent px-3 py-2.5 2xl:py-3 border border-line  placeholder:text-content-muted text-content  outline-none text-base focus:ring-2 ring-blue-300",
              className
            )}
            {...register}
            aria-invalid={error ? "true" : "false"}
          />
        </div>
        {error && (
          <span className='text-xs text-[#f64949fe] mt-0.5'>{error}</span>
        )}
      </div>
    );
  }
);

Textbox.displayName = "Textbox";

export default Textbox;
