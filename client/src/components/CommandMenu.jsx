import { Combobox, Dialog } from "@headlessui/react";
import { useEffect, useState } from "react";
import {
  FiArrowRight,
  FiCheckSquare,
  FiFolder,
  FiSearch,
  FiX,
} from "react-icons/fi";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useGetAllTaskQuery } from "../redux/slices/api/taskApiSlice";
import { useGetProjectsQuery } from "../redux/slices/api/projectApiSlice";
import { getNavigation } from "../utils/navigation";

const CommandMenu = ({ onClose }) => {
  const { user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const {
    data: tasks,
    isFetching,
    error,
  } = useGetAllTaskQuery(
    { search, limit: 8, strQuery: "", isTrashed: "" },
    { skip: search.length < 2 },
  );
  const { data: projects } = useGetProjectsQuery();
  const normalized = query.trim().toLocaleLowerCase("ru");
  const entries = [
    ...getNavigation(user)
      .filter((item) => item.label.toLocaleLowerCase("ru").includes(normalized))
      .map((item) => ({ ...item, type: "Раздел" })),
    ...(normalized
      ? (projects?.projects || [])
          .filter((item) =>
            `${item.name} ${item.code}`
              .toLocaleLowerCase("ru")
              .includes(normalized),
          )
          .slice(0, 5)
          .map((item) => ({
            path: `/projects/${item._id}`,
            label: item.name,
            icon: FiFolder,
            type: "Проект",
          }))
      : []),
    ...(search.length >= 2 && search === query.trim()
      ? (tasks?.tasks || []).map((item) => ({
          path: `/task/${item._id}`,
          label: item.title,
          icon: FiCheckSquare,
          type: "Задача",
        }))
      : []),
  ];
  const select = (entry) => {
    if (!entry) return;
    navigate(entry.path);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} className='relative z-50'>
      <div className='fixed inset-0 bg-black/35' aria-hidden='true' />
      <div className='fixed inset-0 overflow-y-auto px-4 pt-[12dvh]'>
        <Dialog.Panel className='mx-auto w-full max-w-xl overflow-hidden rounded-lg border border-line bg-surface shadow-2xl'>
          <Dialog.Title className='sr-only'>
            Поиск по рабочему пространству
          </Dialog.Title>
          <Combobox onChange={select}>
            <div className='flex items-center gap-3 border-b border-line px-4 py-3'>
              <FiSearch className='shrink-0 text-content-muted' size={20} />
              <Combobox.Input
                className='min-w-0 flex-1 bg-transparent py-2 text-content outline-none'
                placeholder='Задачи, проекты, разделы…'
                aria-label='Поисковый запрос'
                onChange={(event) => setQuery(event.target.value)}
                autoComplete='off'
              />
              <button
                type='button'
                className='ui-icon-button'
                onClick={onClose}
                aria-label='Закрыть поиск'
              >
                <FiX />
              </button>
            </div>
            <div className='max-h-[55dvh] overflow-y-auto p-2'>
              <Combobox.Options static>
                {entries.map((entry) => (
                  <Combobox.Option
                    key={entry.path}
                    value={entry}
                    className={({ active }) =>
                      `flex cursor-pointer items-center gap-3 rounded-md px-3 py-3 ${active ? "bg-brand-soft text-brand" : "text-content"}`
                    }
                  >
                    <entry.icon className='shrink-0' size={17} />
                    <span className='min-w-0 flex-1 text-sm'>
                      {entry.label}
                    </span>
                    <span className='shrink-0 text-xs text-content-muted'>
                      {entry.type}
                    </span>
                    <FiArrowRight size={14} />
                  </Combobox.Option>
                ))}
              </Combobox.Options>
              <div role='status' className='text-sm text-content-muted'>
                {isFetching && <p className='p-4'>Поиск задач…</p>}
                {error && (
                  <p className='p-4'>
                    Не удалось загрузить задачи. Разделы доступны выше.
                  </p>
                )}
                {!entries.length && !isFetching && !error && (
                  <p className='p-6 text-center'>Ничего не найдено</p>
                )}
              </div>
            </div>
          </Combobox>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
};

export default CommandMenu;
