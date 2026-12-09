import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { ArrowDown, ArrowUp, GripVertical, RotateCw, X } from 'lucide-react';
import type { PageEdit } from '../core/pages';
import type { PdfRender } from '../core/pdf-render';
import type { Translate } from '../i18n';
import { move } from './files';

function PageCanvas({ viewer, page, edge, label, unavailable }: {
  viewer: PdfRender; page: PageEdit; edge: number; label: string; unavailable?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current!;
    setFailed(false);
    const controller = new AbortController();
    void viewer.render(page.index, page.turn, canvas, edge, controller.signal).then(() => {
      if (!controller.signal.aborted) canvas.dataset.rendered = 'true';
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      delete canvas.dataset.rendered;
      canvas.width = canvas.height = 1;
    };
  }, [viewer, page.index, page.turn, edge]);

  return <><canvas ref={ref} width={1} height={1} role="img" aria-label={label} hidden={failed} />
    {failed && unavailable && <p className="hint" role="status">{unavailable}</p>}</>;
}

export default function PdfPages({ file, pages, change, disabled, t }: {
  file: File; pages: PageEdit[]; change: (pages: PageEdit[]) => void; disabled: boolean; t: Translate;
}) {
  const [viewer, setViewer] = useState<PdfRender>();
  const [notice, setNotice] = useState<'loading' | 'failed'>('loading');
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<number>();
  const [destination, setDestination] = useState<number>();
  const [dragged, setDragged] = useState<number>();
  const list = useRef<HTMLOListElement>(null);
  const pointer = useRef<{ source: number; target: number; id: number }>(null);
  const activePage = pages.find(page => page.index === selected);

  useEffect(() => {
    const controller = new AbortController();
    void import('../core/pdf-render').then(({ openPdfRender }) => openPdfRender(file, controller.signal)).then(render => {
      if (controller.signal.aborted) render.close();
      else setViewer(render);
    }).catch(() => { if (!controller.signal.aborted) setNotice('failed'); });
    return () => controller.abort();
  }, [file]);

  useEffect(() => {
    const root = list.current!;
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      setVisible(existing => {
        const next = new Set(existing);
        for (const entry of entries) {
          const index = Number((entry.target as HTMLElement).dataset.pdfPage);
          if (entry.isIntersecting) next.add(index);
          else next.delete(index);
        }
        return next;
      });
    }, { root, rootMargin: '72px 0px' });
    root.querySelectorAll('[data-pdf-page]').forEach(row => observer.observe(row));
    return () => observer.disconnect();
  }, []);

  function dragTo(event: PointerEvent<HTMLButtonElement>) {
    const active = pointer.current;
    const root = list.current;
    if (!active || active.id !== event.pointerId || !root) return;
    const rect = root.getBoundingClientRect();
    if (event.clientY >= rect.bottom - 24 && event.clientY <= rect.bottom + 32) root.scrollTop += 24;
    if (event.clientY <= rect.top + 24 && event.clientY >= rect.top - 32) root.scrollTop -= 24;
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-pdf-page]');
    if (row && root.contains(row)) {
      active.target = Number(row.dataset.pdfPage);
      setDestination(active.target);
    } else {
      active.target = active.source;
      setDestination(active.source);
    }
  }

  function clearDrag() {
    pointer.current = null;
    setDestination(undefined);
    setDragged(undefined);
  }

  return <>
    <p className="hint">{t('reorderHelp')}</p>
    {!viewer && <p className="hint" role="status">{t(notice === 'loading' ? 'preparing' : 'pdfPreviewUnavailable')}</p>}
    <ol ref={list} className="rows page-rows pdf-pages">
      {pages.map((page, index) => {
        const label = t('page') + ' ' + (page.index + 1);
        return <li key={page.index} data-pdf-page={page.index} className={
          dragged === page.index ? 'pdf-dragged' : destination === page.index ? 'pdf-destination' : undefined}>
          <button type="button" className="icon-button pdf-grip" tabIndex={-1} aria-label={t('reorderPage') + ' ' + label}
            disabled={disabled}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              pointer.current = { source: page.index, target: page.index, id: event.pointerId };
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragged(page.index);
            }}
            onPointerMove={dragTo}
            onPointerUp={event => {
              dragTo(event);
              const active = pointer.current;
              if (active && active.id === event.pointerId && active.source !== active.target) {
                const from = pages.findIndex(item => item.index === active.source);
                const to = pages.findIndex(item => item.index === active.target);
                if (from >= 0 && to >= 0) change(move(pages, from, to - from));
              }
              clearDrag();
            }}
            onLostPointerCapture={clearDrag}><GripVertical size={17} aria-hidden="true" /></button>
          <button type="button" className="pdf-thumb" disabled={disabled || !viewer}
            onClick={() => setSelected(page.index)} aria-label={t('previewPage') + ' ' + label}>
            {viewer && visible.has(page.index) && <PageCanvas viewer={viewer} page={page} edge={112} label={label} />}
          </button>
          <div className="row-label"><strong>{label}</strong><small>{page.turn}°</small></div>
          <button type="button" className="icon-button" aria-label={t('earlier') + ' ' + label}
            disabled={disabled || index === 0} onClick={() => change(move(pages, index, -1))}><ArrowUp size={17} /></button>
          <button type="button" className="icon-button" aria-label={t('later') + ' ' + label}
            disabled={disabled || index === pages.length - 1} onClick={() => change(move(pages, index, 1))}><ArrowDown size={17} /></button>
          <button type="button" className="icon-button" aria-label={t('rotate') + ' ' + label} disabled={disabled}
            onClick={() => change(pages.map(item => item.index === page.index ?
              { ...item, turn: ((item.turn + 90) % 360) as PageEdit['turn'] } : item))}><RotateCw size={17} /></button>
        </li>;
      })}
    </ol>
    {viewer && activePage && <figure className="pdf-preview">
      <figcaption>{t('previewPage')} · {t('page')} {activePage.index + 1}
        <button className="icon-button" aria-label={t('closePreview')} type="button" onClick={() => setSelected(undefined)}><X size={18} /></button>
      </figcaption>
      <PageCanvas viewer={viewer} page={activePage} edge={1200} label={t('previewPage') + ' ' + (activePage.index + 1)}
        unavailable={t('pdfPreviewUnavailable')} />
    </figure>}
  </>;
}