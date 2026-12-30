import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { ArrowUpRight, Move3d } from 'lucide-react';
import { ARDUINO_UNO_PINS } from '../components-sdk/boards/arduinoUno';
import { UNO_BOARD_POS } from '../components-sdk/breadboard';
import type { CpuSnapshot, LivePinState } from '../components-sdk/types';
import { ArduinoUno3D, type LiveLedsState } from '../scene/ArduinoUno3D';

function buildShowcaseSnapshot(): CpuSnapshot {
  const pins: Record<string, LivePinState> = {};
  for (const p of ARDUINO_UNO_PINS) {
    pins[p.id] = {
      id: p.id,
      mode: p.category === 'ground' ? 'GND' : p.category === 'power' ? 'POWER' : 'INPUT',
      digitalValue: p.id === 'D13' ? 1 : 0,
      level: p.id === 'D13' ? 1 : p.id === 'D9' ? 0.7 : 0,
      voltage: p.id === 'D13' ? 5 : p.id === 'D9' ? 3.5 : 0,
      isPwmActive: p.id === 'D9',
      pwmDuty: p.id === 'D9' ? 180 : 0,
      forcedInput: null,
    };
  }
  return {
    running: true,
    cycles: 0,
    pc: 0,
    sp: 0x08ff,
    sreg: 0,
    ddrb: 0x22,
    portb: 0x20,
    pinb: 0,
    ddrc: 0,
    portc: 0,
    pinc: 0,
    ddrd: 0,
    portd: 0,
    pind: 0,
    ledOn: true,
    ledL: 1,
    ledTx: 0,
    ledRx: 0,
    pins,
    analogInputs: [2.5, 0, 0, 0, 0, 0],
  };
}

function AmbientUnoTurntable({
  liveLedsRef,
}: {
  liveLedsRef: React.MutableRefObject<LiveLedsState>;
}) {
  const snap = useMemo(() => buildShowcaseSnapshot(), []);
  const groupRef = useRef<THREE.Group>(null);

  // Subtle living ambient heartbeat on L (D13) & TX LEDs — zero React re-renders!
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const beat = Math.sin(t * 3.5) > 0 ? 1 : 0;
    const txPulse = Math.max(0, Math.sin(t * 7.0) - 0.82) * 5.2;
    liveLedsRef.current.on = 1;
    liveLedsRef.current.l = beat;
    liveLedsRef.current.tx = Math.min(1, txPulse);
    liveLedsRef.current.rx = 0;

    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(t * 1.4) * 0.04;
    }
  });

  return (
    <group ref={groupRef} position={[-UNO_BOARD_POS[0], 0.1, -UNO_BOARD_POS[2]]}>
      <ArduinoUno3D
        snapshot={snap}
        liveLedsRef={liveLedsRef}
        usbConnected={true}
        wireMode={false}
        pendingWirePinId={null}
        selectedPinId={null}
        hoveredPinId={null}
        showPinProbes={false}
        onPinClick={() => {}}
        onHoverPin={() => {}}
        onHardwareReset={() => {}}
        onToggleUsb={() => {}}
      />
    </group>
  );
}

export function HeroUnoPreview({ onLaunchLab }: { onLaunchLab: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const liveLedsRef = useRef<LiveLedsState>({ on: 1, l: 1, tx: 0, rx: 0 });

  // Pause WebGL render loop automatically when hero scrolls offscreen (zero wasted GPU!)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      className="hw-well relative h-[410px] w-full overflow-hidden rounded-2xl sm:h-[480px] lg:h-[520px]"
    >
      {/* Top-Left Live WebGL Instrument Tag */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-2 rounded-md border border-white/12 bg-[#12161A]/85 px-2.5 py-1 font-mono-tech text-[10px] font-semibold tracking-wider text-[#DCE6EC] backdrop-blur-md">
        <span
          className="h-2 w-2 rounded-full bg-[#22E57A]"
          style={{ boxShadow: '0 0 8px #22E57A' }}
        />
        <span>LIVE 3D DIGITAL TWIN · UNO REV3</span>
      </div>

      {/* Top-Right Interactive Orbit Hint */}
      <div className="pointer-events-none absolute right-4 top-4 z-10 hidden items-center gap-1.5 rounded-md border border-white/10 bg-[#12161A]/75 px-2.5 py-1 font-mono-tech text-[10px] text-[#98A6B0] backdrop-blur-md sm:flex">
        <Move3d className="h-3.5 w-3.5 text-[#00B2BC]" />
        <span>DRAG TO INSPECT</span>
      </div>

      <Canvas
        shadows
        dpr={[1, 1.5]}
        frameloop={inView ? 'always' : 'demand'}
        camera={{ position: [5.4, 5.8, 6.8], fov: 35, near: 0.1, far: 60 }}
        gl={{
          antialias: true,
          powerPreference: 'default',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
      >
        <color attach="background" args={['#14191E']} />
        <ambientLight intensity={0.58} />
        <directionalLight position={[6, 10, 7]} intensity={1.7} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
        <directionalLight position={[-6, 5, -5]} intensity={0.7} color="#D8F3F7" />

        <Environment resolution={128}>
          <Lightformer form="rect" intensity={2.6} position={[0, 8, 2]} scale={[10, 6, 1]} rotation={[Math.PI / 2, 0, 0]} color="#FFFFFF" />
          <Lightformer form="rect" intensity={1.5} position={[-7, 4, 3]} scale={[5, 4, 1]} rotation={[0, Math.PI / 2.5, 0]} color="#D8F5F8" />
        </Environment>

        <ContactShadows frames={1} resolution={256} position={[0, 0, 0]} opacity={0.55} scale={13} blur={2} far={3} color="#050709" />

        <AmbientUnoTurntable liveLedsRef={liveLedsRef} />

        <OrbitControls
          enablePan={false}
          enableZoom={false}
          autoRotate
          autoRotateSpeed={0.9}
          enableDamping
          dampingFactor={0.07}
          minPolarAngle={0.35}
          maxPolarAngle={Math.PI * 0.48}
        />
      </Canvas>

      {/* Bottom Launch Bar inside Showcase Frame */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-10 flex items-center justify-between gap-2">
        <div className="rounded-md border border-white/10 bg-[#12161A]/85 px-3 py-1.5 font-mono-tech text-[10px] text-[#9EB0BC] backdrop-blur-md">
          ATMEGA328P-PU · 68.6 × 53.4 MM · 32 PINS
        </div>
        <button
          type="button"
          onClick={onLaunchLab}
          className="pointer-events-auto hw-key-teal flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-mono-tech text-[11px] font-bold uppercase tracking-wider"
        >
          <span>Enter Workbench</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
