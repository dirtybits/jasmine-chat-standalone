import { createRoot } from 'react-dom/client';
import { asset } from './assets';
import { Chat } from './Chat';
import { Session } from './session';
import type { Handle, Options } from './types';
import './styles.css';

const mounted = new WeakSet<HTMLElement>();

export function mount(host: HTMLElement, options: Options = {}): Handle {
  if (!host || mounted.has(host)) throw new Error('Choose an unused chat container.');
  if (options.layout && !['workspace','compact','thread'].includes(options.layout)) throw new Error('Invalid layout.');
  const session = new Session({...options});
  const frame = document.createElement('div');
  frame.className = 'jasmine-container';
  const shadow = frame.attachShadow({mode:'open'});
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = asset('jasmine-chat.css');
  const slot = document.createElement('div');
  slot.className = 'jasmine-slot';
  slot.hidden = true;
  css.onload = () => { slot.hidden = false; };
  css.onerror = () => {
    slot.hidden = true;
    shadow.append(document.createTextNode('Chat stylesheet unavailable.'));
  };
  shadow.append(css,slot);
  host.appendChild(frame);
  mounted.add(host);
  const root = createRoot(slot);
  root.render(<Chat session={session} />);
  let closed = false;
  return {
    send:session.send, stop:session.stop, newChat:session.newChat, setTheme:session.setTheme,
    focus:() => requestAnimationFrame(() => shadow.querySelector('textarea')?.focus()),
    destroy() {
      if (closed) return;
      closed = true;
      session.destroy();
      root.unmount();
      frame.remove();
      mounted.delete(host);
    },
  };
}
