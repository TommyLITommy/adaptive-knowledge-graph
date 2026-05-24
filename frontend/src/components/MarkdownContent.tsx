import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export function MarkdownContent({ content, className = '' }: MarkdownContentProps) {
  if (!content?.trim()) return null;

  return (
    <div className={`markdown-body text-sm leading-relaxed text-slate-700 ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
          ul: ({ children }) => <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>,
          ol: ({ children }) => <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>,
          li: ({ children }) => <li className="mb-0.5">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-slate-800">{children}</strong>,
          code: ({ className: codeClass, children }) => {
            const isBlock = codeClass?.includes('language-');
            if (isBlock) {
              return (
                <pre className="my-2 overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100">
                  <code>{children}</code>
                </pre>
              );
            }
            return (
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-rose-600">
                {children}
              </code>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-blue-300 pl-3 italic text-slate-600">{children}</blockquote>
          ),
          h1: ({ children }) => <h1 className="mb-2 text-base font-bold text-slate-800">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-2 text-sm font-bold text-slate-800">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-1 text-sm font-semibold text-slate-800">{children}</h3>,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
