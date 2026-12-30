import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  isEsp32Board,
  isRaspberryPiBoard,
  isStm32Board,
  type ArduinoBoardType,
} from '../components-sdk/boards/arduinoFamily';
import type { CpuSnapshot } from '../components-sdk/types';
import type {
  ActuatorElectricalState,
  BreadboardPart,
  LedElectricalState,
  UniversalWire,
} from '../sim/circuitSolver';
import type { LabEnvironmentState } from '../sim/environment';
import { DEFAULT_LAB_ENVIRONMENT } from '../sim/environment';
import { ArduinoUno3D, type LiveLedsState } from './ArduinoUno3D';
import { Breadboard3D } from './Breadboard3D';
import { BreadboardParts3D } from './BreadboardParts3D';
import { JumperWires3D } from './JumperWires3D';
import { LabWorkbenchEnvironment } from './LabWorkbenchEnvironment';

// Lazy-load secondary 3D board families so you only download the board architecture you actually place!
const ArduinoVariant3D = lazy(() =>
  import('./ArduinoVariant3D').then((m) => ({ default: m.ArduinoVariant3D })),
);
const Esp32Board3D = lazy(() =>
  import('./Esp32Board3D').then((m) => ({ default: m.Esp32Board3D })),
);
const RaspberryPiBoard3D = lazy(() =>
  import('./RaspberryPiBoard3D').then((m) => ({ default: m.RaspberryPiBoard3D })),
);
const Stm32Board3D = lazy(() =>
  import('./Stm32Board3D').then((m) => ({ default: m.Stm32Board3D })),
);

export type CameraPresetKey = 'iso' | 'top' | 'side' | 'macro';
export type PlacePartMode =
  | 'none'
  | 'led'
  | 'resistor'
  | 'button'
  | 'potentiometer'
  | 'ldr'
  | 'pir'
  | 'ultrasonic'
  | 'dht22'
  | 'mq2'
  | 'mpu6050'
  | 'soil'
  | 'sound'
  | 'ir'
  | 'bmp280'
  | 'servo'
  | 'buzzer'
  | 'relay'
  | 'oled'
  | 'sevenseg'
  | 'neopixel';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  iso: { pos: [7.6, 10.8, 12.4], target: [-0.15, 0.25, 0.2] },
  top: { pos: [0, 16.4, 0.9], target: [-0.1, 0.2, 0.1] },
  side: { pos: [-9.8, 4.6, 8.2], target: [-0.2, 0.35, 0.2] },
  macro: { pos: [2.2, 4.0, 7.2], target: [0.3, 0.65, 3.0] },
};

function WireCursorTracker({
  active,
  cursorWorldRef,
}: {
  active: boolean;
  cursorWorldRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const { raycaster, pointer, camera } = useThree();
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.95), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    if (!active) return;
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.ray.intersectPlane(plane, hitPoint)) {
      hitPoint.x = THREE.MathUtils.clamp(hitPoint.x, -7.5, 7.5);
      hitPoint.z = THREE.MathUtils.clamp(hitPoint.z, -7.5, 7.5);
      cursorWorldRef.current.copy(hitPoint);
    }
  });

  return null;
}

function CameraRig({
  preset,
  presetTrigger,
}: {
  preset: CameraPresetKey;
  presetTrigger: number;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const animating = useRef(false);
  const targetPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.iso.pos));
  const targetLook = useRef(new THREE.Vector3(...CAMERA_PRESETS.iso.target));

  useEffect(() => {
    const cfg = CAMERA_PRESETS[preset];
    targetPos.current.set(...cfg.pos);
    targetLook.current.set(...cfg.target);
    animating.current = true;
  }, [preset, presetTrigger]);

  useFrame((_, delta) => {
    if (!animating.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.5);
    camera.position.lerp(targetPos.current, t);
    controlsRef.current.target.lerp(targetLook.current, t);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(targetPos.current) < 0.025 &&
      controlsRef.current.target.distanceTo(targetLook.current) < 0.025
    ) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={2.5}
      maxDistance={24}
      maxPolarAngle={Math.PI * 0.88}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
}

