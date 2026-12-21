import ReactMarkdown from "react-markdown";
import { Link } from "react-router-dom";
import { FiArrowUpRight, FiInfo } from "react-icons/fi";

const markdownComponents = {
  p: ({ children }) => <p className='my-2 first:mt-0 last:mb-0'>{children}</p>,
  h1: ({ children }) => <h3 className='mb-2 mt-4 text-sm font-semibold'>{children}</h3>,
  h2: ({ children }) => <h3 className='mb-2 mt-4 text-sm font-semibold'>{children}</h3>,
  h3: ({ children }) => <h3 className='mb-2 mt-4 text-sm font-semibold'>{children}</h3>,
  ul: ({ children }) => <ul className='my-2 list-disc space-y-1.5 pl-5 marker:text-content-muted'>{children}</ul>,
  ol: ({ children }) => <ol className='my-2 list-decimal space-y-1.5 pl-5 marker:text-content-secondary'>{children}</ol>,
  strong: ({ children }) => <strong className='font-semibold'>{children}</strong>,
  blockquote: ({ children }) => <blockquote className='my-3 border-l-2 border-line pl-3 text-content-secondary'>{children}</blockquote>,
  pre: ({ children }) => <pre className='my-3 max-w-full overflow-x-auto rounded border border-line p-3 text-xs'>{children}</pre>,
  code: ({ children }) => <code className='break-words font-mono text-[0.9em]'>{children}</code>,
  a: ({ children }) => <span>{children}</span>,
};

export const AIText = ({ children, className = "" }) => (
  <div className={`min-w-0 break-words text-sm leading-6 [overflow-wrap:anywhere] ${className}`}>
    <ReactMarkdown skipHtml unwrapDisallowed allowedElements={["p", "h1", "h2", "h3", "ul", "ol", "li", "strong", "em", "blockquote", "pre", "code", "a", "br", "hr"]} components={markdownComponents}>{String(children || "")}</ReactMarkdown>
  </div>
);

const AIResponse = ({ answer, text, sources = [] }) => {
  if (!answer) return <AIText>{text}</AIText>;
  const sourceById = new Map(sources.filter((source) => /^\/(task|projects)\/[a-f\d]{24}$/i.test(source.url)).map((source) => [source.id, source]));
  return <div className='min-w-0 space-y-4'>
    <AIText>{answer.summary}</AIText>
    {answer.sections.map((section, index) => <section key={index} className='border-t border-line pt-3'>
      <h3 className='mb-2 text-sm font-semibold leading-5'>{section.title}</h3>
      <ul className='space-y-2.5'>{section.items.map((item, itemIndex) => {
        const source = sourceById.get(item.sourceId);
        return <li key={itemIndex} className='flex min-w-0 items-start gap-2'><span className='mt-2.5 h-1 w-1 shrink-0 rounded-full bg-content-muted' /><AIText className='flex-1'>{item.text}</AIText>{source && <Link to={source.url} className='ui-icon-button h-7 w-7 shrink-0 text-brand' title={source.title} aria-label={`Открыть: ${source.title}`}><FiArrowUpRight size={16} /></Link>}</li>;
      })}</ul>
    </section>)}
    {answer.nextSteps.length > 0 && <section className='border-t border-line pt-3'><h3 className='mb-2 text-sm font-semibold'>Следующие шаги</h3><ol className='list-decimal space-y-2 pl-5 marker:font-medium marker:text-brand'>{answer.nextSteps.map((step, index) => <li key={index}><AIText>{step}</AIText></li>)}</ol></section>}
    {answer.limitations.length > 0 && <div className='flex min-w-0 items-start gap-2 border-t border-line pt-3 text-content-secondary'><FiInfo className='mt-1 shrink-0' /><div className='min-w-0 space-y-2'>{answer.limitations.map((note, index) => <AIText key={index} className='text-xs'>{note}</AIText>)}</div></div>}
  </div>;
};
export default AIResponse;
