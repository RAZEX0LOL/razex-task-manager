import clsx from "clsx";

const Title = ({ title, className }) => {
  return (
    <h1
      className={clsx(
        "text-2xl font-semibold leading-8 text-content",
        className
      )}
    >
      {title}
    </h1>
  );
};

export default Title;
