import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Activity, ArrowDown, CodeXml, Coins, FileText, Mail, Menu, Plus, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Composer } from './components/Composer';
import { MessageView } from './components/MessageView';
import { ThemeToggle } from './components/ThemeToggle';
import { Mark } from './components/Mark';
import type { Session } from './session';

const starters = [
  { icon:Mail, label:'Draft an email', prompt:'Write a short email asking my team to review a prototype.' },
  { icon:FileText, label:'Plan a project', prompt:'Help me plan a small project, starting with a testable idea.' },
  { icon:CodeXml, label:'Write code', prompt:'Write a JavaScript function that adds two numbers.' },
];

export function Chat({ session }: { session: Session }) {
  const { chats, theme, busy } = useSyncExternalStore(session.subscribe,session.get);
  const active = chats[0];
  const messages = active.messages;
  const thread = session.options.layout === 'thread';
  const [nav, setNav] = useState(false);
  const [drafts, setDrafts] = useState<Record<string,string>>({});
  const draft = drafts[active.id] || '';
  const setDraft = (value: string) => setDrafts(d => ({...d, [active.id]:value}));
  const [follow, setFollow] = useState(true);
  const [atBottom, setAtBottom] = useState(true);
  const [panel,setPanel] = useState<'about'|'settings'|{deleteId:string} | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const closeNav = useCallback(() => setNav(false),[]);
  const focus = () => requestAnimationFrame(() => input.current?.focus({preventScroll:true}));
  const bottom = useCallback(() => {
    const el = scroll.current;
    if (el) el.scrollTop = el.scrollHeight;
    setAtBottom(true);
  },[]);
  useLayoutEffect(() => { if (messages.length) bottom(); },[active.id,messages.length,bottom]);
  useLayoutEffect(() => { if (follow && atBottom && messages.length) bottom(); },[messages,atBottom,follow,bottom]);
  useEffect(() => { if (panel) dialog.current?.showModal(); },[panel]);

  function submit() {
    if (session.send(draft)) { setDraft(''); bottom(); focus(); }
  }
  function fresh() {
    session.newChat();
    closeNav();
    focus();
  }
  function exportChats(id?: string) {
    const text = chats.filter(c => c.messages.length && (!id || c.id === id))
      .map(c => c.title + '\n\n' + c.messages.map(m =>
        (m.role === 'user' ? 'You' : session.name) + '\n' + m.content).join('\n\n')).join('\n\n---\n\n');
    const a = document.createElement('a');
    a.download = 'conversations.txt';
    a.href = URL.createObjectURL(new Blob([text], {type:'text/plain;charset=utf-8'}));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const measured = messages.flatMap(m => m.usage?.output === undefined ? [] : [m.usage.output]);
  return <div className="jasmine" data-theme={theme}>
    <div className={'app-shell' + (session.workspace ? '' : ' single')}>
      {session.workspace && <Sidebar conversations={chats} name={session.name} activeId={active.id}
        runningId={busy ? active.id : undefined} readOnly={false} mobileOpen={nav} onClose={closeNav}
        onNew={fresh} onRename={session.rename} onExport={exportChats}
        onSelect={id => { session.select(id); closeNav(); focus(); }}
        onSettings={() => { setPanel('settings'); closeNav(); }}
        onDelete={deleteId => { setPanel({deleteId}); closeNav(); }}
        onAbout={() => { setPanel('about'); closeNav(); }} />}
      <main className="chat-workspace">
        {!thread && <header className="topbar">
          <div className="topbar-left">
            {session.workspace ? <button className="icon-button mobile-menu" aria-label="Open sidebar"
              onClick={() => setNav(true)}><Menu size={20}/></button>
              : <button className="icon-button" onClick={fresh} aria-label="New conversation"><Plus size={18}/></button>}
            <span className="conversation-title">{active.title}</span>
          </div>
          <div className="model-picker"><span className="model-status" />
            <span className="model-picker-name">{session.demo ? session.name : session.label}</span>
            <span className="mock-badge">{session.demo ? 'DEMO' : 'API'}</span></div>
          <div className="topbar-actions"><ThemeToggle theme={theme}
            onToggle={() => session.setTheme(theme === 'light' ? 'dark' : 'light')} /></div>
        </header>}
        <div ref={scroll} className={'conversation-scroll' + (!messages.length ? ' empty-scroll' : '')}
          tabIndex={0} onScroll={event => {
            const el = event.currentTarget;
            setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 72);
          }}>
          {!messages.length && !thread && <section className="welcome">
            <div className="welcome-flower"><Mark size={56} /></div>
            <h1>Good things start<br/>with a conversation<span>.</span></h1>
            <p className="welcome-subtitle">Ask a question, shape an idea, or make something useful.</p>
            <div className="quick-actions">{starters.map(({label,icon:Icon,prompt}) =>
              <button key={label} onClick={() => { setDraft(prompt); focus(); }}>
                <Icon size={26} strokeWidth={1.6} /><span>{label}</span>
              </button>)}</div>
          </section>}
          {!!messages.length && <section className="message-thread" aria-label="Conversation">
            {messages.map((message,i) => <MessageView key={message.id} message={message} name={session.name}
              canRetry={!busy && i === messages.length-1} onRetry={() => { bottom(); session.retry(); }}
              onContinue={() => session.send('Continue the previous answer from where you left off.')} />)}
          </section>}
        </div>
        {!atBottom && !!messages.length && <button className="jump-bottom" aria-label="Scroll to latest reply"
          onClick={bottom}><ArrowDown size={16}/></button>}
        {!thread && <div className="composer-area">
          <div className="conversation-metrics"><div className="conversation-metrics-row">
            <span className="usage-total"><Coins size={14}/><strong>{measured.length
              ? measured.reduce((a,b) => a+b,0).toLocaleString() : '—'}</strong> recorded output tokens</span>
            <span className={'usage-status' + (busy ? ' active' : '')} role="status"><Activity size={14}/>{busy ? 'Generating' : 'Ready'}</span>
          </div></div>
          <Composer name={session.name} value={draft} onChange={setDraft} busy={busy} stopping={false}
            inputRef={input} mock={session.demo} disabled={false} onSend={submit} onStop={session.stop} />
        </div>}
        {thread && <span role="status" className="sr-only">{busy ? 'Generating' : 'Ready'}</span>}
      </main>
      {panel && <dialog className="dialog" ref={dialog} aria-labelledby="dialog-title" onClose={() => setPanel(null)}>
        <div className="dialog-heading">
          <h2 id="dialog-title">{panel === 'about' ? session.name : panel === 'settings' ? 'Chat settings' : 'Delete conversation?'}</h2>
          <button className="icon-button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={18}/></button>
        </div>
        {panel === 'about' ? <>
          <p>{session.demo ? 'This offline demo uses sample replies. No messages leave this page.' :
            'Each request sends your question and completed turns to the configured API. The provider controls its retention policy.'}</p>
          <p>The conversation list clears on reload. Export creates a plain text copy on your device.</p>
        </> : panel === 'settings' ? <>
          <p>Change how replies appear in this tab.</p>
          <label className="info-toggle"><input type="checkbox" checked={follow}
            onChange={event => setFollow(event.target.checked)} />Follow streaming replies</label>
        </> : <>
          <p>This removes the conversation from this tab.</p>
          <div className="dialog-actions">
            <button className="secondary-button" onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="danger-button" disabled={busy} onClick={() => {
              session.remove(panel.deleteId);
              setDrafts(current => {const next = {...current}; delete next[panel.deleteId]; return next;});
              dialog.current?.close();
            }}>Delete</button>
          </div>
        </>}
      </dialog>}
    </div>
  </div>;
}
