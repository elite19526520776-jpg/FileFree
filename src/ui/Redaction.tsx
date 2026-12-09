import { useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { Plus, Undo2 } from 'lucide-react';
import { normalizeRegion } from '../core/image-plan';
import type { Region } from '../core/image-plan';
import type { Key, Translate } from '../i18n';

type Point = { x: number; y: number };
const style = (region: Region): CSSProperties => ({
  left: region.x * 100 + '%', top: region.y * 100 + '%',
  width: region.width * 100 + '%', height: region.height * 100 + '%',
});
const fields: [keyof Region, Key][] = [['x', 'regionX'], ['y', 'regionY'], ['width', 'regionW'], ['height', 'regionH']];

export default function Redaction({ url, regions, change, disabled, t }: {
  url: string; regions: Region[]; change: (value: Region[]) => void; disabled: boolean; t: Translate;
}) {
  const start = useRef<{ at: Point; pointer: number }>(null);
  const [draft, setDraft] = useState<Region>();
  const [entry, setEntry] = useState({ x: 10, y: 10, width: 25, height: 20 });
  const [invalid, setInvalid] = useState(false);
  function point(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  }

  function add(region: Region) {
    if (region.width <= 0 || region.height <= 0 || region.x < 0 || region.y < 0 ||
      region.x + region.width > 1.00000001 || region.y + region.height > 1.00000001 || regions.length >= 100) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    change([...regions, region]);
  }

  return <div className="redact">
    <p className="hint">{t('redactionHelp')}</p>
    <div className="redact-canvas" onPointerDown={event => {
      if (disabled || !event.isPrimary || event.button !== 0) return;
      start.current = { at: point(event), pointer: event.pointerId };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerMove={event => {
      if (start.current?.pointer === event.pointerId) setDraft(normalizeRegion(start.current.at, point(event)));
    }} onPointerUp={event => {
      if (start.current?.pointer !== event.pointerId) return;
      const region = normalizeRegion(start.current.at, point(event));
      if (region.width > 0 && region.height > 0) add(region);
      start.current = null;
      setDraft(undefined);
    }} onLostPointerCapture={() => { start.current = null; setDraft(undefined); }}>
      <img src={url} alt={t('redactionPreview')} draggable={false} />
      {regions.map((region, index) => <span key={index} style={style(region)} />)}
      {draft && <span className="draft" style={style(draft)} />}
    </div>
    <div className="fields">
      {fields.map(([key, label]) => <label key={key}>{t(label)}
        <input type="number" disabled={disabled} min={0} max={100} step="any"
          value={entry[key]} onChange={event => setEntry({ ...entry, [key]: Number(event.target.value) })} />
      </label>)}
    </div>
    <div className="row-actions">
      <button type="button" className="button secondary" disabled={disabled} onClick={() => add({
        x: entry.x / 100, y: entry.y / 100, width: entry.width / 100, height: entry.height / 100,
      })}><Plus size={17} />{t('addRegion')}</button>
      <button type="button" className="button secondary" disabled={disabled || !regions.length} onClick={() => {
        change(regions.slice(0, -1)); setInvalid(false);
      }}><Undo2 size={17} />{t('undoRegion')}</button>
      <span className="hint" role="status">{t('regionAdded') + ' (' + regions.length + ')'}</span>
    </div>
    {invalid && <p className="warning" role="alert">{t('settings')}</p>}
  </div>;
}
