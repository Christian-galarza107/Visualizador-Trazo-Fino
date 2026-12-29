import { useEffect, useRef } from 'preact/hooks';

/** Palanca táctil para caminar: arrastrar mueve, soltar detiene. */
export function Palanca({ empujar }: { empujar: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null), perilla = useRef<HTMLElement>(null), dedo = useRef<number | null>(null);
  const poner = (x: number, y: number) => { const l = Math.max(1, Math.hypot(x, y)); perilla.current!.style.transform = `translate(${(x / l) * 34}px,${(y / l) * 34}px)`; const m = Math.hypot(x, y) < 0.14; empujar(m ? 0 : x / l, m ? 0 : -y / l); };
  const mover = (e: PointerEvent) => { if (dedo.current !== e.pointerId) return; const r = base.current!.getBoundingClientRect(); poner((e.clientX - r.left - r.width / 2) / 40, (e.clientY - r.top - r.height / 2) / 40); };
  const soltar = (e: PointerEvent) => { if (dedo.current !== e.pointerId) return; dedo.current = null; poner(0, 0); };
  useEffect(() => () => empujar(0, 0), []);
  return (
    <div class="palanca" ref={base} role="group" aria-label="Palanca para caminar" onPointerDown={(e) => { if (dedo.current !== null) return; dedo.current = e.pointerId; try { base.current!.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ } mover(e); }} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} onLostPointerCapture={soltar}><i ref={perilla} /></div>
  );
}
