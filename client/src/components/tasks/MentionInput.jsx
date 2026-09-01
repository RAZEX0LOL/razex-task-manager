import clsx from "clsx";
import { useMemo, useRef, useState } from "react";

// Ищем незавершённое упоминание прямо перед курсором: "@фам|"
const getActiveMention = (text, caret) => {
  const before = text.slice(0, caret);
  const match = before.match(/(^|\s)@([^\s@]{0,30})$/);

  if (!match) return null;

  return {
    query: match[2].toLowerCase(),
    start: before.length - match[2].length - 1,
  };
};

const MentionInput = ({ candidates = [], onChange, placeholder, rows = 6, value }) => {
  const [mention, setMention] = useState(null);
  const [highlighted, setHighlighted] = useState(0);
  const inputRef = useRef(null);

  const suggestions = useMemo(() => {
    if (!mention) return [];

    return candidates
      .filter((person) => person.name?.toLowerCase().includes(mention.query))
      .slice(0, 5);
  }, [candidates, mention]);

  const handleChange = (event) => {
    const { value: text, selectionStart } = event.target;

    onChange(text);
    setMention(getActiveMention(text, selectionStart));
    setHighlighted(0);
  };

  const applyMention = (person) => {
    if (!mention) return;

    const before = value.slice(0, mention.start);
    const after = value.slice(inputRef.current?.selectionStart ?? value.length);
    const next = `${before}@${person.name} ${after}`;

    onChange(next);
    setMention(null);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (!suggestions.length) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlighted((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlighted((index) => (index - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      applyMention(suggestions[highlighted]);
    } else if (event.key === "Escape") {
      setMention(null);
    }
  };

  return (
    <div className='relative w-full'>
      <textarea
        className='w-full rounded-md border border-line bg-surface-muted p-4 text-content outline-none focus:ring-2 ring-blue-500'
        onBlur={() => setTimeout(() => setMention(null), 150)}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        ref={inputRef}
        rows={rows}
        value={value}
      />

      {suggestions.length > 0 && (
        <ul className='absolute left-2 top-2 z-20 w-64 overflow-hidden rounded-md border border-line bg-surface shadow-lg'>
          {suggestions.map((person, index) => (
            <li key={person._id}>
              <button
                className={clsx(
                  "flex w-full flex-col items-start px-3 py-2 text-left text-sm",
                  index === highlighted
                    ? "bg-blue-600 text-white"
                    : "text-content hover:bg-surface-muted"
                )}
                onClick={() => applyMention(person)}
                onMouseEnter={() => setHighlighted(index)}
                type='button'
              >
                <span>{person.name}</span>
                <span
                  className={clsx(
                    "text-xs",
                    index === highlighted ? "text-blue-100" : "text-content-muted"
                  )}
                >
                  {person.title || person.role}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};


export default MentionInput;