/** Zero-allocation, 60fps smooth studio room lighting responder (Ambient Light / Gas Haze / Humidity Mood) */
function DynamicStudioLighting({ env }: { env: LabEnvironmentState }) {
  const { scene } = useThree();
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const coolFillRef = useRef<THREE.DirectionalLight>(null);
  const warmRimRef = useRef<THREE.DirectionalLight>(null);

  const targetBg = useMemo(() => new THREE.Color('#13181E'), []);
  const darkColor = useMemo(() => new THREE.Color('#05080E'), []);
  const studioColor = useMemo(() => new THREE.Color('#13181E'), []);
  const brightColor = useMemo(() => new THREE.Color('#1E2835'), []);
  const gasTint = useMemo(() => new THREE.Color('#2A1510'), []);
  const humidTint = useMemo(() => new THREE.Color('#0E2229'), []);
  const targetKeyColor = useMemo(() => new THREE.Color('#FFFBF5'), []);
  const moonColor = useMemo(() => new THREE.Color('#9EC5E8'), []);
  const sunColor = useMemo(() => new THREE.Color('#FFFBF5'), []);
  const gasKeyTint = useMemo(() => new THREE.Color('#FFD2B3'), []);

  useFrame((_, delta) => {
    const lightNorm = Math.max(0, Math.min(1, env.lightPct / 100));
    const gasFactor = Math.max(0, Math.min(1, (env.gasPpm - 320) / 550));
    const humidFactor = Math.max(0, Math.min(1, (env.humidityPct - 72) / 23));

    const targetAmbient = 0.05 + lightNorm * 0.36;
    const targetHemi = 0.08 + lightNorm * 0.54;
    const targetKey = 0.24 + lightNorm * 2.32;
    const targetCool = 0.2 + lightNorm * 0.92;
    const targetWarm = 0.24 + lightNorm * 0.58 + gasFactor * 0.45;

    if (lightNorm < 0.78) {
      targetBg.copy(darkColor).lerp(studioColor, lightNorm / 0.78);
    } else {
      targetBg.copy(studioColor).lerp(brightColor, (lightNorm - 0.78) / 0.22);
    }
    if (gasFactor > 0.01) targetBg.lerp(gasTint, gasFactor * 0.55);
    if (humidFactor > 0.01) targetBg.lerp(humidTint, humidFactor * 0.35);

    targetKeyColor.copy(moonColor).lerp(sunColor, Math.min(1, lightNorm * 1.45));
    if (gasFactor > 0.01) targetKeyColor.lerp(gasKeyTint, gasFactor * 0.4);

    const k = Math.min(1, delta * 7.5);
    if (ambientRef.current) {
      ambientRef.current.intensity = THREE.MathUtils.lerp(ambientRef.current.intensity, targetAmbient, k);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(hemiRef.current.intensity, targetHemi, k);
    }
    if (keyRef.current) {
      keyRef.current.intensity = THREE.MathUtils.lerp(keyRef.current.intensity, targetKey, k);
      keyRef.current.color.lerp(targetKeyColor, k);
    }
    if (coolFillRef.current) {
      coolFillRef.current.intensity = THREE.MathUtils.lerp(coolFillRef.current.intensity, targetCool, k);
    }
    if (warmRimRef.current) {
      warmRimRef.current.intensity = THREE.MathUtils.lerp(warmRimRef.current.intensity, targetWarm, k);
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(targetBg, k);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerp(targetBg, k);
    }
  });

  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.32} />
      <hemisphereLight ref={hemiRef} args={['#F2F8FA', '#261E18', 0.5]} />
      <directionalLight
        ref={keyRef}
        position={[8, 14, 9]}
        intensity={2.15}
        color="#FFFBF5"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={34}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.0005}
      />
      <directionalLight ref={coolFillRef} position={[-9, 8, -7]} intensity={0.95} color="#CBEFF6" />
      <directionalLight ref={warmRimRef} position={[2, 5, -10]} intensity={0.72} color="#FFE7C7" />
    </>
  );
}

