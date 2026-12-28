'use client';

import { useEffect, useRef, useState } from 'react';

/*
 * The New Year dressing.
 *
 * Self-contained: a countdown ribbon that sits above the announcement bar,
 * a drift of gold light across the page, and a single bloom at midnight.
 * Nothing here touches the header, the hero or any existing class, so
 * switching the theme off leaves the site exactly as it was.
 *
 * The brand is already black and gold, so the season wants amplifying rather
 * than decorating: no snow, no confetti, no fireworks. What it adds is the
 * light those colours imply - figures struck on plates like a scoreboard, a
 * slow sheen crossing them as light travels over foil, dust rising through
 * the dark sections, and one bloom of gold as the year turns.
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

/** The year the countdown is running to, read off the target date. */
const yearOf = (target: string) => target.split('-')[0] || '';

/**
 * One figure of the clock, struck on its own plate.
 *
 * The figure is keyed on its own value so React replaces the node when the
 * number changes, which restarts the lift animation: the digits step up
 * rather than blink.
 */
function Unit({ value, label }: { value: string; label: string }) {
  return (
    <span className="ny-unit">
      <span className="ny-plate">
        <span className="ny-digits" key={value}>
          {value}
        </span>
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
  // Set only when the clock is watched through zero, never when the page is
  // opened after the event - a bloom for an hour already past is a lie.
  const [turned, setTurned] = useState(false);

  useEffect(() => {
    // Midnight at the start of the target day, in the visitor's own zone.
    const [y, m, d] = target.split('-').map(Number);
    if (!y || !m || !d) return;
    const at = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();

    let wasRunning = false;
    const tick = () => {
      const next = split(at - Date.now());
      if (next.done && wasRunning) setTurned(true);
      wasRunning = !next.done;
      setParts(next);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [target]);

  if (!parts) return <span className="ny-placeholder" aria-hidden="true" />;

  if (parts.done) {
    return (
      <>
        <span className="ny-done">{message}</span>
        {turned && <Bloom />}
      </>
    );
  }

  // How far through the current minute we are, drawn as a hairline along the
  // foot of the ribbon. A countdown that only steps numbers feels static;
  // one continuous measure makes the time read as moving.
  const through = (60 - parts.seconds) / 60;

  return (
    <span className="ny-clock">
      <span className="ny-lead">Countdown to {yearOf(target)}</span>
      <span className="ny-glint" aria-hidden="true" />
      <span className="ny-units">
        <Unit value={String(parts.days)} label="days" />
        <Unit value={pad(parts.hours)} label="hrs" />
        <Unit value={pad(parts.minutes)} label="min" />
        <Unit value={pad(parts.seconds)} label="sec" />
      </span>
      <span
        className="ny-minute"
        aria-hidden="true"
        style={{ transform: `scaleX(${through.toFixed(4)})` }}
      />
    </span>
  );
}

/**
 * The turn of the year: one bloom of gold, then gone.
 *
 * Mounted only on the tick that crosses midnight, and it removes itself when
 * the animation ends, so nothing is left painting over the page afterwards.
 */
function Bloom() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setShow(false), 2800);
    return () => window.clearTimeout(id);
  }, []);
  if (!show) return null;
  return <span className="ny-bloom" aria-hidden="true" />;
}

/**
 * Gold dust rising through the page.
 *
 * Drawn on one canvas painted in `screen`, so the light adds to a dark
 * section and disappears into a white one without being told which is which.
 *
 * Three depths: the near motes are larger, faster and brighter, the far ones
 * barely there. Depth is also what drives the parallax - scrolling moves the
 * near layer further than the far one, which is what stops a fixed canvas
 * from reading as a sheet of glass in front of the site.
 *
 * It stops when the tab is hidden and never starts when the visitor has
 * asked for less motion.
 */
