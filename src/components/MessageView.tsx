import { Children, isValidElement, memo, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Message } from '../types';
import { Mark } from './Mark';
import { ResponseMetrics } from './ResponseMetrics';
import HighlightedCode from './HighlightedCode';

function CopyButton({ text, code = false }: { text: string; code?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return <button className={'copy-button' + (code ? ' code-copy' : '')} aria-label={code ? 'Copy code' : 'Copy message'} onClick={async () => {
    try { await navigator.clipboard.writeText(text); setState('copied'); }
    catch { setState('failed'); }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1800);
  }}>{state === 'copied' ? <Check size={13} /> : <Copy size={13} />}<span>{state === 'copied' ? 'Copied' : state === 'failed' ? 'Could not copy' : 'Copy'}</span></button>;
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const child = Children.toArray(children)[0];
  const code = isValidElement<{ children?: ReactNode; className?: string }>(child)
    ? String(child.props.children ?? '') : '';
  const language = isValidElement<{ className?: string }>(child)
    ? child.props.className?.replace('language-', '') || 'text' : 'text';
  return <div className="code-block">
    <div className="code-header"><span>{language}</span><CopyButton text={code} code /></div>
    <pre><code>{language === 'text' ? code : <HighlightedCode language={language} code={code} />}</code></pre>
  </div>;
}

export const MessageView = memo(function MessageView({
  message, name, canRetry, onRetry, onContinue,
}: { message: Message; name: string; canRetry: boolean; onRetry: () => void; onContinue?: () => void }) {
  const user = message.role === 'user';
  return <article className={'message ' + (user ? 'user-message' : 'assistant-message')}>
    {!user && <div className="assistant-avatar"><Mark size={25} /></div>}
    <div className="message-body">
      <div className="message-byline"><span>{user ? 'You' : name}</span>{!user && <span className="message-model">{message.model}</span>}</div>
      {user ? <div className="user-bubble">{message.content}</div> : <>
        {message.content ? <div className={'markdown' + (message.status === 'streaming' ? ' is-streaming' : '')}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
            pre: CodeBlock,
            a: ({ children, href }) => href && /^https?:\/\//i.test(href)
              ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <>{children}</>,
            table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
            img: () => null,
          }}>{message.content}</ReactMarkdown>
        </div> : message.status === 'streaming' ? <div className="thinking" role="status"><span className="thinking-dots"><i /><i /><i /></span><span>Preparing a reply</span></div> : <p className="empty-response">{message.status === 'error' ? 'The response could not be completed.' : 'The response was stopped.'}</p>}
        <ResponseMetrics message={message} />
        {message.status !== 'streaming' && <div className="message-actions">
          {message.content && <CopyButton text={message.content} />}
          {message.outputLimited && <span className="message-state">Output limit reached</span>}
          {message.status === 'complete' && message.outputLimited && canRetry && onContinue && <button className="copy-button" onClick={onContinue}>Continue reply</button>}
          {canRetry && <button onClick={onRetry} className="copy-button" aria-label="Retry response"><RotateCcw size={13} /><span>Try again</span></button>}
          {message.status === 'stopped' && <span className="message-state">Stopped</span>}
          {message.status === 'error' && <span className="message-state error">{message.error || 'Interrupted'}</span>}
        </div>}
      </>}
    </div>
  </article>;
});