interface WorkbenchSceneProps {
  activeBoard: ArduinoBoardType | null;
  hasBreadboard: boolean;
  isDragOver: boolean;
  envState?: LabEnvironmentState;
  snapshot: CpuSnapshot;
  liveLedsRef: React.MutableRefObject<LiveLedsState>;
  liveExternalLedsRef: React.MutableRefObject<Record<string, LedElectricalState>>;
  liveActuatorsRef: React.MutableRefObject<Record<string, ActuatorElectricalState>>;
  usbConnected: boolean;
  wires: UniversalWire[];
  parts: BreadboardPart[];
  wireMode: boolean;
  placeMode: PlacePartMode;
  wireColor: string;
  pendingWireId: string | null;
  hoveredWireId: string | null;
  cameraPreset: CameraPresetKey;
  cameraTrigger: number;
  selectedPinId: string | null;
  selectedPartId: string | null;
  hoveredEndpointId: string | null;
  showPinProbes: boolean;
  onEndpointClick: (endpointId: string) => void;
  onBreadboardHoleClick: (holeId: string) => void;
  onClearSelection: () => void;
  onHoverEndpoint: (endpointId: string | null) => void;
  onHoverWire: (wire: UniversalWire | null) => void;
  onRemoveWire: (id: string) => void;
  onSelectPart: (part: BreadboardPart) => void;
  onButtonPressChange: (id: string, pressed: boolean) => void;
  onTogglePirMotion?: (id: string) => void;
  onToggleUltrasonicPing?: (id: string) => void;
  onToggleIrObstacle?: (id: string) => void;
  onTriggerBuzzerTest?: (id: string) => void;
  onToggleRelay?: (id: string) => void;
  onStepSevenSeg?: (id: string) => void;
  onHardwareReset: () => void;
  onToggleUsb: () => void;
  onStm32KeyChange?: (pressed: boolean) => void;
}

