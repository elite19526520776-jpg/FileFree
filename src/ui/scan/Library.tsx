import { useEffect, useRef, useState } from 'react';
import { FileText, FolderOpen, Pencil, Save, Trash2, X } from 'lucide-react';
import { clearScans, listScans, loadScan, nameLimit, removeScan, renameScan, saveScan } from '../../core/scan/library';
import type { ScanEntry } from '../../core/scan/library';
import { printBytes } from '../../i18n';
import type { Language } from '../../i18n';
import { runJob } from '../../work/run';
import { libraryText } from './library-i18n';
import type { StudioPage } from './types';
import './library.css';

type LibraryProps = {
  pages: StudioPage[]; language: Language; disabled: boolean;
  onOpen: (pages: StudioPage[], name: string) => void; onBusy: (busy: boolean) => void;
};
type View = { action: 'title' | 'save' | 'clear' } | { action: 'rename' | 'replace' | 'delete'; entry: ScanEntry };
type Task = 'loading' | 'saving' | 'restoring' | 'updating';
type Message = 'stored' | 'renamed' | 'removed' | 'cleared';
type Failure = 'duplicate' | 'quota' | 'error' | 'damaged';

export default function Library({ disabled, onBusy, ...props }: LibraryProps) {
  const t = libraryText[props.language];
  const [initial, setInitial] = useState<'save' | 'title'>();
  function show(action?: 'save' | 'title') {
    setInitial(action);
    onBusy(!!action);
  }
  return <div className="library-buttons">
    <button className="button secondary" type="button" disabled={disabled} onClick={() => show('title')}>
      <FolderOpen size={17} />{t.title}
    </button>
    {props.pages.length > 0 && <button className="button secondary" type="button" disabled={disabled}
      onClick={() => show('save')}><Save size={17} />{t.save}</button>}
    {initial && <LibraryDialog {...props} initial={initial} close={() => show()} />}
  </div>;
}

