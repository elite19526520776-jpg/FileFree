import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { ArrowDown, ArrowUp, Camera, GripVertical, Pencil, RotateCw, X } from 'lucide-react';
import type { Translate } from '../../i18n';
import { move, useObjectUrl } from '../files';
import type { StudioPage } from './types';

function Thumb({ page }: { page: StudioPage }) {
  const url = useObjectUrl(page.thumb);
  return <span className="scan-thumb" aria-hidden="true">
    {url && <img src={url} loading="lazy" alt="" style={{ transform: 'rotate(' + page.edits.turn + 'deg)' }} />}
  </span>;
}

export default function PageList({ pages, t, disabled, change, edit, retake }: {
  pages: StudioPage[]; t: Translate; disabled: boolean;
  change: (pages: StudioPage[]) => void; edit: (page: StudioPage) => void; retake: (page: StudioPage) => void;
}) {
  const drag = useRef<{ pointer: number; id: number; target: number }>(null);
  const list = useRef<HTMLOListElement>(null);
  const [target, setTarget] = useState<number>();

  function hover(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    const root = list.current;
    if (!current || current.pointer !== event.pointerId || !root) return;
    const bounds = root.getBoundingClientRect();
    if (event.clientY > bounds.bottom - 24 && event.clientY < bounds.bottom + 24) root.scrollTop += 18;
    if (event.clientY < bounds.top + 24 && event.clientY > bounds.top - 24) root.scrollTop -= 18;
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-scan-page]');
    current.target = row && root.contains(row) ? Number(row.dataset.scanPage) : current.id;
    setTarget(current.target);
  }

  function finish() { drag.current = null; setTarget(undefined); }

  return <ol className="rows scan-page-list" ref={list}>
    {pages.map((page, index) => {
      const label = t('page') + ' ' + (index + 1);
      return <li key={page.id} data-scan-page={page.id} className={target === page.id ? 'scan-drop-target' : undefined}>
        <button className="icon-button scan-grip" aria-label={t('scanReorder') + ' ' + label} type="button"
          disabled={disabled || pages.length < 2} tabIndex={-1}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            drag.current = { pointer: event.pointerId, id: page.id, target: page.id };
            event.currentTarget.setPointerCapture(event.pointerId);
            setTarget(page.id);
          }} onPointerMove={hover} onPointerUp={event => {
            hover(event);
            const current = drag.current;
            if (current && current.id !== current.target && current.pointer === event.pointerId) {
              const from = pages.findIndex(item => item.id === current.id);
              const to = pages.findIndex(item => item.id === current.target);
              if (from >= 0 && to >= 0) change(move(pages, from, to - from));
            }
            finish();
          }} onLostPointerCapture={finish}><GripVertical size={18} /></button>
        <Thumb page={page} />
        <div className="row-label"><strong>{label}</strong><small>{t(page.edits.filter)} · {page.edits.turn}°
          {page.transcript && ' · ' + t('scanOcrDone')}</small></div>
        <div className="scan-page-actions">
          <button type="button" className="icon-button" aria-label={t('scanEdit') + ' ' + (index + 1)}
            onClick={() => edit(page)} disabled={disabled}><Pencil size={16} /></button>
          <button type="button" className="icon-button" aria-label={t('scanRetake') + ' ' + (index + 1)}
            onClick={() => retake(page)} disabled={disabled}><Camera size={17} /></button>
          <button type="button" className="icon-button" aria-label={t('scanRotate') + ' ' + (index + 1)} disabled={disabled}
            onClick={() => change(pages.map(item => item.id === page.id ? { ...item, previous: item.edits, edits: {
              ...item.edits, turn: ((item.edits.turn + 90) % 360) as StudioPage['edits']['turn'],
            } } : item))}><RotateCw size={17} /></button>
          <button type="button" className="icon-button" aria-label={t('earlier') + ' ' + label}
            onClick={() => change(move(pages, index, -1))} disabled={disabled || index === 0}><ArrowUp size={17} /></button>
          <button type="button" className="icon-button" aria-label={t('later') + ' ' + label}
            onClick={() => change(move(pages, index, 1))} disabled={disabled || index === pages.length - 1}><ArrowDown size={17} /></button>
          <button type="button" className="icon-button" aria-label={t('remove') + ' ' + label}
            onClick={() => change(pages.filter(item => item.id !== page.id))} disabled={disabled}><X size={18} /></button>
        </div>
      </li>;
    })}
  </ol>;
}