export const WorkbenchScene = memo(function WorkbenchScene({
  activeBoard,
  hasBreadboard,
  isDragOver,
  envState = DEFAULT_LAB_ENVIRONMENT,
  snapshot,
  liveLedsRef,
  liveExternalLedsRef,
  liveActuatorsRef,
  usbConnected,
  wires,
  parts,
  wireMode,
  placeMode,
  wireColor,
  pendingWireId,
  hoveredWireId,
  cameraPreset,
  cameraTrigger,
  selectedPinId,
  selectedPartId,
  hoveredEndpointId,
  showPinProbes,
  onEndpointClick,
  onBreadboardHoleClick,
  onClearSelection,
  onHoverEndpoint,
  onHoverWire,
  onRemoveWire,
  onSelectPart,
  onButtonPressChange,
  onTogglePirMotion,
  onToggleUltrasonicPing,
  onToggleIrObstacle,
  onTriggerBuzzerTest,
  onToggleRelay,
  onStepSevenSeg,
  onHardwareReset,
  onToggleUsb,
  onStm32KeyChange,
}: WorkbenchSceneProps) {
  const cursorWorldRef = useRef(new THREE.Vector3(0, 0.95, 0));
  // Adaptive pixel ratio: stays crisp at 1.5 on capable GPUs, smoothly steps to 1.0 if FPS dips!
  const [dpr, setDpr] = useState(1.5);

  return (
    <div className="relative h-full w-full bg-[#13181E]">
      <Canvas
        shadows
        dpr={dpr}
        camera={{ position: CAMERA_PRESETS.iso.pos, fov: 36, near: 0.1, far: 100 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.16,
        }}
        onPointerMissed={onClearSelection}
      >
        <PerformanceMonitor
          ms={350}
          iterations={6}
          onDecline={() => setDpr(1)}
          onIncline={() => setDpr(1.5)}
        />
        <color attach="background" args={['#13181E']} />
        <fog attach="fog" args={['#13181E', 24, 46]} />

        <DynamicStudioLighting env={envState} />

        {/* Studio Product Photography Light Tent — makes brushed aluminum, steel crystals, ENIG gold & clearcoat PCBs gleam! */}
        <Environment resolution={128} environmentIntensity={0.22 + (envState.lightPct / 100) * 0.92}>
          {/* Soft upper studio dome fill so high-metalness parts never reflect pitch black */}
          <Lightformer
            form="ring"
            intensity={1.5}
            position={[0, 12, 0]}
            scale={[24, 24, 1]}
            rotation={[Math.PI / 2, 0, 0]}
            color="#E8F1F5"
          />
          {/* Primary overhead crisp softbox strip */}
          <Lightformer
            form="rect"
            intensity={4.2}
            position={[2, 11, 4]}
            scale={[16, 7, 1]}
            rotation={[Math.PI / 2, 0, 0]}
            color="#FFFFFF"
          />
          {/* Left cool specular key panel (catches USB-B, crystal & aluminum cap edges) */}
          <Lightformer
            form="rect"
            intensity={3.0}
            position={[-10, 6, 4]}
            scale={[10, 7, 1]}
            rotation={[0, Math.PI / 2.4, 0]}
            color="#E4F7FA"
          />
          {/* Right warm-white studio bounce panel (brings out gold ICSP pins & gold mounting rings) */}
          <Lightformer
            form="rect"
            intensity={2.4}
            position={[10, 5, -3]}
            scale={[10, 7, 1]}
            rotation={[0, -Math.PI / 2.2, 0]}
            color="#FFF5E6"
          />
          {/* Rear crisp rim strip */}
          <Lightformer
            form="rect"
            intensity={2.2}
            position={[0, 6, -11]}
            scale={[18, 4, 1]}
            rotation={[0, 0, 0]}
            color="#DDF2F7"
          />
          {/* Subtle front fill strip for vertical sides of headers, caps & USB shells */}
          <Lightformer
            form="rect"
            intensity={1.4}
            position={[0, 3, 12]}
            scale={[16, 4, 1]}
            rotation={[0, Math.PI, 0]}
            color="#EEF4F8"
          />
        </Environment>

        <LabWorkbenchEnvironment />

        {/* Baked ONCE per board topology change for zero continuous GPU shadow-blur load! */}
        <ContactShadows
          key={`${activeBoard ?? 'none'}-${hasBreadboard}`}
          frames={1}
          resolution={512}
          position={[0, 0.002, 0.1]}
          opacity={0.56}
          scale={22}
          blur={1.8}
          far={4.0}
          color="#070A0D"
        />

        <WireCursorTracker active={Boolean(pendingWireId)} cursorWorldRef={cursorWorldRef} />

        {/* Active Microcontroller / SBC Board (5 Arduino + 5 ESP32 + 4 Raspberry Pi + 2 STM32 = 16 3D Boards!) */}
        {activeBoard === 'arduino-uno-r3' && (
          <ArduinoUno3D
            snapshot={snapshot}
            liveLedsRef={liveLedsRef}
            usbConnected={usbConnected}
            wireMode={wireMode}
            pendingWirePinId={pendingWireId}
            selectedPinId={selectedPinId}
            hoveredPinId={
              hoveredEndpointId && !hoveredEndpointId.startsWith('BB:') ? hoveredEndpointId : null
            }
            showPinProbes={showPinProbes}
            onPinClick={onEndpointClick}
            onHoverPin={onHoverEndpoint}
            onHardwareReset={onHardwareReset}
            onToggleUsb={onToggleUsb}
          />
        )}

        <Suspense fallback={null}>
          {activeBoard &&
            activeBoard !== 'arduino-uno-r3' &&
            !isEsp32Board(activeBoard) &&
            !isRaspberryPiBoard(activeBoard) &&
            !isStm32Board(activeBoard) && (
              <ArduinoVariant3D
                boardType={activeBoard}
                snapshot={snapshot}
                liveLedsRef={liveLedsRef}
                usbConnected={usbConnected}
                wireMode={wireMode}
                pendingWirePinId={pendingWireId}
                selectedPinId={selectedPinId}
                hoveredPinId={
                  hoveredEndpointId && !hoveredEndpointId.startsWith('BB:') ? hoveredEndpointId : null
                }
                showPinProbes={showPinProbes}
                onPinClick={onEndpointClick}
                onHoverPin={onHoverEndpoint}
                onHardwareReset={onHardwareReset}
                onToggleUsb={onToggleUsb}
              />
            )}

          {activeBoard && isEsp32Board(activeBoard) && (
            <Esp32Board3D
              boardType={activeBoard}
              snapshot={snapshot}
              liveLedsRef={liveLedsRef}
              usbConnected={usbConnected}
              wireMode={wireMode}
              pendingWirePinId={pendingWireId}
              selectedPinId={selectedPinId}
              hoveredPinId={
                hoveredEndpointId && !hoveredEndpointId.startsWith('BB:') ? hoveredEndpointId : null
              }
              showPinProbes={showPinProbes}
              onPinClick={onEndpointClick}
              onHoverPin={onHoverEndpoint}
              onHardwareReset={onHardwareReset}
              onToggleUsb={onToggleUsb}
            />
          )}

          {activeBoard && isRaspberryPiBoard(activeBoard) && (
            <RaspberryPiBoard3D
              boardType={activeBoard}
              snapshot={snapshot}
              liveLedsRef={liveLedsRef}
              usbConnected={usbConnected}
              wireMode={wireMode}
              pendingWirePinId={pendingWireId}
              selectedPinId={selectedPinId}
              hoveredPinId={
                hoveredEndpointId && !hoveredEndpointId.startsWith('BB:') ? hoveredEndpointId : null
              }
              showPinProbes={showPinProbes}
              onPinClick={onEndpointClick}
              onHoverPin={onHoverEndpoint}
              onHardwareReset={onHardwareReset}
              onToggleUsb={onToggleUsb}
            />
          )}

          {activeBoard && isStm32Board(activeBoard) && (
            <Stm32Board3D
              boardType={activeBoard}
              snapshot={snapshot}
              liveLedsRef={liveLedsRef}
              usbConnected={usbConnected}
              wireMode={wireMode}
              pendingWirePinId={pendingWireId}
              selectedPinId={selectedPinId}
              hoveredPinId={
                hoveredEndpointId && !hoveredEndpointId.startsWith('BB:') ? hoveredEndpointId : null
              }
              showPinProbes={showPinProbes}
              onPinClick={onEndpointClick}
              onHoverPin={onHoverEndpoint}
              onHardwareReset={onHardwareReset}
              onToggleUsb={onToggleUsb}
              onUserKeyChange={onStm32KeyChange}
            />
          )}
        </Suspense>

        {/* Half-Size 400-Tie-Point Breadboard */}
        {hasBreadboard && (
          <>
            <Breadboard3D
              wireMode={wireMode}
              placeMode={placeMode}
              hoveredEndpointId={hoveredEndpointId}
              pendingWireId={pendingWireId}
              onHoverHole={onHoverEndpoint}
              onClickHole={onBreadboardHoleClick}
            />

            {/* Breadboard Parts: 3D LEDs, Resistors, Pushbuttons, Sensors & Actuators */}
            <BreadboardParts3D
              parts={parts}
              benchPowered={!activeBoard || usbConnected}
              liveExternalLedsRef={liveExternalLedsRef}
              liveActuatorsRef={liveActuatorsRef}
              selectedPartId={selectedPartId}
              onSelectPart={onSelectPart}
              onButtonPressChange={onButtonPressChange}
              onTogglePirMotion={onTogglePirMotion}
              onToggleUltrasonicPing={onToggleUltrasonicPing}
              onToggleIrObstacle={onToggleIrObstacle}
              onTriggerBuzzerTest={onTriggerBuzzerTest}
              onToggleRelay={onToggleRelay}
              onStepSevenSeg={onStepSevenSeg}
            />
          </>
        )}

        {/* Electrically Live 3D Dupont Jumper Wires */}
        {(activeBoard || hasBreadboard) && (
          <JumperWires3D
            wires={wires}
            activeBoard={activeBoard ?? 'arduino-uno-r3'}
            snapshot={snapshot}
            pendingWireId={pendingWireId}
            hoveredEndpointId={hoveredEndpointId}
            wireColor={wireColor}
            hoveredWireId={hoveredWireId}
            cursorWorldRef={cursorWorldRef}
            onHoverWire={onHoverWire}
            onRemoveWire={onRemoveWire}
          />
        )}

        <CameraRig preset={cameraPreset} presetTrigger={cameraTrigger} />
      </Canvas>

      {/* Drag-Over Drop Zone Highlight */}
      {isDragOver && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-[#7CECF2] bg-[#007D84]/18 backdrop-blur-[1px]">
          <div className="rounded-lg border border-[#7CECF2]/60 bg-[#0B2238]/92 px-5 py-2.5 font-mono-tech text-[12px] font-bold uppercase tracking-[0.14em] text-[#B8E0EC] shadow-2xl">
            RELEASE TO DROP COMPONENT ONTO 3D ESD BENCH
          </div>
        </div>
      )}
    </div>
  );
});
