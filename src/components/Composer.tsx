import { useLayoutEffect, useRef } from 'react';
import { ArrowUp, CornerDownLeft, Square } from 'lucide-react';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  stopping: boolean;
  disabled: boolean;
  mock?: boolean;
  name: string;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
};

export function Composer(props: Props) {
  const composing = useRef(false);
  useLayoutEffect(() => {
    const input = props.inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 180) + 'px';
  }, [props.value, props.inputRef]);
  return <div className="composer-wrap">
    <form className={'composer' + (props.busy ? ' is-busy' : '')} onSubmit={event => { event.preventDefault(); if (!props.busy && !props.disabled) props.onSend(); }}>
      <textarea
        ref={props.inputRef}
        value={props.value}
        onChange={event => props.onChange(event.target.value)}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={() => { composing.current = false; }}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !composing.current) {
            event.preventDefault();
            if (!props.busy && !props.disabled) props.onSend();
          }
        }}
        aria-label={'Message '+props.name}
        aria-describedby="composer-help"
        placeholder={'Message '+props.name+'…'}
        maxLength={4000}
        rows={1}
        disabled={props.disabled}
      />
      <div className="composer-toolbar">
        <div className="composer-hint"><span className="composer-status-dot" />
          <span>{props.busy ? 'Writing a reply' : props.mock ? 'Offline demo · Sample replies' : 'Direct chat'}</span>
        </div>
        <div className="composer-controls">
          {props.value.length > 3500 && <span className="character-count">{props.value.length}/4000</span>}
          {props.busy ? <button className="send-button stop-button" type="button" onClick={props.onStop} disabled={props.stopping} aria-label="Stop response"><Square size={14} fill="currentColor" /></button> :
            <button className="send-button" type="submit" disabled={!props.value.trim() || props.disabled} aria-label="Send message"><ArrowUp size={21} strokeWidth={2} /></button>}
        </div>
      </div>
    </form>
    <div className="composer-footnote" id="composer-help"><span>Chat history clears on reload</span><span className="keyboard-hint"><CornerDownLeft size={11} /> to send <span className="footnote-separator">·</span> Shift + Enter for a new line</span></div>
  </div>;
}