function LibraryDialog({ pages, language, initial, close, onOpen }: Omit<LibraryProps, 'disabled' | 'onBusy'> & {
  initial: 'save' | 'title'; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<AbortController>(null);
  const [view, setView] = useState<View>({ action: initial });
  const [entries, setEntries] = useState<ScanEntry[]>([]);
  const [space, setSpace] = useState<number>();
  const [task, setTask] = useState<Task | undefined>('loading');
  const [progress, setProgress] = useState({ done: 0, total: 1 });
  const [message, setMessage] = useState<Message>();
  const [error, setError] = useState<Failure>();
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>();
  const t = libraryText[language];
  const folders = [...new Set(entries.map(entry => entry.folder))].sort((a, b) => a.localeCompare(b, language));
  const needle = query.trim().toLowerCase();
  const shown = entries.filter(entry => (filter === undefined || entry.folder === filter) &&
    (entry.name.toLowerCase().includes(needle) || entry.folder.toLowerCase().includes(needle)));
  const total = entries.reduce((bytes, entry) => bytes + entry.bytes, 0);
  const entry = 'entry' in view ? view.entry : undefined;
  const writing = task === 'saving' || task === 'updating';

  useEffect(() => {
    const modal = dialog.current!;
    let mounted = true;
    modal.showModal();
    void listScans().then(scans => {
      if (mounted) setEntries(scans);
    }).catch(() => {
      if (mounted) setError('error');
    }).finally(() => { if (mounted) setTask(undefined); });
    return () => { mounted = false; opener.current?.abort(); modal.close(); };
  }, []);

  useEffect(() => {
    if (!navigator.storage?.estimate) return;
    let mounted = true;
    void navigator.storage.estimate().then(({ quota, usage }) => {
      if (mounted && quota !== undefined && usage !== undefined) setSpace(Math.max(0, quota - usage));
    }).catch(() => { /* Some private browsing modes hide quota estimates. */ });
    return () => { mounted = false; };
  }, [entries]);

  useEffect(() => {
    const modal = dialog.current!;
    modal.scrollTop = 0;
    modal.querySelector<HTMLElement>('h2')?.focus();
  }, [view]);

  function navigate(next: View, notice?: Message) {
    setView(next);
    setMessage(notice);
    setError(undefined);
    if (next.action === 'rename') {
      setName(next.entry.name);
      setFolder(next.entry.folder);
    } else if (next.action === 'save') {
      setName('');
      setFolder(filter ?? '');
    }
  }

  async function restore(selected: ScanEntry) {
    const controller = new AbortController();
    opener.current = controller;
    setTask('restoring');
    setError(undefined);
    setMessage(undefined);
    setProgress({ done: 0, total: selected.count });
    try {
      const data = await loadScan(selected.id);
      controller.signal.throwIfAborted();
      const files = data.pages.map(({ original }, i) => new File([original], 'page-' + (i + 1), { type: original.type }));
      const samples = await runJob({ kind: 'scanImport', files }, controller.signal, (done, total) => setProgress({ done, total }));
      controller.signal.throwIfAborted();
      const restored = data.pages.map<StudioPage>(({ edits, transcript }, index) => ({
        ...samples[index]!, original: files[index]!, edits, id: index + 1,
        transcript: transcript && { ...transcript, edits },
      }));
      onOpen(restored, data.entry.name);
      close();
    } catch {
      if (!controller.signal.aborted) setError('damaged');
    } finally {
      opener.current = null;
      setTask(undefined);
    }
  }

  async function commit() {
    if (task) return;
    if (view.action === 'replace') { await restore(view.entry); return; }
    setTask(view.action === 'save' ? 'saving' : 'updating');
    setError(undefined);
    try {
      let notice: Message;
      if (view.action === 'save') {
        const saved = await saveScan(name.trim(), folder.trim(), pages.map(({ original, edits, transcript }) => ({
          original, edits,
          transcript: transcript?.edits === edits ? { text: transcript.text, lines: transcript.lines } : undefined,
        })));
        setEntries([saved, ...entries]);
        notice = 'stored';
      } else if (view.action === 'rename') {
        const next = await renameScan(view.entry, name.trim(), folder.trim());
        setEntries([next, ...entries.filter(item => item.id !== next.id)]);
        notice = 'renamed';
      } else if (view.action === 'delete') {
        await removeScan(view.entry.id);
        setEntries(entries.filter(item => item.id !== view.entry.id));
        notice = 'removed';
      } else if (view.action === 'clear') {
        await clearScans();
        setEntries([]);
        notice = 'cleared';
      } else return;
      setFilter(undefined);
      setQuery('');
      navigate({ action: 'title' }, notice);
    } catch (failure) {
      const code = failure instanceof DOMException ? failure.name : '';
      setError(code === 'QuotaExceededError' ? 'quota' : code === 'ConstraintError' ? 'duplicate' : 'error');
    } finally { setTask(undefined); }
  }

  return <dialog className="scan-library" aria-labelledby="library-title" ref={dialog}
    onCancel={event => { event.preventDefault(); if (!writing) close(); }}>
    <header>
      <h2 id="library-title" tabIndex={-1}>{t[view.action]}</h2>
      <button className="icon-button" type="button" disabled={writing} aria-label={t.close} onClick={close}><X size={20} /></button>
    </header>
    <div className="library-body panel">
      {task && <div className="job-status" role="status">{t[task]}
        {task === 'restoring' && <progress value={progress.done} max={progress.total} aria-label={t.restoring} />}
      </div>}
      {error && <p role="alert" className="warning">{t[error]}</p>}
      {message && <p role="status" className="success">{t[message]}</p>}
      {view.action === 'title' ? <>
        {!!entries.length && <div className="library-fields">
          <label>{t.search}<input type="search" value={query} maxLength={nameLimit} autoComplete="off"
            onChange={event => setQuery(event.target.value)} /></label>
          <label>{t.filter}<select value={filter === undefined ? '' : 'folder:' + filter}
            onChange={event => setFilter(event.target.value ? event.target.value.slice(7) : undefined)}>
            <option value="">{t.any}</option>
            {folders.map(value => <option key={value} value={'folder:' + value}>{value || t.unfiled}</option>)}
          </select></label>
        </div>}
        {!task && !error && !shown.length && <p className="library-empty">{entries.length ? t.none : t.empty}</p>}
        <ul className="library-list">
          {shown.map(item => <li key={item.id}>
            <FileText className="library-file" size={20} aria-hidden="true" />
            <div className="library-info">
              <strong>{item.name}</strong>
              <span>{item.folder || t.unfiled} · {t.pages} {item.count} · {printBytes(item.bytes, language)}</span>
              <time dateTime={new Date(item.modified).toISOString()}>{new Date(item.modified).toLocaleString(language, {
                dateStyle: 'medium', timeStyle: 'short',
              })}</time>
            </div>
            <div className="library-buttons">
              <button className="button secondary" type="button" disabled={!!task} aria-label={t.open + ' ' + item.name}
                onClick={() => pages.length ? navigate({ action: 'replace', entry: item }) : void restore(item)}>{t.open}</button>
              <button className="icon-button" type="button" disabled={!!task} aria-label={t.rename + ' ' + item.name}
                title={t.rename} onClick={() => navigate({ action: 'rename', entry: item })}><Pencil size={17} /></button>
              <button className="icon-button library-remove" type="button" disabled={!!task} aria-label={t.delete + ' ' + item.name}
                title={t.delete} onClick={() => navigate({ action: 'delete', entry: item })}><Trash2 size={17} /></button>
            </div>
          </li>)}
        </ul>
        <div className="library-buttons">
          {!!pages.length && <button className="button secondary" disabled={!!task} type="button"
            onClick={() => navigate({ action: 'save' })}><Save size={16} />{t.save}</button>}
          {(!!entries.length || error === 'error') && <button type="button" className="text-button library-remove"
            disabled={!!task} onClick={() => navigate({ action: 'clear' })}>{t.clear}</button>}
        </div>
      </> : <form onSubmit={event => { event.preventDefault(); void commit(); }}>
        {view.action === 'save' || view.action === 'rename' ? <>
          <div className="library-fields">
            <label>{t.name}<input required maxLength={nameLimit} autoComplete="off" spellCheck={false} value={name}
              disabled={writing} onChange={event => setName(event.target.value)} /></label>
            <label>{t.folder}<input list="library-folders" maxLength={nameLimit} autoComplete="off" spellCheck={false}
              value={folder} disabled={writing} placeholder={t.unfiled} onChange={event => setFolder(event.target.value)} /></label>
            <datalist id="library-folders">{folders.filter(Boolean).map(value => <option key={value} value={value} />)}</datalist>
          </div>
          {view.action === 'save' && <p className="hint">{t.original}</p>}
        </> : <>
          {entry && <strong>{entry.name}</strong>}
          <p>{t[view.action === 'clear' ? 'clearPrompt' : view.action === 'delete' ? 'deletePrompt' : 'replacePrompt']}</p>
        </>}
        <div className="library-buttons">
          <button type="button" disabled={!!task} className="button secondary"
            onClick={() => navigate({ action: 'title' })}>{t.cancel}</button>
          <button type="submit" className={'button ' + (view.action === 'delete' || view.action === 'clear' ? 'library-danger' : 'primary')}
            disabled={!!task || ((view.action === 'save' || view.action === 'rename') && !name.trim())}>
            {t[view.action === 'save' ? 'saveLocal' : view.action === 'rename' ? 'apply' : view.action]}
          </button>
        </div>
      </form>}
      <footer>
        <div>{t.images} · {printBytes(total, language)}</div>
        {space !== undefined && <div>{t.capacity} · {printBytes(space, language)}</div>}
        <p>{t.warning}</p>
      </footer>
    </div>
  </dialog>;
}
