import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Download, MessageSquare, MoreHorizontal, Pencil, Plus, Search, Settings2, Trash2, X } from 'lucide-react';
import type { Conversation } from '../types';
import { Mark } from './Mark';

type Props = {
  name: string;
  conversations: Conversation[];
  activeId: string | null;
  runningId?: string;
  mobileOpen: boolean;
  readOnly: boolean;
  onClose: () => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onSettings: () => void;
  onAbout: () => void;
  onExport: (id?: string) => void;
};

export function Sidebar(props: Props) {
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLElement>(null);
  const items = props.conversations.filter(item =>
    item.messages.length > 0 && item.title.toLowerCase().includes(query.toLowerCase()),
  );
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (!event.composedPath().some(node => node instanceof Element && node.classList.contains('chat-menu-wrap'))) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(null); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  useEffect(() => {
    if (props.mobileOpen) search.current?.focus();
    const focusSearch = (event: KeyboardEvent) => {
      if (event.composedPath().includes(root.current?.getRootNode() as Node) && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && root.current && getComputedStyle(root.current).visibility !== 'hidden') {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, [props.mobileOpen]);

  useEffect(() => {
    if (!props.mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (!event.composedPath().includes(root.current?.getRootNode() as Node)) return;
      if (event.key === 'Escape') props.onClose();
      if (event.key === 'Tab') {
        const focusables = root.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), a[href]',
        );
        if (!focusables?.length) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (event.shiftKey && (root.current?.getRootNode() as ShadowRoot)?.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (root.current?.getRootNode() as ShadowRoot)?.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [props.mobileOpen, props.onClose]);

  const saveTitle = (id: string) => {
    props.onRename(id, title);
    setRenaming(null);
  };
  return <>
    {props.mobileOpen && <button className="sidebar-scrim" aria-label="Close chat navigation" onClick={props.onClose} />}
    <aside ref={root} className={'sidebar' + (props.mobileOpen ? ' is-open' : '')} aria-label="Chat navigation">
      <div className="brand-row">
        <button className="brand" onClick={props.onNew} disabled={props.readOnly} aria-label={props.name + ' home'}>
          <Mark size={37} />
          <strong>{props.name}</strong>
        </button>
        <button className="icon-button mobile-close" aria-label="Close sidebar" onClick={props.onClose}><X size={18} /></button>
      </div>
      {!props.readOnly && <button className="new-chat-button" onClick={() => { setQuery(''); props.onNew(); }}><Plus size={17} />New conversation<span className="new-chat-symbol">↗</span></button>}
      <div className="search-box">
        <Search size={15} />
        <input ref={search} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
        {query ? <button aria-label="Clear search" className="icon-button compact" onClick={() => setQuery('')}><X size={13} /></button> : <kbd className="search-shortcut">⌘ K</kbd>}
      </div>
      <div className="section-label">CONVERSATIONS<span>{props.conversations.filter(item => item.messages.length > 0).length || '—'}</span></div>
      <nav className="conversation-list" aria-label="Conversations">
        {items.length === 0 ? <div className="sidebar-empty">
          <MessageSquare size={21} strokeWidth={1.4} />
          <p>{query ? 'No conversations found.' : 'No conversations yet.'}</p>
          {query ? <span>Try a different search.</span> : props.readOnly && <span>History is specific to this browser and address.</span>}
        </div> : items.map(item => <div className={'chat-item' + (props.activeId === item.id ? ' selected' : '')} key={item.id}>
          {renaming === item.id && !props.readOnly ? <form className="rename-form" onSubmit={event => { event.preventDefault(); saveTitle(item.id); }}>
            <input aria-label="Conversation title" autoFocus value={title} maxLength={100} onChange={event => setTitle(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setRenaming(null); }} />
            <button className="icon-button compact" type="submit" aria-label="Save conversation title"><Check size={15} /></button>
          </form> : <>
            <button className="chat-select" disabled={Boolean(props.runningId)} onClick={() => props.onSelect(item.id)} aria-current={props.activeId === item.id ? 'page' : undefined}>
              {props.runningId === item.id ? <span className="activity-dot" /> : <MessageSquare size={15} />}
              <span>{item.title}</span>
            </button>
            <div className="chat-menu-wrap">
              <button className="icon-button compact chat-options" aria-label={'Options for ' + item.title} aria-expanded={menu === item.id} onClick={() => setMenu(menu === item.id ? null : item.id)}><MoreHorizontal size={16} /></button>
              {menu === item.id && <div className="chat-menu">
                <button onClick={() => { props.onExport(item.id); setMenu(null); }}><Download size={14} />Export conversation</button>
                {!props.readOnly && <><button onClick={() => { setTitle(item.title); setRenaming(item.id); setMenu(null); }}><Pencil size={14} />Rename</button>
                <button disabled={props.runningId === item.id} onClick={() => { props.onDelete(item.id); setMenu(null); }} className="danger"><Trash2 size={14} />Delete conversation</button></>}
              </div>}
            </div>
          </>}
        </div>)}
      </nav>
      <button className="export-conversations" onClick={() => props.onExport()} disabled={!props.conversations.some(item => item.messages.length > 0)}><Download size={15} />Export conversations</button>
      <div className="sidebar-footer">
        <button className="workspace-button" onClick={props.onAbout}>
          <span className="workspace-avatar">{props.name[0]}</span><span><strong>This tab</strong><small>Clears on reload</small></span><ChevronDown size={14} />
        </button>
        <button className="icon-button" aria-label="Open chat settings" onClick={props.onSettings}><Settings2 size={17} /></button>
      </div>
      <button className="preview-note" onClick={props.onAbout}>About {props.name} <ArrowUpRight size={12} /></button>
    </aside>
  </>;
}
