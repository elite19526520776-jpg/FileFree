import { useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { Translate } from '../../i18n';

export default function Sample({ t, disabled, open }: {
  t: Translate; disabled: boolean; open: (file?: File) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1000, 1300);
    ctx.fillStyle = '#193e32';
    ctx.font = 'bold 99px Georgia, serif';
    ctx.fillText(t('scanExampleTitle'), 78, 180, 850);
    ctx.fillRect(80, 236, 840, 5);
    ctx.font = '48px Arial, sans-serif';
    ctx.fillText(t('scanExampleDay'), 80, 330);
    for (const [x, y, scale] of [[320, 910, .74], [675, 910, .86], [490, 930, 1.2]] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#714632';
      ctx.fillRect(-12, -98, 24, 98);
      ctx.fillStyle = scale > 1 ? '#24553c' : '#8ba575';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const w = 165 - i * 31, h = -65 - i * 99;
        ctx.moveTo(-w, h); ctx.lineTo(0, h - 204); ctx.lineTo(w, h); ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = '#193e32';
    ctx.font = 'bold 56px Arial, sans-serif';
    ctx.fillText(t('scanExampleTopic'), 80, 1070);
    ctx.font = '48px Arial, sans-serif';
    ctx.fillText(t('scanExampleText'), 80, 1176, 840);
  }, [t]);
  return <button className="scan-sample" type="button" disabled={disabled} onClick={event => {
    const button = event.currentTarget;
    canvas.current?.toBlob(blob => {
      if (button.isConnected && !button.disabled) {
        open(blob ? new File([blob], 'sample.png', { type: 'image/png' }) : undefined);
      }
    });
  }}>
    <canvas ref={canvas} width={1000} height={1300} aria-hidden="true" />
    <span>{t('scanSample')} <ArrowUpRight size={17} aria-hidden="true" /></span>
  </button>;
}
