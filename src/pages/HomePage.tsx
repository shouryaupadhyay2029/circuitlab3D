import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AbyssalInkCanvas,
  type AbyssalInkHandle,
  type HeroLayoutMetrics,
} from '../components/AbyssalInkCanvas';
import type { AppRoute } from '../components/SiteNavbar';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

/** Exact 66-shadow 3D extrusion stack from Section 5 (i = 1..22, 3 hard shadows each) */
function buildTitleExtrusionShadow(): string {
  const shadows: string[] = [];
  for (let i = 1; i <= 22; i++) {
    const x = -0.0028 * i;
    const y = 0.0088 * i;
    shadows.push(`${x.toFixed(4)}em ${y.toFixed(4)}em 0 var(--ink)`);
    shadows.push(`${(x - 0.03).toFixed(4)}em ${y.toFixed(4)}em 0 var(--ink)`);
    shadows.push(`${(x + 0.03).toFixed(4)}em ${(y + 0.01).toFixed(4)}em 0 var(--ink)`);
  }
  return shadows.join(', ');
}

function expoCurve(t: number, tau: number, D: number): number {
  return (1 - Math.exp(-t / tau)) / (1 - Math.exp(-D / tau));
}

function buildExpoKeyframes(
  startX: number,
  startY: number,
  startScale: number,
  tau: number,
  D: number,
): Keyframe[] {
  const frames: Keyframe[] = [];
  const steps = 48;
  for (let k = 0; k <= steps; k++) {
    const p = expoCurve((k / steps) * D, tau, D);
    const x = startX * (1 - p);
    const y = startY * (1 - p);
    const sc = startScale + (1 - startScale) * p;
    frames.push({
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${sc.toFixed(4)})`,
    });
  }
  return frames;
}

function buildJellyArcKeyframes(): Keyframe[] {
  const frames: Keyframe[] = [];
  const steps = 48;
  const D = 2.8;
  for (let k = 0; k <= steps; k++) {
    const t = (k / steps) * D;
    const jx = expoCurve(t, 0.38, D);
    const jy = expoCurve(t, 0.6, D);
    const x = -619 * (1 - jx);
    const y = 151 * (1 - jy);
    const sc = 0.5 + 0.5 * jy;
    frames.push({
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${sc.toFixed(4)})`,
    });
  }
  return frames;
}

const ART_SRCS = [
  '/art/probes.png',
  '/art/coil.png?v=2',
  '/art/breadpod.png?v=2',
  '/art/sensorbot.png?v=2',
  '/art/ledjelly.png',
  '/art/uno.png',
];