function Dust() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let raf: number | null = null;
    let last = performance.now();
    let scrolled = window.scrollY;

    type Mote = {
      x: number;
      y: number;
      r: number;
      vy: number;
      drift: number;
      phase: number;
      twinkle: number;
      a: number;
      depth: number;
    };
    let motes: Mote[] = [];

    const seed = (count: number) => {
      motes = Array.from({ length: count }, () => {
        // 0 is far, 1 is near. Squared so most of the dust sits in the
        // distance and only a few come close.
        const depth = Math.pow(Math.random(), 2);
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          r: 0.5 + depth * 1.9,
          vy: 6 + depth * 22,
          drift: 5 + depth * 14,
          phase: Math.random() * Math.PI * 2,
          twinkle: 0.6 + Math.random() * 1.4,
          a: 0.18 + depth * 0.55,
          depth,
        };
      });
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Density follows the area, with a ceiling so a large monitor does not
      // turn a hint of light into weather.
      seed(Math.max(18, Math.min(58, Math.round((w * h) / 34000))));
    };

    const onScroll = () => {
      const now = window.scrollY;
      const moved = now - scrolled;
      scrolled = now;
      // Parallax: the page moving down lifts the dust with it, the near
      // layer more than the far. Kept to a fraction of the real distance so
      // a long flick does not throw everything off screen.
      for (const p of motes) p.y -= moved * (0.04 + p.depth * 0.16);
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);

      for (const p of motes) {
        p.y -= p.vy * dt;
        p.phase += dt * 0.6;
        if (p.y < -16) {
          p.y = h + 16;
          p.x = Math.random() * w;
        } else if (p.y > h + 24) {
          p.y = -16;
          p.x = Math.random() * w;
        }

        const x = p.x + Math.sin(p.phase) * p.drift;
        // Fades in off the bottom edge and out again at the top, so nothing
        // is ever seen to appear or vanish.
        const edge = Math.min(1, Math.min(p.y, h - p.y) / 140);
        // A slow breath in brightness. Without it a mote reads as a dot on
        // the screen rather than light in the air.
        const breath = 0.72 + 0.28 * Math.sin(now / 1000 * p.twinkle + p.phase);
        const alpha = p.a * Math.max(0, edge) * breath;
        if (alpha <= 0.01) continue;

        const radius = p.r * 5;
        const g = ctx.createRadialGradient(x, p.y, 0, x, p.y, radius);
        g.addColorStop(0, `rgba(255, 232, 160, ${alpha})`);
        g.addColorStop(0.35, `rgba(255, 196, 56, ${alpha * 0.5})`);
        g.addColorStop(1, 'rgba(255, 184, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, p.y, radius, 0, Math.PI * 2);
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
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={ref} className="ny-dust" aria-hidden="true" />;
}

/**
 * Whether this visit should see the dressing.
 *
 * `enabled` is the real answer, decided on the server from the settings and
 * the end date. The query string is the way to look at the theme on the
 * live site before switching it on for everyone: ?newyear=preview turns it
 * on, ?newyear=off takes it away again, and the choice is remembered for
 * the rest of the tab so the rest of the site can be clicked through.
 */
const PREVIEW_KEY = 'ds:newyear-preview';

function useDressed(enabled: boolean) {
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    let chosen: boolean | null = null;
    try {
      const asked = new URLSearchParams(window.location.search).get('newyear');
      if (asked === 'preview') chosen = true;
      if (asked === 'off') chosen = false;
      if (chosen !== null) sessionStorage.setItem(PREVIEW_KEY, chosen ? '1' : '0');
      else chosen = sessionStorage.getItem(PREVIEW_KEY) === '1' ? true : null;
    } catch {
      // Private browsing can refuse sessionStorage; the query string alone
      // still works, so there is nothing to recover from here.
    }
    if (chosen !== null) setPreview(chosen);
  }, []);

  return enabled || preview;
}

export function NewYearTheme({
  enabled,
  target,
  message,
}: {
  enabled: boolean;
  target: string;
  message: string;
}) {
  const dressed = useDressed(enabled);
  if (!dressed) return null;

  return (
    <>
      <div className="ny-bar">
        <div className="ny-sheen" aria-hidden="true" />
        <div className="ny-bar-inner">
          <Countdown target={target} message={message} />
        </div>
      </div>
      <Dust />
    </>
  );
}
