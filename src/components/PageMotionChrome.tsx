import { useEffect, useRef } from 'react';
import { motion, useInView } from 'motion/react';

export const ABYSSAL_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Lightweight difference-blend outline cursor ring for sub-pages (Learn, Components, About),
 * preserving the native arrow cursor and matching the Home hero's tactile ring.
 */
export function SubpageCursorRing() {
  const ringRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return;

    const onMove = (e: PointerEvent) => {
      const el = ringRef.current;
      if (!el) return;
      el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      el.classList.add('visible');
    };
    const onLeave = () => {
      ringRef.current?.classList.remove('visible');
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div
      ref={ringRef}
      className="abyssal-ring hidden md:block"
      style={{ ['--ring' as string]: '52px' }}
      aria-hidden="true"
    />
  );
}

/**
 * Masked headline line rise (Abyssal editorial motion, strictly GPU transform/opacity).
 * Observes the NON-translated outer clip container so IntersectionObserver never misses
 * an element shifted 105% below its own overflow-hidden mask.
 */
export function RevealLine({
  children,
  delay = 0,
  className = '',
  immediate = false,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  immediate?: boolean;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const inView = useInView(outerRef, { once: true, amount: 0.05 });
  const shouldShow = immediate || inView;

  return (
    <div ref={outerRef} className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: '100%', opacity: 0 }}
        animate={shouldShow ? { y: '0%', opacity: 1 } : { y: '100%', opacity: 0 }}
        transition={{ duration: 0.72, delay, ease: ABYSSAL_EASE }}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Animated structural hairline divider drawing cleanly left-to-right via scaleX
 */
export function DrawHairline({
  delay = 0.12,
  className = 'bg-[#0B2238]/20',
}: {
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.85, delay, ease: ABYSSAL_EASE }}
      style={{ transformOrigin: 'left center' }}
      className={`h-[1.5px] w-full ${className}`}
    />
  );
}

/**
 * Engraved hardware illustration drifting into place like the Home hero's exponential settle
 */
export function DriftEngraving({
  src,
  alt = '',
  className = '',
  fromX = 24,
  fromY = -48,
  fromScale = 1.08,
  delay = 0.18,
}: {
  src: string;
  alt?: string;
  className?: string;
  fromX?: number;
  fromY?: number;
  fromScale?: number;
  delay?: number;
}) {
  return (
    <motion.img
      src={src}
      alt={alt}
      draggable={false}
      initial={{ x: fromX, y: fromY, scale: fromScale, opacity: 0 }}
      whileInView={{ x: 0, y: 0, scale: 1, opacity: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 1.25, delay, ease: ABYSSAL_EASE }}
      className={`pointer-events-none select-none will-change-transform ${className}`}
    />
  );
}

/**
 * Reusable organic starry navy ink crest accent tying sub-pages back to the Home metaballs
 */
export function StarryInkCorner({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 260"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <path
        d="M420 0H120C140 82 214 128 292 146C358 161 384 218 420 256V0Z"
        fill="#0B2238"
      />
      <circle cx="348" cy="46" r="1.8" fill="#E8E5D9" opacity="0.85" />
      <circle cx="282" cy="34" r="1.2" fill="#E8E5D9" opacity="0.6" />
      <circle cx="212" cy="68" r="1.5" fill="#E8E5D9" opacity="0.75" />
      <circle cx="386" cy="112" r="2.1" fill="#E8E5D9" opacity="0.9" />
      <circle cx="316" cy="96" r="1.3" fill="#B8E0EC" opacity="0.8" />
      <circle cx="364" cy="176" r="1.4" fill="#E8E5D9" opacity="0.7" />
      <circle cx="252" cy="108" r="1.1" fill="#E8E5D9" opacity="0.55" />
    </svg>
  );
}

/**
 * Builds crisp 3D-extruded hard shadow matching the Home hero's Rubik 800 title style (tuned for sub-page H1s)
 */
export function buildSubpageExtrusionShadow(): string {
  const shadows: string[] = [];
  for (let i = 1; i <= 14; i++) {
    const x = -0.0026 * i;
    const y = 0.0082 * i;
    shadows.push(`${x.toFixed(4)}em ${y.toFixed(4)}em 0 var(--ink)`);
    shadows.push(`${(x - 0.022).toFixed(4)}em ${y.toFixed(4)}em 0 var(--ink)`);
    shadows.push(`${(x + 0.022).toFixed(4)}em ${(y + 0.008).toFixed(4)}em 0 var(--ink)`);
  }
  return shadows.join(', ');
}
