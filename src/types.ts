export type Theme = 'light' | 'dark';
export type Layout = 'workspace' | 'compact' | 'thread';
export type Options = {
  mode?: 'demo' | 'api';
  baseUrl?: string;
  model?: string;
  name?: string;
  layout?: Layout;
  theme?: Theme;
  /** Optional short-lived user token. Never bundle a service key. */
  getAccessToken?: (signal: AbortSignal) => Promise<string>;
  onBusyChange?: (busy: boolean) => void;
};
export type Handle = {
  send: (text: string) => boolean;
  stop: () => void;
  newChat: () => void;
  focus: () => void;
  setTheme: (theme: Theme) => void;
  destroy: () => void;
};
export type Row = {role: 'assistant' | 'user'; content: string};
export type Usage = { output?: number; prompt?: number; generationMs?: number; firstTextMs?: number };
export type Message = Row & {
  id: string;
  status: 'streaming' | 'complete' | 'error' | 'stopped';
  model?: string;
  usage?: Usage;
  error?: string;
  outputLimited?: boolean;
};
export type Conversation = {id: string; title: string; messages: Message[]};
export type Transport = (
  messages: Row[], signal: AbortSignal, append: (text: string) => void,
) => Promise<{usage: Usage; limited: boolean}>;
