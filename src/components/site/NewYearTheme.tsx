'use client';

import { useEffect, useRef, useState } from 'react';

/*
 * The New Year dressing.
 *
 * Two pieces, both self-contained: a countdown ribbon that sits above the
 * announcement bar, and a drift of gold light across the page. Nothing here
 * touches the header, the hero or any existing class, so switching the
 * theme off in settings leaves the site exactly as it was.
 *
 * The brand is already black and gold, so the season needs amplifying rather
 * than decorating: no snow, no confetti, no fireworks. What it adds is the
 * light those colours imply — motes rising through the dark sections, and a
 * slow sheen crossing the ribbon like a highlight travelling over foil.
 */

/** Pieces of the gap between now and the target, already floored. */
type Parts = { days: number; hours: number; minutes: number; seconds: number; done: boolean };

function split(ms: number): Parts {
  if (ms <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, done: true };
  const s = Math.floor(ms / 1000);
  return {
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
    done: false,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * One unit of the clock.
 *
 * Keyed on its own value so React replaces the node when the number changes,
 * which restarts the lift animation — the digits step up rather than blink.
 */
function Unit({ value, label }: { value: string; label: string }) {
  return (
    <span className="ny-unit">
      <span className="ny-digits" key={value}>
        {value}
      </span>
      <span className="ny-label">{label}</span>
    </span>
  );
}

function Countdown({ target, message }: { target: string; message: string }) {
  // Rendered empty on the server: the gap depends on the visitor's clock, and
  // a server-rendered figure would be wrong by the time it arrived and would
  // not match on hydration.
  const [parts, setParts] = useState<Parts | null>(null);

  useEffect(() => {
    // Midnight at the start of the target day, in the visitor's own zone.
    const [y, m, d] = target.split('-').map(Number);
    if (!y || !m || !d) return;
    const at = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();

    const tick = () => setParts(split(at - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [target]);

  if (!parts) return <span className="ny-placeholder" aria-hidden="true" />;

  if (parts.done) return <span className="ny-done">{message}</span>;

  return (
    <span className="ny-clock">
      <span className="ny-lead">COUNTDOWN TO 2027</span>
      <span className="ny-sep" aria-hidden="true">
        ✦
      </span>
      <span className="ny-units">
        <Unit value={String(parts.days)} label="d" />
        <Unit value={pad(parts.hours)} label="h" />
        <Unit value={pad(parts.minutes)} label="m" />
        <Unit value={pad(parts.seconds)} label="s" />
      </span>
    </span>
  );
}

/**
 * Gold motes rising through the page.
 *
 * Drawn on one canvas painted in `screen`, so the light adds to a dark
 * section and disappears into a white one without being told which is which.
 * It stops when the tab is hidden and never starts when the visitor has
 * asked for less motion.
 */
function Embers() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf: number | null = null;
    let last = performance.now();

    type Mote = { x: number; y: number; r: number; vy: number; drift: number; phase: number; a: number };
    let motes: Mote[] = [];

    const seed = (count: number) => {
      motes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + Math.random() * 1.6,
        vy: 8 + Math.random() * 16,
        drift: 6 + Math.random() * 12,
        phase: Math.random() * Math.PI * 2,
        a: 0.25 + Math.random() * 0.5,
      }));
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Density follows the area, with a ceiling so a large monitor does not
      // turn a hint of light into weather.
      seed(Math.max(14, Math.min(46, Math.round((w * h) / 42000))));
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);

      for (const p of motes) {
        p.y -= p.vy * dt;
        p.phase += dt * 0.6;
        if (p.y < -12) {
          p.y = h + 12;
          p.x = Math.random() * w;
        }
        const x = p.x + Math.sin(p.phase) * p.drift;
        // Fades in off the bottom edge and out again at the top, so nothing
        // is ever seen to appear or vanish.
        const edge = Math.min(1, Math.min(p.y, h - p.y) / 120);
        const alpha = p.a * Math.max(0, edge);
        if (alpha <= 0.01) continue;

        const g = ctx.createRadialGradient(x, p.y, 0, x, p.y, p.r * 5);
        g.addColorStop(0, `rgba(255, 226, 138, ${alpha})`);
        g.addColorStop(0.35, `rgba(255, 193, 48, ${alpha * 0.5})`);
        g.addColorStop(1, 'rgba(255, 184, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, p.y, p.r * 5, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf !== null) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      if (raf === null) return;
      cancelAnimationFrame(raf);
      raf = null;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    resize();
    start();
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={ref} className="ny-embers" aria-hidden="true" />;
}

export function NewYearTheme({
  target,
  message,
}: {
  target: string;
  message: string;
}) {
  return (
    <>
      <div className="ny-bar">
        <div className="ny-sheen" aria-hidden="true" />
        <div className="ny-bar-inner">
          <Countdown target={target} message={message} />
        </div>
      </div>
      <Embers />
    </>
  );
}
