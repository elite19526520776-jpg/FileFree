import { useEffect, useRef, useState } from 'react';
import type { Quad } from '../../core/scan/geometry';
import { runJob } from '../../work/run';

type Facing = 'environment' | 'user';
type TorchTrack = MediaTrackCapabilities & { torch?: boolean };
const stopTracks = (stream?: MediaStream) => stream?.getTracks().forEach(track => track.stop());

function frame(video: HTMLVideoElement, canvas: HTMLCanvasElement, edge: number) {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return false;
  const scale = Math.min(1, edge / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return false;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return true;
}

export function useCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const active = useRef<MediaStream>(undefined);
  const sequence = useRef(0);
  const [stream, setStream] = useState<MediaStream>();
  const [facing, setFacing] = useState<Facing>('environment');
  const [waiting, setWaiting] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<'scanCameraUnavailable' | 'scanTorchError'>();
  const [torch, setTorch] = useState(false);
  const [edges, setEdges] = useState<Quad | null>(null);

  function stop() {
    sequence.current++;
    stopTracks(active.current);
    active.current = undefined;
    setReady(false);
    setStream(undefined);
    setWaiting(false);
    setTorch(false);
    setEdges(null);
  }

  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') stop(); };
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', hide);
      sequence.current++;
      stopTracks(active.current);
      active.current = undefined;
    };
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!stream || !element) return;
    element.srcObject = stream;
    const controller = new AbortController();
    void element.play().catch(() => {
      if (controller.signal.aborted) return;
      stop();
      setError('scanCameraUnavailable');
    });
    const track = stream.getVideoTracks()[0];
    const ended = () => { stop(); setError('scanCameraUnavailable'); };
    track?.addEventListener('ended', ended, { once: true });
    const sample = document.createElement('canvas');
    let timer: ReturnType<typeof setTimeout>;
    async function detect() {
      try {
        if (element && frame(element, sample, 360)) {
          const pixels = sample.getContext('2d')!.getImageData(0, 0, sample.width, sample.height);
          const outline = await runJob({ kind: 'scanEdges', frame: pixels }, controller.signal);
          if (!controller.signal.aborted) setEdges(outline);
        }
      } catch {
        if (!controller.signal.aborted) setEdges(null);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(detect, 850);
      }
    }
    timer = setTimeout(detect, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
      track?.removeEventListener('ended', ended);
      element.srcObject = null;
      sample.width = sample.height = 1;
    };
  }, [stream]);

  async function start(mode: Facing = 'environment') {
    stop();
    const id = sequence.current;
    setWaiting(true);
    setError(undefined);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error();
      const next = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: mode }, width: { ideal: 1920 }, height: { ideal: 1440 } },
      });
      if (sequence.current !== id) { stopTracks(next); return; }
      active.current = next;
      setFacing(mode);
      setStream(next);
    } catch {
      if (sequence.current === id) setError('scanCameraUnavailable');
    } finally {
      if (sequence.current === id) setWaiting(false);
    }
  }

  const track = stream?.getVideoTracks()[0];
  const supportsTorch = (track?.getCapabilities?.() as TorchTrack | undefined)?.torch === true;
  async function toggleTorch() {
    if (!track || !supportsTorch) return;
    try {
      const settings = { torch: !torch } as MediaTrackConstraintSet;
      await track.applyConstraints({ advanced: [settings] });
      if (track === active.current?.getVideoTracks()[0]) { setError(undefined); setTorch(!torch); }
    } catch { if (track === active.current?.getVideoTracks()[0]) setError('scanTorchError'); }
  }

  async function capture() {
    const element = video.current;
    if (!element) return undefined;
    const id = sequence.current;
    const canvas = document.createElement('canvas');
    try {
      if (!frame(element, canvas, 2400)) return undefined;
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.94));
      if (blob?.type === 'image/jpeg' && sequence.current === id) return new File([blob], 'camera.jpg', { type: blob.type });
    } finally { canvas.width = canvas.height = 1; }
  }

  return { video, stream, facing, waiting, ready, setReady, error, edges, torch, supportsTorch,
    start, stop, toggleTorch, capture };
}
