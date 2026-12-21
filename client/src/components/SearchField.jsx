import { useEffect, useState } from "react";
import { FiSearch, FiX } from "react-icons/fi";
import { useSearchParams } from "react-router-dom";

const SearchField = ({ placeholder = "Поиск", className = "" }) => {
  const [params, setParams] = useSearchParams();
  const current = params.get("search") || "";
  const [value, setValue] = useState(current);
  useEffect(() => setValue(current), [current]);

  const apply = (value) => {
    const next = new URLSearchParams(params);
    if (value.trim()) next.set("search", value.trim());
    else next.delete("search");
    setParams(next, { replace: true });
  };

  return (
    <form
      role='search'
      onSubmit={(event) => {
        event.preventDefault();
        apply(value);
      }}
      className={`flex min-h-10 min-w-0 items-center gap-2 rounded-md border border-line bg-surface px-3 focus-within:border-brand ${className}`}
    >
      <button
        type='submit'
        title='Найти'
        aria-label='Найти'
        className='flex h-8 w-6 shrink-0 items-center text-content-muted'
      >
        <FiSearch size={16} />
      </button>
      <input
        type='search'
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className='min-w-0 flex-1 bg-transparent py-2 text-sm text-content outline-none placeholder:text-content-muted'
      />
      {(value || current) && (
        <button
          type='button'
          onClick={() => {
            setValue("");
            apply("");
          }}
          className='ui-icon-button h-8 w-8'
          aria-label='Очистить поиск'
        >
          <FiX size={14} />
        </button>
      )}
    </form>
  );
};

export default SearchField;
