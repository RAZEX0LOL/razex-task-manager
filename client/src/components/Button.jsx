import clsx from "clsx";

const Button = ({ className, label, type, onClick = () => {}, icon, ...props }) => {
  return (
    <button
      type={type || "button"}
      className={clsx("ui-button focus:ring-teal-500/10", className)}
      onClick={onClick}
      {...props}
    >
      {label && <span>{label}</span>}

      {icon && icon}
    </button>
  );
};

export default Button;
