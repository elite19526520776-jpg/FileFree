import type { Quad } from '../../core/scan/geometry';

export function Outline({ quad }: { quad: Quad }) {
  return <svg className="scan-outline" aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none">
    <polygon points={quad.map(p => (p.x * 1000) + ',' + (p.y * 1000)).join(' ')} vectorEffect="non-scaling-stroke" />
  </svg>;
}
