import type { Conversation, Message, Options, Theme, Transport } from './types';
import { ChatError, completedTurns, createTransport } from './transport';

let sequence = 0;
const key = () => String(++sequence);
const blank = (): Conversation => ({ id: key(), title: 'New conversation', messages: [] });

export class Session {
  private subscribers = new Set<() => void>();
  private transport: Transport;
  private run?: AbortController;
  private disposed = false;
  readonly name: string;
  readonly label: string;
  readonly demo: boolean;
  readonly workspace: boolean;
  private state: {chats: Conversation[]; busy: boolean; theme: Theme};

  constructor(readonly options: Options, transport = createTransport(options)) {
    this.name = options.name?.trim() || 'Jasmine';
    this.demo = options.mode !== 'api';
    this.label = this.demo ? 'Preview' : options.model?.trim() || 'auto';
    this.workspace = !options.layout || options.layout === 'workspace';
    this.transport = transport;
    this.state = {chats:[blank()], busy:false, theme:options.theme || 'dark'};
  }
  get = () => this.state;
  subscribe = (f: () => void) => {
    this.subscribers.add(f);
    return () => { this.subscribers.delete(f); };
  };
  private update(patch: Partial<typeof this.state>) {
    if (this.disposed) return;
    const busy = this.state.busy;
    this.state = { ...this.state, ...patch };
    this.subscribers.forEach(f => f());
    if (this.state.busy !== busy) {
      try { this.options.onBusyChange?.(this.state.busy); } catch { /* isolate host callbacks */ }
    }
  }
  setTheme = (theme: Theme) => this.update({theme});
  stop = () => { this.run?.abort(); };
  newChat = () => {
    this.stop();
    this.run = undefined;
    const saved = this.workspace ? this.state.chats.filter(c => c.messages.length).map(c => ({
      ...c, messages:c.messages.map(m => m.status === 'streaming' ? {...m, status:'stopped' as const} : m),
    })) : [];
    this.update({chats:[blank(), ...saved],busy:false});
  };
  destroy = () => {
    this.stop();
    this.run = undefined;
    this.disposed = true;
    this.subscribers.clear();
    this.state = {...this.state,chats:[blank()],busy:false};
  };
  select = (id: string) => {
    if (this.state.busy) return;
    const chosen = this.state.chats.find(c => c.id === id);
    if (chosen) this.update({chats:[chosen,...this.state.chats.filter(c => c !== chosen && c.messages.length)]});
  };
  remove = (id: string) => {
    if (this.state.busy) return;
    const rest = this.state.chats.filter(c => c.id !== id);
    this.update({chats:rest.length ? rest : [blank()]});
  };
  rename = (id: string, value: string) => {
    const title = value.trim().slice(0,100);
    if (title) this.update({chats:this.state.chats.map(c => c.id === id ? {...c,title} : c)});
  };

  retry = () => {
    const prior = this.state.chats[0].messages.at(-2);
    return prior?.role === 'user' && this.start(prior.content, true);
  };
  send = (text: string) => this.start(text,false);

  private start(input: string, retry: boolean) {
    if (this.disposed || this.state.busy || typeof input !== 'string' || !input.trim() || input.length > 4000) return false;
    const content = input.trim();
    const [chat,...rest] = this.state.chats;
    const history = retry ? chat.messages.slice(0,-2) : chat.messages;
    const question: Message = {id:key(), role:'user', status:'complete', content};
    const reply: Message = {id:key(), role:'assistant', status:'streaming', content:'', model:this.label};
    const run = this.run = new AbortController();
    const title = chat.messages.length ? chat.title : content.replace(/\s+/g,' ').slice(0,60);
    this.update({busy:true,chats:[{...chat,title,messages:[...history,question,reply]},...rest]});
    void this.complete(run,history,question,reply);
    return true;
  }

  private async complete(run: AbortController, history: Message[], question: Message, initial: Message) {
    const signal = run.signal;
    let answer = initial;
    let timedOut = false;
    let frame: number | undefined;
    const publish = () => {
      if (this.run !== run) return;
      const [chat,...rest] = this.state.chats;
      this.update({chats:[{...chat,messages:[...chat.messages.slice(0,-1),answer]},...rest]});
    };
    const deadline = setTimeout(() => { timedOut = true; run.abort(); }, 180000);
    try {
      signal.throwIfAborted();
      const rows = [...completedTurns(history),{role:question.role,content:question.content}];
      // Stop must release the UI even if a host token callback ignores cancellation.
      const cancelled = new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once:true });
      });
      const stream = this.transport(rows, signal, part => {
        if (this.run !== run || signal.aborted) return;
        answer = {...answer,content:answer.content+part};
        if (frame === undefined) frame = requestAnimationFrame(() => { frame = undefined; publish(); });
      });
      const result = await Promise.race([stream, cancelled]);
      signal.throwIfAborted();
      answer = {...answer,status:'complete',usage:result.usage,outputLimited:result.limited};
    } catch (e) {
      const stopped = signal.aborted && !timedOut;
      const error = timedOut ? 'Timed out' : e instanceof ChatError ? e.message : 'Connection interrupted';
      answer = {...answer,status:stopped ? 'stopped' : 'error',error};
    } finally {
      clearTimeout(deadline);
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (this.run === run) {
        publish();
        this.run = undefined;
        this.update({busy:false});
      }
    }
  }
}
