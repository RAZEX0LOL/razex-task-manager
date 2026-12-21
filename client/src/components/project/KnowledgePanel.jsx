import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FiFileText, FiPlus } from "react-icons/fi";
import { useGetWorkspaceDocumentQuery } from "../../redux/slices/api/workspaceApiSlice";
import {
  Area,
  Cancel,
  Empty,
  ErrorMessage,
  Field,
  Input,
  Save,
  Select,
} from "./WorkspaceControls";
import { useAction } from "../../hooks/useWorkspaceAction";

const Editor = ({ document, data, close }) => {
  const [draft, setDraft] = useState(
    document || { title: "", content: "", visibility: "team", allowAI: false },
  );
  const { run, busy, error } = useAction(data.project._id);
  const [fileError, setFileError] = useState("");
  const editable = data.manage;
  return (
    <form
      className='space-y-4'
      onSubmit={async (event) => {
        event.preventDefault();
        if (await run("documents", draft)) close();
      }}
    >
      <div className='flex items-center justify-between gap-3'>
        <h2 className='ui-section-title'>
          {document ? `Редакция ${document.version}` : "Новый документ"}
        </h2>
        <Cancel onClick={close} />
      </div>
      <Field label='Название'>
        <Input
          readOnly={!editable}
          required
          maxLength={200}
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </Field>
      <Field label='Содержание'>
        <Area
          readOnly={!editable}
          required
          maxLength={50000}
          className='ui-input min-h-72 resize-y'
          value={draft.content}
          onChange={(e) => setDraft({ ...draft, content: e.target.value })}
        />
      </Field>
      {editable && (
        <>
          <Field label='Импорт текста (.txt, .md)'>
            <Input
              type='file'
              accept='.txt,.md,text/plain,text/markdown'
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setFileError("");
                if (file.size > 200000)
                  return setFileError("Максимальный размер: 200 КБ");
                const content = await file.text();
                if (content.length > 50000)
                  return setFileError("Не более 50 000 символов");
                setDraft({
                  ...draft,
                  content,
                  title: draft.title || file.name,
                });
              }}
            />
          </Field>
          <div className='grid gap-4 sm:grid-cols-2'>
            <Field label='Видимость'>
              <Select
                value={draft.visibility}
                onChange={(e) =>
                  setDraft({ ...draft, visibility: e.target.value })
                }
              >
                <option value='team'>Только команда</option>
                <option value='project'>Команда и заказчик</option>
              </Select>
            </Field>
            <label className='flex items-center gap-2 text-sm'>
              <input
                type='checkbox'
                checked={draft.allowAI}
                onChange={(e) =>
                  setDraft({ ...draft, allowAI: e.target.checked })
                }
              />
              Разрешить использование в AI-анализе
            </label>
          </div>
          <ErrorMessage error={error || fileError} />
          <div className='flex gap-3'>
            <Save busy={busy} />
            {document && (
              <button
                type='button'
                className='ui-button ui-button-secondary'
                disabled={busy}
                onClick={async () => {
                  if (await run("documents", { ...draft, archived: true }))
                    close();
                }}
              >
                В архив
              </button>
            )}
          </div>
          {document?.revisions?.length > 0 && (
            <details>
              <summary className='cursor-pointer text-sm'>
                Предыдущие редакции
              </summary>
              <div className='mt-3 space-y-4'>
                {document.revisions
                  .slice()
                  .reverse()
                  .map((revision) => (
                    <details
                      className='border-t border-line pt-3'
                      key={revision.version}
                    >
                      <summary className='cursor-pointer'>
                        Версия {revision.version} ·{" "}
                        {new Date(revision.date).toLocaleString("ru-RU")}
                      </summary>
                      <p className='mt-3 whitespace-pre-wrap text-sm'>
                        {revision.content}
                      </p>
                      <button
                        type='button'
                        className='ui-button ui-button-secondary mt-2'
                        onClick={() =>
                          setDraft({
                            ...draft,
                            title: revision.title,
                            content: revision.content,
                          })
                        }
                      >
                        Восстановить в черновик
                      </button>
                    </details>
                  ))}
              </div>
            </details>
          )}
        </>
      )}
    </form>
  );
};

export default function KnowledgePanel({ data }) {
  const [params, setParams] = useSearchParams();
  const selected = params.get("document") || "";
  const [search, setSearch] = useState("");
  const {
    data: document,
    isFetching,
    error,
  } = useGetWorkspaceDocumentQuery(
    { id: data.project._id, documentId: selected },
    { skip: !selected || selected === "new" },
  );
  const select = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set("document", value);
    else next.delete("document");
    setParams(next);
  };
  return (
    <div className='grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]'>
      <aside className='space-y-3'>
        <div className='flex justify-between items-center'>
          <h2 className='ui-section-title'>Документы</h2>
          {data.manage && (
            <button
              className='ui-icon-button'
              title='Новый документ'
              aria-label='Новый документ'
              onClick={() => select("new")}
            >
              <FiPlus />
            </button>
          )}
        </div>
        <Input
          type='search'
          aria-label='Поиск документов'
          placeholder='Найти документ…'
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {data.documents
          .filter((doc) =>
            doc.title.toLowerCase().includes(search.toLowerCase()),
          )
          .map((doc) => (
            <button
              className={`flex w-full gap-2 border-b border-line p-3 text-left ${selected === doc._id ? "bg-brand-soft" : "hover:bg-surface-muted"}`}
              key={doc._id}
              onClick={() => select(doc._id)}
            >
              <FiFileText className='shrink-0 mt-1' />
              <span className='min-w-0'>
                <span className='block font-medium'>{doc.title}</span>
                <span className='text-xs text-content-muted'>
                  Версия {doc.version} ·{" "}
                  {doc.visibility === "team" ? "Команда" : "С заказчиком"}
                </span>
              </span>
            </button>
          ))}
        {!data.documents.length && <Empty>Документов пока нет.</Empty>}
      </aside>
      <section className='min-w-0 lg:border-l lg:border-line lg:pl-6'>
        {selected === "new" && data.manage ? (
          <Editor key='new' data={data} close={() => select("")} />
        ) : isFetching ? (
          <Empty>Загрузка документа…</Empty>
        ) : error ? (
          <ErrorMessage error='Документ недоступен' />
        ) : document && selected ? (
          <Editor
            key={`${document._id}:${document.version}`}
            document={document}
            data={data}
            close={() => select("")}
          />
        ) : (
          <Empty>Выберите документ</Empty>
        )}
      </section>
    </div>
  );
}