export function HomePage({ onNavigate }: HomePageProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const inkRef = useRef<AbyssalInkHandle | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const l1Ref = useRef<HTMLSpanElement | null>(null);
  const tagRef = useRef<HTMLParagraphElement | null>(null);
  const authorRef = useRef<HTMLParagraphElement | null>(null);

  const unoRef = useRef<HTMLDivElement | null>(null);
  const breadpodRef = useRef<HTMLDivElement | null>(null);
  const coilRef = useRef<HTMLDivElement | null>(null);
  const sensorbotRef = useRef<HTMLDivElement | null>(null);
  const ledjellyRef = useRef<HTMLDivElement | null>(null);

  const [introStarted, setIntroStarted] = useState(false);
  const [webglHidden, setWebglHidden] = useState(false);
  const pointerDownRef = useRef(false);

  const titleShadow = useMemo(() => buildTitleExtrusionShadow(), []);

  const computeLayout = useCallback(() => {
    const hero = heroRef.current;
    if (!hero) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isPortrait = vw < 820 || vh > vw * 1.05;

    hero.classList.toggle('portrait', isPortrait);

    let s = 1;
    let ox = 0;
    let oy = 0;
    let n = 1;
    let sT = 1;

    if (!isPortrait) {
      s = Math.max((vw / 1440) * 0.88, vh / 968);
      ox = (vw - 1440 * s) / 2;
      oy = Math.min(0, vh - 968 * s) * 0.3;
      n = s;
      sT = s;
    } else {
      n = Math.max(0.62, Math.min(1, vw / 760));
      sT = Math.min(0.68, (vw * 0.58) / 411);
      hero.style.setProperty('--n', String(n));
      hero.style.setProperty('--st', String(sT));

      // Measure flowing author bottom for portrait scene scaling matching reference phone layout
      const authorBottom = authorRef.current
        ? authorRef.current.getBoundingClientRect().bottom
        : vh * 0.44;
      const availH = Math.max(vh * 0.42, vh - authorBottom - 6);
      s = Math.min(availH / 905, (vw * 1.50) / 1440);
      oy = vh - 968 * s;
      // Horizontally centred on frame x = 888 so Breadboard peeks left, Probes anchor center,
      // Bulb floats mid-upper, Arduino Uno sits mid-right, and Sensor-Bot + Navy Blob fill bottom-right!
      const desiredOx = vw / 2 - 888 * s;
      ox = Math.min(0, Math.max(vw - 1440 * s, desiredOx));
    }

    const ring = Math.max(46, 70 * s);
    hero.style.setProperty('--s', String(s));
    hero.style.setProperty('--ox', `${ox}px`);
    hero.style.setProperty('--oy', `${oy}px`);
    hero.style.setProperty('--n', String(n));
    hero.style.setProperty('--st', String(sT));
    hero.style.setProperty('--ring', `${ring}px`);

    // Measure actual on-screen title & tagline boxes for pixel-exact hidden reveal layer!
    const tBox = titleRef.current?.getBoundingClientRect();
    const l1Box = l1Ref.current?.getBoundingClientRect();
    const tagBox = tagRef.current?.getBoundingClientRect();
    const tagFontSize = tagRef.current
      ? parseFloat(window.getComputedStyle(tagRef.current).fontSize) || 17.7 * s
      : 17.7 * s;

    const metrics: HeroLayoutMetrics = {
      vw,
      vh,
      dpr,
      s,
      ox,
      oy,
      n,
      isPortrait,
      sT,
      titleRect: {
        left: l1Box ? l1Box.left : ox + 71 * s,
        top: l1Box ? l1Box.top : oy + 208 * s,
        height: tBox && tBox.height > 10 ? tBox.height : 258 * s,
        l1Height: l1Box && l1Box.height > 10 ? l1Box.height : 118 * s,
      },
      tagRect: {
        left: tagBox ? tagBox.left : ox + 63 * s,
        top: tagBox ? tagBox.top : oy + 516 * s,
        width: tagBox ? tagBox.width : 540 * s,
        fontSize: tagFontSize,
      },
    };

    inkRef.current?.updateLayout(metrics);
  }, []);

  // Load fonts + 6 engraved PNGs, then run exact Web Animations exponential intro
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    inkRef.current?.setReducedMotion(reduced);

    computeLayout();
    window.addEventListener('resize', computeLayout);

    let cancelled = false;
    const failsafe = window.setTimeout(() => {
      if (!cancelled) setIntroStarted(true);
    }, 3000);

    const decodeImages = Promise.all(
      ART_SRCS.map(
        (src) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = src;
          }),
      ),
    );

    const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();

    Promise.all([fontsReady, decodeImages]).then(() => {
      if (cancelled) return;
      window.clearTimeout(failsafe);
      computeLayout();
      setIntroStarted(true);

      if (reduced) return;

      inkRef.current?.startIntro();

      const opts = (durationSec: number): KeyframeAnimationOptions => ({
        duration: durationSec * 1000,
        delay: 150,
        easing: 'linear',
        fill: 'backwards',
      });

      unoRef.current?.animate(buildExpoKeyframes(33, -173, 1.2, 1.27, 3.65), opts(3.65));
      breadpodRef.current?.animate(buildExpoKeyframes(29, -105, 1.1, 1.15, 3.3), opts(3.3));
      coilRef.current?.animate(buildExpoKeyframes(27, -86, 1.06, 1.3, 3.6), opts(3.6));
      sensorbotRef.current?.animate(buildExpoKeyframes(0, -19, 1.0, 0.4, 1.3), opts(1.3));
      ledjellyRef.current?.animate(buildJellyArcKeyframes(), opts(2.8));
    });

    return () => {
      cancelled = true;
      window.clearTimeout(failsafe);
      window.removeEventListener('resize', computeLayout);
    };
  }, [computeLayout]);

  // Pointer painting + difference-blend outline ring (native cursor stays visible!)
  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (ringRef.current) {
      ringRef.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      ringRef.current.classList.add('visible');
    }

    // Paint on every mouse/trackpad/stylus hover move; touch paints while finger is pressed
    if (e.pointerType !== 'touch' || pointerDownRef.current) {
      inkRef.current?.addPointerSample(e.clientX, e.clientY, false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    pointerDownRef.current = true;
    inkRef.current?.resetStroke();
    if (ringRef.current) {
      ringRef.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      ringRef.current.classList.add('visible');
    }
    inkRef.current?.addPointerSample(e.clientX, e.clientY, true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    pointerDownRef.current = false;
    if (e.pointerType !== 'mouse') {
      ringRef.current?.classList.remove('visible');
      inkRef.current?.setPointerActive(false);
      inkRef.current?.resetStroke();
    }
  };

  const handlePointerLeave = () => {
    pointerDownRef.current = false;
    ringRef.current?.classList.remove('visible');
    inkRef.current?.setPointerActive(false);
    inkRef.current?.resetStroke();
  };

  return (
    <main
      ref={heroRef}
      className="abyssal-hero paper-grain-bg"
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    >
      {/* LAYER 1: First-layer Copy (covered by WebGL2 navy ink, replaced by hidden reveal copy!) */}
      <div className="abyssal-frame-layer abyssal-copy">
        <h1
          ref={titleRef}
          className={`abyssal-title ${introStarted ? '' : 'pre'}`}
          aria-label="Wire the core"
        >
          <span ref={l1Ref} className="l1" style={{ textShadow: titleShadow }}>
            WIRE THE
          </span>
          <span className="l2" style={{ textShadow: titleShadow }}>
            CORE
          </span>
        </h1>

        <p ref={tagRef} className="abyssal-tag">
          Most circuits never leave flat 2D diagrams, <br />
          we bring real silicon to a live 3D bench.
        </p>

        <p ref={authorRef} className="abyssal-author">
          ATmega328P · 16 MHz · WebGL2
        </p>
      </div>

      {/* LAYER 2: Real WebGL2 Metaball Ink + Corner Blobs + Stars + Hidden Reveal Text */}
      {!webglHidden && (
        <AbyssalInkCanvas ref={inkRef} onWebGLUnavailable={() => setWebglHidden(true)} />
      )}

      {/* LAYER 3: 6 Vintage Engraved Hardware Cut-outs (always ABOVE ink so ink flows behind them!) */}
      <div className="abyssal-frame-layer abyssal-scene" aria-hidden="true">
        <div className="abyssal-obj o-probes">
          <img src="/art/probes.png" alt="" draggable={false} />
        </div>
        <div ref={coilRef} className="abyssal-obj o-coil">
          <img src="/art/coil.png?v=2" alt="" draggable={false} />
        </div>
        <div ref={breadpodRef} className="abyssal-obj o-breadpod">
          <img src="/art/breadpod.png?v=2" alt="" draggable={false} />
        </div>
        <div ref={sensorbotRef} className="abyssal-obj o-sensorbot">
          <img src="/art/sensorbot.png?v=2" alt="" draggable={false} />
        </div>
        <div ref={ledjellyRef} className="abyssal-obj o-ledjelly">
          <img src="/art/ledjelly.png" alt="" draggable={false} />
        </div>
        <div ref={unoRef} className="abyssal-obj o-uno">
          <img src="/art/uno.png" alt="" draggable={false} />
        </div>
      </div>

      {/* LAYER 4: Viewport-pinned Navigation (mix-blend-mode: difference) */}
      <nav className="abyssal-nav" aria-label="Primary Navigation">
        <button
          type="button"
          className="logo"
          onClick={() => onNavigate('home')}
          aria-label="CircuitLab 3D Home"
        >
          <svg viewBox="0 0 44 47" fill="none" aria-hidden="true">
            <path
              d="M23 25.5c-1.6 1.2-4.2.2-4.2-2.2 0-3.3 3.9-4.9 6.7-3.1 3.9 2.5 3.3 8.6-.6 10.8-5.2 3-11.6-.6-12.3-6.4-.9-7.1 5.4-12.6 12.4-12 8.6.7 13.5 9.6 11.1 17.6-2.9 9.6-14.6 13.5-23.2 8.7C4.5 34.6 1.6 25.1 5.6 16.9 9 9.8 16.4 5.4 24.2 5.2"
              stroke="currentColor"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </svg>
          <span>CIRCUITLAB</span>
        </button>

        <ul className="links">
          <li>
            <button type="button" onClick={() => onNavigate('perform')}>
              PERFORM
            </button>
          </li>
          <li>
            <button type="button" onClick={() => onNavigate('learn')}>
              LEARN
            </button>
          </li>
          <li className="hide-xs">
            <button type="button" onClick={() => onNavigate('components')}>
              COMPONENTS
            </button>
          </li>
          <li className="hide-xs">
            <button type="button" onClick={() => onNavigate('learn')}>
              LABS
            </button>
          </li>
          <li className="hide-xs">
            <button type="button" onClick={() => onNavigate('about')}>
              ABOUT
            </button>
          </li>
        </ul>
      </nav>

      {/* LAYER 5: Difference-Blend Cursor Outline Ring (native arrow remains visible) */}
      <div ref={ringRef} className="abyssal-ring" aria-hidden="true" />
    </main>
  );
}
