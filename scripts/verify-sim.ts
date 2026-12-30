import { compileArduinoSketch } from '../src/sim/avrCompiler';
import { ArduinoUnoRunner } from '../src/sim/arduinoRunner';
import { createStarterCircuit, solveCircuit } from '../src/sim/circuitSolver';
import { SKETCH_PRESETS } from '../src/sim/presets';
import { ELECTRONICS_COMPONENTS } from '../src/data/components';
import { EXACT_PIN_ANCHORS } from '../src/components/InteractivePinoutBoard';
import { ESP32_BOARD_LIST } from '../src/components-sdk/boards/esp32Family';
import { Esp32Runner, compileEsp32Sketch } from '../src/sim/esp32Runner';
import { RASPBERRY_PI_BOARD_LIST } from '../src/components-sdk/boards/raspberryPiFamily';
import { PythonBoardRunner, compilePythonSketch } from '../src/sim/pythonRunner';
import { STM32_BOARD_LIST } from '../src/components-sdk/boards/stm32Family';
import { Stm32Runner, compileStm32Sketch } from '../src/sim/stm32Runner';
import {
  DEFAULT_LAB_ENVIRONMENT,
  evaluateDynamicEnvironment,
} from '../src/sim/environment';
import {
  ALL_BOARD_LIST,
  ARDUINO_BOARD_LIST,
  getBoardPins,
} from '../src/components-sdk/boards/arduinoFamily';

console.log('=== Full CircuitLab 3D Physics, Compiler & Encyclopedia Audit ===\n');

// 1. Direct electrical circuit solver physics check
const starter = createStarterCircuit();
const drivers = new Map<string, number>([
  ['5V', 5.0],
  ['GND_PWR1', 0.0],
  ['D13', 5.0],
  ['D9', 3.53], // ~70% PWM
]);
const resOpen = solveCircuit(drivers, starter.wires, starter.parts);
const led1 = resOpen.ledStates['led-d13'];
const led2 = resOpen.ledStates['led-d9'];
console.log(`[SOLVER] Red LED (5V + 220Ω): ${led1.currentMa}mA, brightness=${led1.brightness.toFixed(2)}, overcurrent=${led1.overcurrent}`);
console.log(`[SOLVER] Green LED (3.53V PWM + 220Ω): ${led2.currentMa}mA, brightness=${led2.brightness.toFixed(2)}`);
if (led1.currentMa < 10 || led1.currentMa > 18 || led1.overcurrent) {
  throw new Error(`Unexpected Red LED current: ${led1.currentMa}mA`);
}
if (led2.currentMa <= 2 || led2.currentMa >= led1.currentMa) {
  throw new Error(`Expected Green PWM LED dimmer than Red LED`);
}

// 2. Test Pushbutton press electrically driving Arduino D2 HIGH (with 10k pull-down when open)
const d2Open = resOpen.arduinoInputVoltages.get('D2') ?? -1;
const pressedParts = starter.parts.map((p) => (p.id === 'btn-d2' ? { ...p, pressed: true } : p));
const resClosed = solveCircuit(drivers, starter.wires, pressedParts);
const d2Closed = resClosed.arduinoInputVoltages.get('D2') ?? -1;
console.log(`[SOLVER] Pushbutton (10kΩ pull-down) -> Arduino D2: OPEN=${d2Open.toFixed(2)}V, PRESSED=${d2Closed.toFixed(2)}V`);
if (d2Open > 0.2 || d2Closed < 4.8) {
  throw new Error(`Pushbutton pull-down/press check failed: open=${d2Open}V closed=${d2Closed}V`);
}

// 3. Test Overcurrent detection when LED is connected WITHOUT a resistor!
const bareRes = solveCircuit(
  new Map([['5V', 5.0], ['GND_PWR1', 0.0]]),
  [
    { id: 'wa', fromId: '5V', toId: 'BB:a5', color: '#E85D2A' },
    { id: 'wb', fromId: 'GND_PWR1', toId: 'BB:a7', color: '#475569' },
  ],
  [{ id: 'led-bare', kind: 'led', color: 'red', anodeHoleId: 'BB:c5', cathodeHoleId: 'BB:c7' }],
);
console.log(`[SOLVER] Bare LED (no resistor): ${bareRes.ledStates['led-bare'].currentMa}mA, overcurrent=${bareRes.ledStates['led-bare'].overcurrent}`);
if (!bareRes.ledStates['led-bare'].overcurrent) {
  throw new Error('Expected overcurrent warning on bare LED without resistor!');
}

// 4. Test real ATmega328P INPUT_PULLUP (~35kΩ internal pull-up) + button to GND!
const pullUpSketch = `
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
}
void loop() {
  if (digitalRead(2) == LOW) {
    digitalWrite(13, HIGH);
  } else {
    digitalWrite(13, LOW);
  }
}
`;
const compPullUp = compileArduinoSketch(pullUpSketch);
if (!compPullUp.ok) throw new Error(compPullUp.error);
const runnerPullUp = new ArduinoUnoRunner(compPullUp.flash);
const pullUpWires = [
  { id: 'w1', fromId: 'D2', toId: 'BB:b22', color: '#38BDF8' },
  { id: 'w2', fromId: 'GND_PWR1', toId: 'BB:b24', color: '#475569' },
];
// Open button -> D2 must stay HIGH via internal 35kΩ pull-up, D13 must stay LOW
runnerPullUp.setCircuit(pullUpWires, [{ id: 'b1', kind: 'button', col: 22, pressed: false }]);
runnerPullUp.stepCycles(2_000_000);
const snapPUOpen = runnerPullUp.getSnapshot();
// Pressed button -> D2 pulled to GND (LOW), D13 turns HIGH
runnerPullUp.setCircuit(pullUpWires, [{ id: 'b1', kind: 'button', col: 22, pressed: true }]);
runnerPullUp.stepCycles(2_000_000);
const snapPUClosed = runnerPullUp.getSnapshot();
console.log(`[AVR8JS INPUT_PULLUP] OPEN: D2=${snapPUOpen.pins.D2.digitalValue}, D13=${snapPUOpen.pins.D13.digitalValue} | PRESSED: D2=${snapPUClosed.pins.D2.digitalValue}, D13=${snapPUClosed.pins.D13.digitalValue}`);
if (snapPUOpen.pins.D2.digitalValue !== 1 || snapPUOpen.pins.D13.digitalValue !== 0) {
  throw new Error('INPUT_PULLUP open state failed: D2 must read HIGH via internal pull-up!');
}
if (snapPUClosed.pins.D2.digitalValue !== 0 || snapPUClosed.pins.D13.digitalValue !== 1) {
  throw new Error('INPUT_PULLUP pressed state failed: button to GND must pull D2 LOW!');
}

// 5. Test digitalWrite() disabling hardware PWM (matching real Arduino wiring_digital.c)
const pwmOffSketch = `
void setup() {
  analogWrite(9, 180);
  digitalWrite(9, LOW);
}
void loop() {}
`;
const compPwmOff = compileArduinoSketch(pwmOffSketch);
if (!compPwmOff.ok) throw new Error(compPwmOff.error);
const runnerPwmOff = new ArduinoUnoRunner(compPwmOff.flash);
runnerPwmOff.stepCycles(500_000);
const snapPwmOff = runnerPwmOff.getSnapshot();
console.log(`[AVR8JS PWM-OFF] After analogWrite(9,180) + digitalWrite(9,LOW): isPwmActive=${snapPwmOff.pins.D9.isPwmActive}, level=${snapPwmOff.pins.D9.level}`);
if (snapPwmOff.pins.D9.isPwmActive || snapPwmOff.pins.D9.level !== 0) {
  throw new Error('digitalWrite(9, LOW) failed to disable hardware Timer1 PWM!');
}

// 6. Test Uno Rev3 PCB continuity (SDA <-> A4, SCL <-> A5) & Short-Circuit Detection (5V <-> GND)
const sdaRes = solveCircuit(
  new Map([['5V', 5.0], ['GND_PWR1', 0.0]]),
  [{ id: 'w-sda', fromId: '5V', toId: 'SDA', color: '#E85D2A' }],
  [],
);
const a4FromSda = sdaRes.arduinoInputVoltages.get('A4') ?? 0;
if (a4FromSda < 4.9) {
  throw new Error(`Expected Uno PCB tie SDA <-> A4 to read 5V, got ${a4FromSda}V`);
}
const shortRes = solveCircuit(
  new Map([['5V', 5.0], ['GND_PWR1', 0.0]]),
  [{ id: 'w-short', fromId: '5V', toId: 'GND_PWR1', color: '#EF4444' }],
  [],
);
console.log(`[SOLVER] SDA<->A4 tie=${a4FromSda.toFixed(1)}V | Short-circuit detector count=${shortRes.shortCircuits.length}`);
if (shortRes.shortCircuits.length === 0) {
  throw new Error('Expected 5V-to-GND short circuit to be detected!');
}

// 7. Compile ALL 5 built-in presets
for (const preset of SKETCH_PRESETS) {
  const c = compileArduinoSketch(preset.code);
  if (!c.ok) throw new Error(`Preset ${preset.id} failed to compile: ${c.error}`);
}
console.log(`[PRESETS] All ${SKETCH_PRESETS.length} presets compiled cleanly.`);

// 8. End-to-end avr8js test: Preset 05 reading the pressed 3D Breadboard Pushbutton on D2!
const p5 = SKETCH_PRESETS.find((p) => p.id === 'serial-interactive')!;
const comp = compileArduinoSketch(p5.code);
if (!comp.ok) throw new Error(comp.error);
const runner = new ArduinoUnoRunner(comp.flash);
runner.setCircuit(starter.wires, pressedParts);
runner.stepCycles(4_000_000);
const snap = runner.getSnapshot();
const liveRed = runner.liveExternalLeds['led-d13'];
console.log(`[E2E AVR8JS] Preset 05 + 3D Pushbutton PRESSED -> D2=${snap.pins.D2.level}, D13=${snap.pins.D13.level}, Red LED=${liveRed?.currentMa}mA`);
if (snap.pins.D2.level !== 1 || snap.pins.D13.level !== 1 || !liveRed || liveRed.currentMa < 10) {
  throw new Error('End-to-end Breadboard Pushbutton -> AVR8js -> External LED test failed!');
}

// 9. Programmatic Encyclopedia Integrity Audit (all 28 components + exact pin hotspot anchors!)
const seenIds = new Set<string>();
const seenCodes = new Set<string>();
let totalPins = 0;
for (const compItem of ELECTRONICS_COMPONENTS) {
  if (seenIds.has(compItem.id)) throw new Error(`Duplicate component id: ${compItem.id}`);
  if (seenCodes.has(compItem.code)) throw new Error(`Duplicate component code: ${compItem.code}`);
  seenIds.add(compItem.id);
  seenCodes.add(compItem.code);

  const anchorMap = EXACT_PIN_ANCHORS[compItem.id];
  if (!anchorMap) throw new Error(`Missing EXACT_PIN_ANCHORS entry for ${compItem.id}`);

  for (const pin of compItem.pins) {
    totalPins++;
    if (!anchorMap[pin.pin]) {
      throw new Error(`Missing physical pin anchor for ${compItem.id} -> "${pin.pin}"`);
    }
    if (!pin.meaning.trim() || !pin.use.trim()) {
      throw new Error(`Incomplete pin explanation for ${compItem.id} -> "${pin.pin}"`);
    }
  }
}
console.log(`[ENCYCLOPEDIA AUDIT] All ${ELECTRONICS_COMPONENTS.length} components & ${totalPins} pin groups have verified specs and exact physical PCB pin anchors!`);

// 10. ESP32 Family Genuine Hardware & 3.3V Logic Verification (All 5 ESP32 Boards!)
for (const espMeta of ESP32_BOARD_LIST) {
  const res = compileEsp32Sketch(espMeta.starterSketch, espMeta.id);
  if (!res.ok) {
    throw new Error(`ESP32 starter sketch failed for ${espMeta.id}: ${res.error}`);
  }
}

// 10a. ESP32-WROOM-32: 3.3V LED Physics + DAC + 12-bit ADC + Input-Only GPIO34 + Wi-Fi/ADC2 Conflict + 5V Over-Voltage Guard!
const espTestCode = `
void setup() {
  Serial.begin(115200);
  pinMode(16, OUTPUT);
  pinMode(4, INPUT_PULLDOWN);
  pinMode(34, OUTPUT);       // Illegal on real ESP32 (GPIO34 is INPUT-ONLY!)
  digitalWrite(16, HIGH);    // Drives 3.3V
  dacWrite(25, 128);         // Drives ~1.66V true analog DAC1
  WiFi.begin("TestNet", "pw");
  int badAdc2 = analogRead(13); // ADC2 conflict with active Wi-Fi!
  int goodAdc1 = analogRead(34);
  Serial.println(goodAdc1);
}
void loop() { delay(100); }
`;
const espComp = compileEsp32Sketch(espTestCode, 'esp32-devkit-v1');
if (!espComp.ok) throw new Error(espComp.error);
const espRunner = new Esp32Runner('esp32-devkit-v1', espComp.program);
espRunner.setAnalogInputVoltage(2, 1.65); // GPIO34 = adcChannel 2 -> 1.65V -> ~2048 (12-bit!)
const espWires: UniversalWire[] = [
  { id: 'ew-gnd', fromId: 'GND1', toId: 'BB:bot-:1', color: '#475569' },
  { id: 'ew-16', fromId: 'GPIO16', toId: 'BB:e7', color: '#38BDF8' },
  { id: 'ew-led-gnd', fromId: 'BB:h9', toId: 'BB:bot-:7', color: '#475569' },
  // Wire 5V VIN directly into GPIO17 to verify 3.3V over-voltage guard!
  { id: 'ew-ov', fromId: 'VIN', toId: 'GPIO17', color: '#E85D2A' },
];
const espParts: BreadboardPart[] = [
  { id: 'eres', kind: 'resistor', ohms: 220, holeAId: 'BB:e7', holeBId: 'BB:f7' },
  { id: 'eled', kind: 'led', color: 'red', anodeHoleId: 'BB:h7', cathodeHoleId: 'BB:h9' },
];
let espSerial = '';
espRunner.onSerialOutput = (t) => { espSerial += t; };
espRunner.setCircuit(espWires, espParts);
espRunner.advanceMs(50);
const espSnap = espRunner.getSnapshot();
const espLed = espRunner.liveExternalLeds['eled'];
const hasInputOnlyWarn = espSnap.hardwareWarnings?.some((w) => w.includes('INPUT-ONLY'));
const hasAdc2Warn = espSnap.hardwareWarnings?.some((w) => w.includes('ADC2'));
const hasOverVoltageWarn = espSnap.hardwareWarnings?.some((w) => w.includes('OVER-VOLTAGE'));
console.log(
  `[ESP32 PHYSICS] 3.3V Red LED=${espLed?.currentMa}mA, DAC25=${espSnap.pins.GPIO25.voltage}V (${espSnap.pins.GPIO25.mode}), WiFi=${espSnap.wifiConnected}, Warnings=${espSnap.hardwareWarnings?.length}`,
);
if (!espLed || espLed.currentMa < 4.5 || espLed.currentMa > 7.5) {
  throw new Error(`Expected realistic 3.3V Red LED current (~5.7mA), got ${espLed?.currentMa}mA`);
}
if (espSnap.pins.GPIO25.mode !== 'DAC' || Math.abs(espSnap.pins.GPIO25.voltage - 1.66) > 0.1) {
  throw new Error(`Expected DAC1 ~1.66V on GPIO25, got ${espSnap.pins.GPIO25.voltage}V`);
}
if (espSnap.pins.GPIO34.mode === 'OUTPUT' || !hasInputOnlyWarn) {
  throw new Error('ESP32 Input-Only GPIO34 protection failed!');
}
if (!hasAdc2Warn || !hasOverVoltageWarn || !espSnap.wifiConnected) {
  throw new Error('ESP32 Wi-Fi / ADC2 conflict / 3.3V Over-Voltage guard failed!');
}
if (!espSerial.includes('2048')) {
  throw new Error(`Expected 12-bit ADC1 reading 2048 for 1.65V in serial output, got: ${espSerial}`);
}

// 10b. ESP32-S3 RGB NeoPixel + ESP32-C3 Active-LOW LED check
const s3Comp = compileEsp32Sketch(ESP32_BOARD_LIST[1].starterSketch, 'esp32-s3-devkitc');
if (!s3Comp.ok) throw new Error(s3Comp.error);
const s3Runner = new Esp32Runner('esp32-s3-devkitc', s3Comp.program);
s3Runner.advanceMs(50);
if (s3Runner.liveLeds.rgb[1] !== 210 || s3Runner.liveLeds.rgb[2] !== 240) {
  throw new Error(`ESP32-S3 RGB NeoPixel failed: ${JSON.stringify(s3Runner.liveLeds.rgb)}`);
}

const c3Comp = compileEsp32Sketch(ESP32_BOARD_LIST[2].starterSketch, 'esp32-c3-supermini');
if (!c3Comp.ok) throw new Error(c3Comp.error);
const c3Runner = new Esp32Runner('esp32-c3-supermini', c3Comp.program);
c3Runner.advanceMs(50); // digitalWrite(8, LOW) turns Active-LOW LED ON!
if (c3Runner.liveLeds.l !== 1) {
  throw new Error(`ESP32-C3 Active-LOW LED (GPIO8=LOW) should light liveLeds.l=1, got ${c3Runner.liveLeds.l}`);
}
console.log('[ESP32 FAMILY] All 5 ESP32 boards, 3.3V physics, 12-bit ADC, DAC, RGB NeoPixel & Active-LOW LED verified!');

// 11. Raspberry Pi Family (MicroPython + Linux gpiozero) Full Hardware & Physics Verification
for (const piBoard of RASPBERRY_PI_BOARD_LIST) {
  const c = compilePythonSketch(piBoard.starterSketch, piBoard.id);
  if (!c.ok) {
    throw new Error(`Raspberry Pi starter sketch failed to parse for ${piBoard.id}: ${c.error}`);
  }
  console.log(`[PI PARSE] ${piBoard.shortName} -> ${c.byteCount} B (${piBoard.runtimeKind})`);
}

// 11a. Pico MicroPython: Pin("LED"), Pin(15, OUT) 3.3V LED physics, PWM(14).duty_u16(32768), ADC(26).read_u16(), 5V over-voltage guard
const picoTestCode = `
from machine import Pin, PWM, ADC
import time

led = Pin("LED", Pin.OUT)
led.on()
out15 = Pin(15, Pin.OUT)
out15.on()
pwm14 = PWM(Pin(14))
pwm14.freq(1000)
pwm14.duty_u16(32768)
adc0 = ADC(26)
raw = adc0.read_u16()
print("PICO_ADC0=", raw)
while True:
    time.sleep(0.5)
`;
const picoComp = compilePythonSketch(picoTestCode, 'raspberry-pi-pico');
if (!picoComp.ok) throw new Error(picoComp.error);
const picoRunner = new PythonBoardRunner('raspberry-pi-pico', picoComp.program);
picoRunner.setAnalogInputVoltage(0, 1.65); // 50% of 3.3V -> ~32768
const picoWires = [
  { id: 'pw1', fromId: 'GP15', toId: 'BB:a7', color: '#E85D2A' },
  { id: 'pw2', fromId: 'BB:j9', toId: 'BB:bot-:3', color: '#333' },
  { id: 'pw3', fromId: 'GND1', toId: 'BB:bot-:1', color: '#333' },
  // Deliberate 5V VBUS -> 3.3V GP16 wire to test over-voltage guard!
  { id: 'pw4', fromId: 'VBUS', toId: 'GP16', color: '#F05A4F' },
];
const picoParts: import('../src/sim/circuitSolver').BreadboardPart[] = [
  { id: 'pres', kind: 'resistor', ohms: 220, holeAId: 'BB:e7', holeBId: 'BB:f7' },
  { id: 'pled', kind: 'led', color: 'red', anodeHoleId: 'BB:h7', cathodeHoleId: 'BB:h9' },
];
let picoSerial = '';
picoRunner.onSerialOutput = (t) => { picoSerial += t; };
picoRunner.setCircuit(picoWires, picoParts);
picoRunner.advanceMs(50);
const picoSnap = picoRunner.getSnapshot();
const picoLed = picoRunner.liveExternalLeds['pled'];
const picoOverV = picoSnap.hardwareWarnings?.some((w) => w.includes('OVER-VOLTAGE'));
console.log(
  `[PI PICO] 3.3V Red LED=${picoLed?.currentMa}mA, PWM14=${picoSnap.pins.GP14.voltage}V, OnboardLED=${picoRunner.liveLeds.l}, OverV=${Boolean(picoOverV)}`,
);
if (!picoLed || picoLed.currentMa < 4.5 || picoLed.currentMa > 7.5) {
  throw new Error(`Expected realistic 3.3V Red LED current on Pico (~5.7mA), got ${picoLed?.currentMa}mA`);
}
if (Math.abs(picoSnap.pins.GP14.voltage - 1.65) > 0.1 || !picoSnap.pins.GP14.isPwmActive) {
  throw new Error(`Expected ~1.65V PWM on GP14, got ${picoSnap.pins.GP14.voltage}V`);
}
if (picoRunner.liveLeds.l !== 1) {
  throw new Error(`Expected Pico Pin("LED").on() to light liveLeds.l=1, got ${picoRunner.liveLeds.l}`);
}
if (!picoSerial.includes('32768') && !picoSerial.includes('32767')) {
  throw new Error(`Expected 16-bit read_u16() ~32768 for 1.65V on GP26, got: ${picoSerial}`);
}
if (!picoOverV) {
  throw new Error('Pico 5V VBUS -> 3.3V GP16 over-voltage guard failed!');
}

// 11b. Raspberry Pi 5 Linux Python gpiozero: LED(17), PWMLED(18), Button(27, pull_up=True) + NO-ADC rejection!
const pi5TestCode = `
from gpiozero import LED, PWMLED, Button
from machine import ADC
from time import sleep

led = LED(17)
pwm = PWMLED(18)
btn = Button(27, pull_up=True)
bad_adc = ADC(0)

led.on()
pwm.value = 0.5
while True:
    print("PI5_BTN=", btn.is_pressed)
    sleep(0.1)
`;
const pi5Comp = compilePythonSketch(pi5TestCode, 'raspberry-pi-5');
if (!pi5Comp.ok) throw new Error(pi5Comp.error);
const pi5Runner = new PythonBoardRunner('raspberry-pi-5', pi5Comp.program);
const pi5Wires = [
  { id: 'wbtn1', fromId: 'GPIO27', toId: 'BB:a18', color: '#38BDF8' },
  { id: 'wbtn2', fromId: 'BB:j20', toId: 'BB:bot-:5', color: '#333' },
  { id: 'wbtn3', fromId: 'GND1', toId: 'BB:bot-:1', color: '#333' },
];
const pi5PartsReleased: import('../src/sim/circuitSolver').BreadboardPart[] = [
  { id: 'pbtn', kind: 'button', col: 18, pressed: false },
];
const pi5PartsPressed: import('../src/sim/circuitSolver').BreadboardPart[] = [
  { id: 'pbtn', kind: 'button', col: 18, pressed: true },
];
let pi5Serial = '';
pi5Runner.onSerialOutput = (t) => { pi5Serial += t; };
pi5Runner.setCircuit(pi5Wires, pi5PartsReleased);
pi5Runner.advanceMs(50);
const pi5Snap1 = pi5Runner.getSnapshot();
const hasNoAdcWarn = pi5Snap1.hardwareWarnings?.some((w) => w.includes('NO built-in ADC'));
if (pi5Snap1.pins.GPIO17.voltage < 3.2 || Math.abs(pi5Snap1.pins.GPIO18.voltage - 1.65) > 0.1) {
  throw new Error(
    `Pi 5 gpiozero output mismatch: GPIO17=${pi5Snap1.pins.GPIO17.voltage}V, GPIO18=${pi5Snap1.pins.GPIO18.voltage}V`,
  );
}
if (!hasNoAdcWarn) {
  throw new Error('Pi 5 NO-ADC hardware enforcement failed!');
}
if (!pi5Serial.includes('PI5_BTN= False')) {
  throw new Error(`Expected released Button(27) to print False, got: ${pi5Serial}`);
}
pi5Serial = '';
pi5Runner.setCircuit(pi5Wires, pi5PartsPressed);
pi5Runner.advanceMs(120);
if (!pi5Serial.includes('PI5_BTN= True')) {
  throw new Error(`Expected pressed Button(27) to print True, got: ${pi5Serial}`);
}
console.log('[RASPBERRY PI FAMILY] All 4 Raspberry Pi boards, MicroPython, Linux gpiozero, 3.3V physics & NO-ADC guard verified!');

// 12. STM32 Family (Blue Pill & Black Pill) — Selective 5V-FT vs 3.3V-Only, Active-LOW PC13, 3mA Limit, HAL & KEY(PA0)
for (const stmBoard of STM32_BOARD_LIST) {
  const c = compileStm32Sketch(stmBoard.starterSketch, stmBoard.id);
  if (!c.ok) {
    throw new Error(`STM32 starter sketch failed for ${stmBoard.id}: ${c.error}`);
  }
  console.log(`[STM32 COMPILE] ${stmBoard.shortName} -> ${c.byteCount} B (${stmBoard.clockLabel})`);
}

// 12a. Blue Pill: HAL_GPIO_WritePin(GPIOC, GPIO_PIN_13, GPIO_PIN_RESET) -> Active-LOW LED ON,
//      5V -> PB12 (5V-FT SAFE!), 5V -> PA1 (3.3V-ONLY OVER-VOLTAGE!), PC13 -> 220Ω LED (>3mA LIMIT!), PA0 12-bit ADC!
const stmTestCode = `
void setup() {
  Serial.begin(115200);
  pinMode(PC13, OUTPUT);
  pinMode(PA8, OUTPUT);
  HAL_GPIO_WritePin(GPIOC, GPIO_PIN_13, GPIO_PIN_RESET); // Active-LOW ON
  analogWrite(PA8, 128);
  int raw = analogRead(PA0);
  Serial.print("STM_ADC0=");
  Serial.println(raw);
}
void loop() { HAL_Delay(200); }
`;
const stmComp = compileStm32Sketch(stmTestCode, 'stm32-blue-pill');
if (!stmComp.ok) throw new Error(stmComp.error);
const stmRunner = new Stm32Runner('stm32-blue-pill', stmComp.program);
stmRunner.setAnalogInputVoltage(0, 1.65); // 1.65V -> ~2048
const stmWires = [
  // Selective FT test: 5V wired to PB12 (5V-FT -> MUST BE SAFE!) AND 5V wired to PA1 (3.3V-ONLY -> MUST WARN!)
  { id: 'sw-ft', fromId: '5V', toId: 'PB12', color: '#E85D2A' },
  { id: 'sw-ov', fromId: '5V', toId: 'PA1', color: '#F05A4F' },
  // Wire external Red LED (220Ω) driven from PC13 (sinking from 3.3V rail) -> ~5.7mA > 3mA PC13 limit!
  { id: 'sw-3v3', fromId: '3V3', toId: 'BB:a7', color: '#E85D2A' },
  { id: 'sw-pc13', fromId: 'BB:j9', toId: 'PC13', color: '#22E57A' },
];
const stmParts: import('../src/sim/circuitSolver').BreadboardPart[] = [
  { id: 'sres', kind: 'resistor', ohms: 220, holeAId: 'BB:e7', holeBId: 'BB:f7' },
  { id: 'sled', kind: 'led', color: 'red', anodeHoleId: 'BB:h7', cathodeHoleId: 'BB:h9' },
];
let stmSerial = '';
stmRunner.onSerialOutput = (t) => { stmSerial += t; };
stmRunner.setCircuit(stmWires, stmParts);
stmRunner.advanceMs(50);
const stmSnap = stmRunner.getSnapshot();
const warnPa1 = stmSnap.hardwareWarnings?.some((w) => w.includes('OVER-VOLTAGE on PA1'));
const falseWarnPb12 = stmSnap.hardwareWarnings?.some((w) => w.includes('OVER-VOLTAGE on PB12'));
const warnPc13Limit = stmSnap.hardwareWarnings?.some((w) => w.includes('PC13 3 mA LIMIT'));
console.log(
  `[STM32 BLUE PILL] PC13_LED=${stmRunner.liveLeds.l}, PA8_PWM=${stmSnap.pins.PA8.voltage}V, PA1_OverV=${Boolean(warnPa1)}, PB12_FT_Safe=${!falseWarnPb12}, PC13_3mA_Warn=${Boolean(warnPc13Limit)}`,
);
if (stmRunner.liveLeds.l !== 1) {
  throw new Error(`Expected Active-LOW PC13=LOW to light liveLeds.l=1, got ${stmRunner.liveLeds.l}`);
}
if (!warnPa1 || falseWarnPb12) {
  throw new Error(`STM32 selective 5V-FT check failed: warnPa1=${warnPa1}, falseWarnPb12=${falseWarnPb12}`);
}
if (!warnPc13Limit) {
  throw new Error('STM32 PC13 3 mA backup-domain current limit warning failed!');
}
if (!stmSerial.includes('STM_ADC0=2048')) {
  throw new Error(`Expected 12-bit STM32 ADC reading 2048 on PA0, got: ${stmSerial}`);
}

// 12b. Black Pill clickable onboard KEY(PA0) button test
const bpComp = compileStm32Sketch(STM32_BOARD_LIST[1].starterSketch, 'stm32-black-pill');
if (!bpComp.ok) throw new Error(bpComp.error);
const bpRunner = new Stm32Runner('stm32-black-pill', bpComp.program);
let bpSerial = '';
bpRunner.onSerialOutput = (t) => { bpSerial += t; };
bpRunner.advanceMs(50);
if (!bpSerial.includes('KEY(PA0)=OPEN')) {
  throw new Error(`Expected Black Pill KEY(PA0)=OPEN initially, got: ${bpSerial}`);
}
bpSerial = '';
bpRunner.setUserKeyPressed(true);
bpRunner.advanceMs(420);
if (!bpSerial.includes('KEY(PA0)=PRESSED')) {
  throw new Error(`Expected Black Pill KEY(PA0)=PRESSED when held, got: ${bpSerial}`);
}
console.log('[STM32 FAMILY] Blue Pill & Black Pill (72/100 MHz, PA/PB/PC, HAL, 5V-FT, Active-LOW PC13 3mA & KEY PA0) verified!');

// 13. Full 16-Board Structural & Board-Specific Hardware Integrity Audit
if (ALL_BOARD_LIST.length !== 16) {
  throw new Error(`Expected 16 total boards in ALL_BOARD_LIST, got ${ALL_BOARD_LIST.length}`);
}
for (const board of ALL_BOARD_LIST) {
  const pinIds = board.pins.map((p) => p.id);
  const uniqueIds = new Set(pinIds);
  if (uniqueIds.size !== pinIds.length) {
    throw new Error(`Duplicate pin IDs detected on board ${board.id}!`);
  }
  if (pinIds.length < 16) {
    throw new Error(`Too few pins on board ${board.id}: ${pinIds.length}`);
  }
}

// 13a. All 5 Arduino starter sketches compile cleanly + board-specific logic checks
for (const ard of ARDUINO_BOARD_LIST) {
  const c = compileArduinoSketch(ard.starterSketch);
  if (!c.ok) {
    throw new Error(`Arduino starter sketch failed for ${ard.id}: ${c.error}`);
  }
}

// 13b. Arduino Nano: 8 analog channels (A0..A7) + A6/A7 are ANALOG (NOT POWER!)
const nanoRunner = new ArduinoUnoRunner(compileArduinoSketch(ARDUINO_BOARD_LIST[1].starterSketch).ok ? (compileArduinoSketch(ARDUINO_BOARD_LIST[1].starterSketch) as { ok: true; flash: Uint16Array }).flash : new Uint16Array(16384));
nanoRunner.setBoardType('arduino-nano');
const nanoSnap = nanoRunner.getSnapshot();
if (nanoSnap.analogInputs.length !== 8 || nanoSnap.pins.A6.mode !== 'ANALOG' || nanoSnap.pins.A7.mode !== 'ANALOG') {
  throw new Error(`Arduino Nano A6/A7 analog logic failed: count=${nanoSnap.analogInputs.length}, A6=${nanoSnap.pins.A6.mode}, A7=${nanoSnap.pins.A7.mode}`);
}

// 13c. Arduino Leonardo I2C tie: SDA <-> D2 (NOT A4!), Mega 2560 I2C tie: SDA <-> D20 (NOT A4!) + Mega extended pins NOT POWER
const leoPins = getBoardPins('arduino-leonardo');
const leoSolved = solveCircuit(
  new Map([['D2', 5.0]]),
  [],
  [],
  new Set(),
  leoPins,
  { logicVoltage: 5.0, hasUnoI2cTie: false, i2cTiePair: ['SDA', 'D2', 'SCL', 'D3'] },
);
if (leoSolved.arduinoInputVoltages.get('SDA') !== 5.0 || leoSolved.arduinoInputVoltages.get('A4') === 5.0) {
  throw new Error('Arduino Leonardo I2C tie failed (SDA must tie to D2, NOT A4!)');
}
const megaRunner = new ArduinoUnoRunner(new Uint16Array(16384));
megaRunner.setBoardType('arduino-mega-2560');
const megaSnap = megaRunner.getSnapshot();
if (megaSnap.pins.D22.mode !== 'INPUT' || megaSnap.pins.A8.mode !== 'ANALOG') {
  throw new Error(`Arduino Mega extended pin modes failed: D22=${megaSnap.pins.D22.mode}, A8=${megaSnap.pins.A8.mode}`);
}

// 13d. Arduino Uno R4 WiFi strict RA4M1 8 mA/pin current limit!
const r4Runner = new ArduinoUnoRunner((compileArduinoSketch(ARDUINO_BOARD_LIST[4].starterSketch) as { ok: true; flash: Uint16Array }).flash);
r4Runner.setBoardType('arduino-uno-r4-wifi');
r4Runner.setCircuit(
  [
    { id: 'r4w1', fromId: 'D13', toId: 'BB:a7', color: '#E85D2A' },
    { id: 'r4w2', fromId: 'BB:j9', toId: 'BB:bot-:3', color: '#333' },
    { id: 'r4w3', fromId: 'GND_PWR1', toId: 'BB:bot-:1', color: '#333' },
  ],
  [
    { id: 'r4r', kind: 'resistor', ohms: 220, holeAId: 'BB:e7', holeBId: 'BB:f7' },
    { id: 'r4l', kind: 'led', color: 'red', anodeHoleId: 'BB:h7', cathodeHoleId: 'BB:h9' },
  ],
);
r4Runner.stepCycles(1_200_000); // Finish Serial.println in setup() and enter loop() with D13=HIGH
const r4Snap = r4Runner.getSnapshot();
if (!r4Snap.hardwareWarnings?.some((w) => w.includes('RA4M1 8 mA LIMIT'))) {
  throw new Error(`Arduino Uno R4 WiFi 8 mA/pin limit check failed! Warnings=${JSON.stringify(r4Snap.hardwareWarnings)}`);
}
// Now swap to 470Ω resistor -> ~6.2 mA (< 8 mA max) -> warning MUST clear!
r4Runner.setCircuit(
  [
    { id: 'r4w1', fromId: 'D13', toId: 'BB:a7', color: '#E85D2A' },
    { id: 'r4w2', fromId: 'BB:j9', toId: 'BB:bot-:3', color: '#333' },
    { id: 'r4w3', fromId: 'GND_PWR1', toId: 'BB:bot-:1', color: '#333' },
  ],
  [
    { id: 'r4r', kind: 'resistor', ohms: 470, holeAId: 'BB:e7', holeBId: 'BB:f7' },
    { id: 'r4l', kind: 'led', color: 'red', anodeHoleId: 'BB:h7', cathodeHoleId: 'BB:h9' },
  ],
);
if (r4Runner.getSnapshot().hardwareWarnings?.some((w) => w.includes('RA4M1 8 mA LIMIT'))) {
  throw new Error('Uno R4 WiFi 470Ω resistor (~6.2 mA) should stay safely under 8 mA!');
}

// 13e. ESP32-C3 (5 ADC1 channels) & ESP32-CAM (0 ADC1 channels) + Linux Pi GPIO2/GPIO3 physical 1.8kΩ I2C pull-ups!
const c3Snap = c3Runner.getSnapshot();
if (c3Snap.analogInputs.length !== 5) {
  throw new Error(`ESP32-C3 should have 5 ADC1 channels (GPIO0..4), got ${c3Snap.analogInputs.length}`);
}
const camComp = compileEsp32Sketch(ESP32_BOARD_LIST[4].starterSketch, 'esp32-cam');
if (!camComp.ok) throw new Error(camComp.error);
const camRunner = new Esp32Runner('esp32-cam', camComp.program);
if (camRunner.getSnapshot().analogInputs.length !== 0) {
  throw new Error(`ESP32-CAM has no Wi-Fi-safe ADC1 channels, got ${camRunner.getSnapshot().analogInputs.length}`);
}
if (pi5Snap1.pins.GPIO2.voltage < 3.2 || pi5Snap1.pins.GPIO3.voltage < 3.2) {
  throw new Error(`Linux Raspberry Pi GPIO2/GPIO3 physical 1.8kΩ I2C pull-ups failed: GPIO2=${pi5Snap1.pins.GPIO2.voltage}V`);
}

console.log('[16-BOARD AUDIT] All 16 boards (5 Arduino + 5 ESP32 + 4 Raspberry Pi + 2 STM32) passed 100% hardware-logic integrity checks!');

// 14. Interactive 3D Sensors Physics Verification (10kΩ Potentiometer, GL5528 LDR, HC-SR501 PIR)
const sensorDrivers = new Map<string, number>([
  ['5V', 5.0],
  ['GND_PWR1', 0.0],
]);
const potWires = [
  { id: 'sw1', fromId: '5V', toId: 'BB:a5', color: '#E85D2A' },
  { id: 'sw2', fromId: 'A0', toId: 'BB:a6', color: '#38BDF8' },
  { id: 'sw3', fromId: 'GND_PWR1', toId: 'BB:a7', color: '#333' },
];
const potMid = solveCircuit(sensorDrivers, potWires, [
  { id: 'pot1', kind: 'potentiometer', col: 5, totalOhms: 10000, position: 0.5 },
]);
const potMax = solveCircuit(sensorDrivers, potWires, [
  { id: 'pot1', kind: 'potentiometer', col: 5, totalOhms: 10000, position: 1.0 },
]);
const vPotMid = potMid.arduinoInputVoltages.get('A0') ?? -1;
const vPotMax = potMax.arduinoInputVoltages.get('A0') ?? -1;
if (Math.abs(vPotMid - 2.5) > 0.1 || vPotMax < 4.9) {
  throw new Error(`Potentiometer divider physics failed: mid=${vPotMid}V, max=${vPotMax}V`);
}

// 14b. LDR Photoresistor divider (5V -> LDR -> A1 -> 10kΩ -> GND)
const ldrWires = [
  { id: 'lw1', fromId: '5V', toId: 'BB:f10', color: '#E85D2A' },
  { id: 'lw2', fromId: 'A1', toId: 'BB:j12', color: '#EAB308' },
  { id: 'lw3', fromId: 'GND_PWR1', toId: 'BB:a12', color: '#333' },
];
const ldrDark = solveCircuit(sensorDrivers, ldrWires, [
  { id: 'ldr1', kind: 'ldr', holeAId: 'BB:g10', holeBId: 'BB:g12', lightLevel: 0.0 },
  { id: 'r10k', kind: 'resistor', ohms: 10000, holeAId: 'BB:e12', holeBId: 'BB:f12' },
]);
const ldrSun = solveCircuit(sensorDrivers, ldrWires, [
  { id: 'ldr1', kind: 'ldr', holeAId: 'BB:g10', holeBId: 'BB:g12', lightLevel: 1.0 },
  { id: 'r10k', kind: 'resistor', ohms: 10000, holeAId: 'BB:e12', holeBId: 'BB:f12' },
]);
const vDark = ldrDark.arduinoInputVoltages.get('A1') ?? -1;
const vSun = ldrSun.arduinoInputVoltages.get('A1') ?? -1;
if (vDark < 0.3 || vDark > 0.65 || vSun < 4.55 || vSun > 4.9) {
  throw new Error(`LDR voltage divider physics failed: dark=${vDark.toFixed(2)}V, sun=${vSun.toFixed(2)}V`);
}

// 14c. HC-SR501 PIR Motion Sensor (must require power; drives 3.3V when motion=true, 0V when motion=false!)
const pirUnpowered = solveCircuit(
  sensorDrivers,
  [{ id: 'pwout', fromId: 'D2', toId: 'BB:a21', color: '#22E57A' }],
  [{ id: 'pir1', kind: 'pir', col: 20, motionDetected: true }],
);
if ((pirUnpowered.arduinoInputVoltages.get('D2') ?? 0) > 0.5) {
  throw new Error('Unpowered PIR sensor should NOT drive HIGH!');
}
const pirWires = [
  { id: 'pwv', fromId: '5V', toId: 'BB:a20', color: '#E85D2A' },
  { id: 'pwo', fromId: 'D2', toId: 'BB:a21', color: '#22E57A' },
  { id: 'pwg', fromId: 'GND_PWR1', toId: 'BB:a22', color: '#333' },
];
const pirIdle = solveCircuit(sensorDrivers, pirWires, [
  { id: 'pir1', kind: 'pir', col: 20, motionDetected: false },
]);
const pirTrig = solveCircuit(sensorDrivers, pirWires, [
  { id: 'pir1', kind: 'pir', col: 20, motionDetected: true },
]);
const vPirIdle = pirIdle.arduinoInputVoltages.get('D2') ?? -1;
const vPirTrig = pirTrig.arduinoInputVoltages.get('D2') ?? -1;
if (vPirIdle > 0.1 || Math.abs(vPirTrig - 3.3) > 0.1) {
  throw new Error(`PIR sensor physics failed: idle=${vPirIdle}V, triggered=${vPirTrig}V`);
}
// 14d. HC-SR04 Ultrasonic Sensor (5V power gate, TRIG pull-down, ECHO 0V idle -> 5.0V when triggered/pinging)
const usWires = [
  { id: 'usv', fromId: '5V', toId: 'BB:a13', color: '#E85D2A' },
  { id: 'ust', fromId: 'D6', toId: 'BB:a14', color: '#38BDF8' },
  { id: 'use', fromId: 'D7', toId: 'BB:a15', color: '#22E57A' },
  { id: 'usg', fromId: 'GND_PWR1', toId: 'BB:a16', color: '#333' },
];
const usIdle = solveCircuit(sensorDrivers, usWires, [
  { id: 'us1', kind: 'ultrasonic', col: 13, distanceCm: 100, pingActive: false },
]);
const usPing = solveCircuit(
  new Map([...sensorDrivers, ['D6', 5.0]]),
  usWires,
  [{ id: 'us1', kind: 'ultrasonic', col: 13, distanceCm: 100, pingActive: false }],
);
const vUsIdle = usIdle.arduinoInputVoltages.get('D7') ?? -1;
const vUsPing = usPing.arduinoInputVoltages.get('D7') ?? -1;
if (vUsIdle > 0.1 || vUsPing < 4.8) {
  throw new Error(`HC-SR04 Ultrasonic physics failed: idle=${vUsIdle}V, triggered=${vUsPing}V`);
}

// 14e. DHT22 1-Wire Temp & Humidity Sensor (3.3–5V power gate + 10kΩ open-drain pull-up on DATA)
const dhtWires = [
  { id: 'dhv', fromId: '5V', toId: 'BB:a19', color: '#E85D2A' },
  { id: 'dhd', fromId: 'D4', toId: 'BB:a20', color: '#14B8A6' },
  { id: 'dhg', fromId: 'GND_PWR1', toId: 'BB:a22', color: '#333' },
];
const dhtIdle = solveCircuit(sensorDrivers, dhtWires, [
  { id: 'dht1', kind: 'dht22', col: 19, temperatureC: 24.5, humidityPct: 52 },
]);
const vDhtData = dhtIdle.arduinoInputVoltages.get('D4') ?? -1;
if (vDhtData < 4.8) {
  throw new Error(`DHT22 1-Wire pull-up physics failed: DATA=${vDhtData}V`);
}

// 14f. MQ-2 Gas & Smoke Sensor (5V heater gate + AO analog ramp + LM393 active-LOW DO alarm at >=300 ppm)
const mq2Wires = [
  { id: 'mqv', fromId: '5V', toId: 'BB:a25', color: '#E85D2A' },
  { id: 'mqg', fromId: 'GND_PWR1', toId: 'BB:a26', color: '#333' },
  { id: 'mqd', fromId: 'D8', toId: 'BB:a27', color: '#EF4444' },
  { id: 'mqa', fromId: 'A2', toId: 'BB:a28', color: '#F97316' },
];
const mq2Clean = solveCircuit(sensorDrivers, mq2Wires, [
  { id: 'mq1', kind: 'mq2', col: 25, gasPpm: 50, thresholdPpm: 300 },
]);
const mq2Smoke = solveCircuit(sensorDrivers, mq2Wires, [
  { id: 'mq1', kind: 'mq2', col: 25, gasPpm: 750, thresholdPpm: 300 },
]);
const vMqCleanAo = mq2Clean.arduinoInputVoltages.get('A2') ?? -1;
const vMqCleanDo = mq2Clean.arduinoInputVoltages.get('D8') ?? -1;
const vMqSmokeAo = mq2Smoke.arduinoInputVoltages.get('A2') ?? -1;
const vMqSmokeDo = mq2Smoke.arduinoInputVoltages.get('D8') ?? -1;
if (vMqCleanAo < 0.3 || vMqCleanAo > 1.2 || vMqCleanDo < 4.8 || vMqSmokeAo < 3.0 || vMqSmokeDo > 0.1) {
  throw new Error(
    `MQ-2 Gas physics failed: clean(AO=${vMqCleanAo}V, DO=${vMqCleanDo}V), smoke(AO=${vMqSmokeAo}V, DO=${vMqSmokeDo}V)`,
  );
}

// 14g. GY-521 MPU-6050 6-Axis IMU (onboard 3.3V LDO -> 4.7kΩ I2C pull-ups on SCL & SDA)
const mpuWires = [
  { id: 'mpv', fromId: '5V', toId: 'BB:a2', color: '#E85D2A' },
  { id: 'mpg', fromId: 'GND_PWR1', toId: 'BB:a3', color: '#333' },
  { id: 'mpscl', fromId: 'A5', toId: 'BB:a4', color: '#38BDF8' },
  { id: 'mpsda', fromId: 'A4', toId: 'BB:a5', color: '#22E57A' },
];
const mpuSolved = solveCircuit(sensorDrivers, mpuWires, [
  { id: 'mpu1', kind: 'mpu6050', col: 2, pitchDeg: 25, rollDeg: -15 },
]);
const vMpuScl = mpuSolved.arduinoInputVoltages.get('A5') ?? -1;
const vMpuSda = mpuSolved.arduinoInputVoltages.get('A4') ?? -1;
if (Math.abs(vMpuScl - 3.3) > 0.1 || Math.abs(vMpuSda - 3.3) > 0.1) {
  throw new Error(`MPU-6050 3.3V I2C pull-up physics failed: SCL=${vMpuScl}V, SDA=${vMpuSda}V`);
}

// 14h. Capacitive Soil Moisture v1.2 (authentic inverted analog curve: Dry ~2.95V -> Wet ~1.15V)
const soilWires = [
  { id: 'slv', fromId: '5V', toId: 'BB:a8', color: '#E85D2A' },
  { id: 'slg', fromId: 'GND_PWR1', toId: 'BB:a9', color: '#333' },
  { id: 'sla', fromId: 'A3', toId: 'BB:a10', color: '#0EA5E9' },
];
const soilDry = solveCircuit(sensorDrivers, soilWires, [
  { id: 'soil1', kind: 'soil', col: 8, moisturePct: 0 },
]);
const soilWet = solveCircuit(sensorDrivers, soilWires, [
  { id: 'soil1', kind: 'soil', col: 8, moisturePct: 100 },
]);
const vSoilDry = soilDry.arduinoInputVoltages.get('A3') ?? -1;
const vSoilWet = soilWet.arduinoInputVoltages.get('A3') ?? -1;
if (vSoilDry < 2.7 || vSoilDry > 3.1 || vSoilWet < 1.0 || vSoilWet > 1.35) {
  throw new Error(`Soil moisture inverted curve failed: dry=${vSoilDry}V, wet=${vSoilWet}V`);
}

// 14i. KY-037 Sound & Mic Sensor (AO analog dB envelope + DO digital clap trigger >= 75 dB)
const sndWires = [
  { id: 'snao', fromId: 'A0', toId: 'BB:a14', color: '#F43F5E' },
  { id: 'sng', fromId: 'GND_PWR1', toId: 'BB:a15', color: '#333' },
  { id: 'snv', fromId: '5V', toId: 'BB:a16', color: '#E85D2A' },
  { id: 'sndo', fromId: 'D5', toId: 'BB:a17', color: '#EAB308' },
];
const sndQuiet = solveCircuit(sensorDrivers, sndWires, [
  { id: 'snd1', kind: 'sound', col: 14, soundDb: 38, thresholdDb: 75 },
]);
const sndClap = solveCircuit(sensorDrivers, sndWires, [
  { id: 'snd1', kind: 'sound', col: 14, soundDb: 95, thresholdDb: 75 },
]);
const vSndQuietAo = sndQuiet.arduinoInputVoltages.get('A0') ?? -1;
const vSndQuietDo = sndQuiet.arduinoInputVoltages.get('D5') ?? -1;
const vSndClapAo = sndClap.arduinoInputVoltages.get('A0') ?? -1;
const vSndClapDo = sndClap.arduinoInputVoltages.get('D5') ?? -1;
if (vSndQuietAo > 1.2 || vSndQuietDo > 0.1 || vSndClapAo < 3.0 || vSndClapDo < 4.8) {
  throw new Error(
    `KY-037 Sound physics failed: quiet(AO=${vSndQuietAo}V, DO=${vSndQuietDo}V), clap(AO=${vSndClapAo}V, DO=${vSndClapDo}V)`,
  );
}

console.log(
  `[9 SENSORS PHYSICS] Pot(50%=${vPotMid.toFixed(2)}V) | LDR(Dark=${vDark.toFixed(2)}V, Sun=${vSun.toFixed(2)}V) | PIR(Motion=${vPirTrig.toFixed(1)}V) | HC-SR04(Echo=${vUsPing.toFixed(1)}V) | DHT22(DATA=${vDhtData.toFixed(1)}V) | MQ-2(Smoke=${vMqSmokeAo.toFixed(2)}V/DO=${vMqSmokeDo.toFixed(1)}V) | MPU6050(SCL=${vMpuScl.toFixed(1)}V/SDA=${vMpuSda.toFixed(1)}V) | Soil(Dry=${vSoilDry.toFixed(2)}V, Wet=${vSoilWet.toFixed(2)}V) | KY-037(Quiet=${vSndQuietAo.toFixed(2)}V/DO=${vSndQuietDo.toFixed(1)}V, Clap=${vSndClapAo.toFixed(2)}V/DO=${vSndClapDo.toFixed(1)}V)`,
);

// 15. Actuators & Displays Physics Verification (SG90 Servo, Piezo Buzzer, 5V SPDT Relay, SSD1306 OLED, 7-Segment, NeoPixel)
// 15a. SG90 Servo driven by 2.5V PWM on SIG -> 90°!
const srvSolved = solveCircuit(
  new Map([...sensorDrivers, ['D9', 2.5]]),
  [
    { id: 'svs', fromId: 'D9', toId: 'BB:a2', color: '#F97316' },
    { id: 'svv', fromId: '5V', toId: 'BB:a3', color: '#E85D2A' },
    { id: 'svg', fromId: 'GND_PWR1', toId: 'BB:a4', color: '#333' },
  ],
  [{ id: 'srv1', kind: 'servo', col: 2, angleDeg: 0 }],
);
if (!srvSolved.actuatorStates.srv1?.powered || srvSolved.actuatorStates.srv1.angleDeg !== 90) {
  throw new Error(`SG90 Servo PWM angle physics failed: ${JSON.stringify(srvSolved.actuatorStates.srv1)}`);
}

// 15b. Piezo Buzzer driven by D8=5V -> active!
const buzSolved = solveCircuit(
  new Map([...sensorDrivers, ['D8', 5.0]]),
  [
    { id: 'bzp', fromId: 'D8', toId: 'BB:j5', color: '#F59E0B' },
    { id: 'bzn', fromId: 'GND_PWR1', toId: 'BB:j7', color: '#333' },
  ],
  [{ id: 'buz1', kind: 'buzzer', holePosId: 'BB:g5', holeNegId: 'BB:g7', freqHz: 2400 }],
);
if (!buzSolved.actuatorStates.buz1?.active) {
  throw new Error(`Piezo Buzzer activation physics failed: ${JSON.stringify(buzSolved.actuatorStates.buz1)}`);
}

// 15c. REAL 5V SPDT Relay Contact Switching (Idle: COM->NC conducts; Energized: COM->NO conducts!)
const relWires = [
  { id: 'rlv', fromId: '5V', toId: 'BB:a10', color: '#E85D2A' },
  { id: 'rlg', fromId: 'GND_PWR1', toId: 'BB:a11', color: '#333' },
  { id: 'rli', fromId: 'D4', toId: 'BB:a12', color: '#38BDF8' },
  // Feed 5V into COM (j11); read NO on D5 (j10) and NC on D6 (j12)
  { id: 'rlcom', fromId: '5V', toId: 'BB:j11', color: '#E85D2A' },
  { id: 'rlno', fromId: 'D5', toId: 'BB:j10', color: '#22E57A' },
  { id: 'rlnc', fromId: 'D6', toId: 'BB:j12', color: '#A855F7' },
];
const relIdle = solveCircuit(new Map([...sensorDrivers, ['D4', 0.0]]), relWires, [
  { id: 'rel1', kind: 'relay', col: 10, manualEnergized: false },
]);
const relActive = solveCircuit(new Map([...sensorDrivers, ['D4', 5.0]]), relWires, [
  { id: 'rel1', kind: 'relay', col: 10, manualEnergized: false },
]);
const idleNoV = relIdle.arduinoInputVoltages.get('D5') ?? 0;
const idleNcV = relIdle.arduinoInputVoltages.get('D6') ?? 0;
const activeNoV = relActive.arduinoInputVoltages.get('D5') ?? 0;
const activeNcV = relActive.arduinoInputVoltages.get('D6') ?? 0;
if (idleNcV < 4.8 || idleNoV > 0.2 || activeNoV < 4.8 || activeNcV > 0.2) {
  throw new Error(
    `5V SPDT Relay switching physics failed: idle(NO=${idleNoV}V, NC=${idleNcV}V), active(NO=${activeNoV}V, NC=${activeNcV}V)`,
  );
}

// 15d. SSD1306 OLED (3.3V I2C pull-ups), 7-Segment BCD (B0=1, B1=0, B2=1 -> digit 5), NeoPixel power
const dispSolved = solveCircuit(
  new Map([...sensorDrivers, ['D2', 5.0], ['D3', 0.0], ['D7', 5.0]]),
  [
    { id: 'olg', fromId: 'GND_PWR1', toId: 'BB:a16', color: '#333' },
    { id: 'olv', fromId: '5V', toId: 'BB:a17', color: '#E85D2A' },
    { id: 'olscl', fromId: 'A5', toId: 'BB:a18', color: '#38BDF8' },
    { id: 'olsda', fromId: 'A4', toId: 'BB:a19', color: '#22E57A' },
    { id: 'sg0', fromId: 'D2', toId: 'BB:a21', color: '#E85D2A' },
    { id: 'sg1', fromId: 'D3', toId: 'BB:a22', color: '#E85D2A' },
    { id: 'sg2', fromId: 'D7', toId: 'BB:a23', color: '#E85D2A' },
    { id: 'sgg', fromId: 'GND_PWR1', toId: 'BB:a24', color: '#333' },
    { id: 'npv', fromId: '5V', toId: 'BB:j20', color: '#E85D2A' },
    { id: 'npg', fromId: 'GND_PWR1', toId: 'BB:j22', color: '#333' },
  ],
  [
    { id: 'oled1', kind: 'oled', col: 16, line1: 'TEST', line2: 'OK', previewOn: false },
    { id: 'seg1', kind: 'sevenseg', col: 21, digit: 0, dp: false },
    { id: 'neo1', kind: 'neopixel', col: 20, mode: 'rainbow', colorHex: '#38BDF8', brightness: 0.9 },
  ],
);
if (
  !dispSolved.actuatorStates.oled1?.active ||
  Math.abs((dispSolved.arduinoInputVoltages.get('A5') ?? 0) - 3.3) > 0.1 ||
  dispSolved.actuatorStates.seg1?.digit !== 5 ||
  !dispSolved.actuatorStates.neo1?.powered
) {
  throw new Error(`Displays physics failed: ${JSON.stringify(dispSolved.actuatorStates)}`);
}

console.log(
  `[6 ACTUATORS & DISPLAYS] Servo(2.5V=${srvSolved.actuatorStates.srv1.angleDeg}°) | Buzzer(Active=${buzSolved.actuatorStates.buz1.active}) | Relay(Idle NC=${idleNcV.toFixed(1)}V, Active NO=${activeNoV.toFixed(1)}V) | OLED(I2C=3.3V) | 7-Seg(BCD=${dispSolved.actuatorStates.seg1.digit}) | NeoPixel(5V=OK)`,
);

// 16. TCRT5000 IR Obstacle & GY-BMP280 Barometric Pressure/Altitude Sensors
const irClear = solveCircuit(
  sensorDrivers,
  [
    { id: 'irv', fromId: '5V', toId: 'BB:a2', color: '#E85D2A' },
    { id: 'irg', fromId: 'GND_PWR1', toId: 'BB:a3', color: '#333' },
    { id: 'ird', fromId: 'D2', toId: 'BB:a4', color: '#A855F7' },
    { id: 'ira', fromId: 'A0', toId: 'BB:a5', color: '#38BDF8' },
  ],
  [{ id: 'ir1', kind: 'ir', col: 2, reflectancePct: 10, thresholdPct: 50 }],
);
const irObs = solveCircuit(
  sensorDrivers,
  [
    { id: 'irv', fromId: '5V', toId: 'BB:a2', color: '#E85D2A' },
    { id: 'irg', fromId: 'GND_PWR1', toId: 'BB:a3', color: '#333' },
    { id: 'ird', fromId: 'D2', toId: 'BB:a4', color: '#A855F7' },
    { id: 'ira', fromId: 'A0', toId: 'BB:a5', color: '#38BDF8' },
  ],
  [{ id: 'ir1', kind: 'ir', col: 2, reflectancePct: 90, thresholdPct: 50 }],
);
const bmpSolved = solveCircuit(
  sensorDrivers,
  [
    { id: 'bmv', fromId: '5V', toId: 'BB:a8', color: '#E85D2A' },
    { id: 'bmg', fromId: 'GND_PWR1', toId: 'BB:a9', color: '#333' },
    { id: 'bmscl', fromId: 'A5', toId: 'BB:a10', color: '#38BDF8' },
    { id: 'bmsda', fromId: 'A4', toId: 'BB:a11', color: '#22E57A' },
  ],
  [{ id: 'bmp1', kind: 'bmp280', col: 8, pressureHpa: 898.7, temperatureC: 18.0 }],
);
const irClearDo = irClear.arduinoInputVoltages.get('D2') ?? 0;
const irClearAo = irClear.arduinoInputVoltages.get('A0') ?? 0;
const irObsDo = irObs.arduinoInputVoltages.get('D2') ?? 5;
const irObsAo = irObs.arduinoInputVoltages.get('A0') ?? 5;
const bmpScl = bmpSolved.arduinoInputVoltages.get('A5') ?? 0;
if (irClearDo < 4.5 || irClearAo < 3.5 || irObsDo > 0.2 || irObsAo > 1.2 || Math.abs(bmpScl - 3.3) > 0.1) {
  throw new Error(
    `TCRT5000 / BMP280 physics failed: IR Clear(DO=${irClearDo}V, AO=${irClearAo}V), Obs(DO=${irObsDo}V, AO=${irObsAo}V), BMP SCL=${bmpScl}V`,
  );
}
console.log(
  `[NEW SENSORS] TCRT5000 IR(Clear DO=${irClearDo.toFixed(1)}V/AO=${irClearAo.toFixed(2)}V, Obs DO=${irObsDo.toFixed(1)}V/AO=${irObsAo.toFixed(2)}V) | BMP280(I2C SCL=${bmpScl.toFixed(1)}V)`,
);

// Phase 2 Dynamic Data Manipulation Engine check (Day<->Night, Sine, Burst, Sensor Noise)
const dnNoon = evaluateDynamicEnvironment(
  DEFAULT_LAB_ENVIRONMENT,
  { mode: 'day-night', target: 'lightPct', speedHz: 0.25, noisePct: 0, running: true },
  0,
  0.5,
  0.5,
);
const dnMid = evaluateDynamicEnvironment(
  DEFAULT_LAB_ENVIRONMENT,
  { mode: 'day-night', target: 'lightPct', speedHz: 0.25, noisePct: 0, running: true },
  2.0,
  0.5,
  0.5,
);
const sineGasPeak = evaluateDynamicEnvironment(
  DEFAULT_LAB_ENVIRONMENT,
  { mode: 'sine', target: 'gasPpm', speedHz: 0.25, noisePct: 0, running: true },
  1.0,
  0.5,
  0.5,
);
const noisyStatic = evaluateDynamicEnvironment(
  DEFAULT_LAB_ENVIRONMENT,
  { mode: 'static', target: 'lightPct', speedHz: 0.16, noisePct: 20, running: true },
  0.5,
  0.95,
  0.05,
);
if (dnNoon.lightPct < 90 || dnMid.lightPct > 10 || sineGasPeak.gasPpm < 900 || noisyStatic.lightPct <= DEFAULT_LAB_ENVIRONMENT.lightPct + 10) {
  throw new Error(
    `Data Manipulation Engine check failed: noon=${dnNoon.lightPct}%, mid=${dnMid.lightPct}%, sineGas=${sineGasPeak.gasPpm}ppm, noisy=${noisyStatic.lightPct}%`,
  );
}
console.log(
  `[DATA MANIPULATION] Day↔Night(Noon=${dnNoon.lightPct}%/${dnNoon.temperatureC}°C, Mid=${dnMid.lightPct}%/${dnMid.temperatureC}°C) | SineGasPeak=${sineGasPeak.gasPpm}ppm | Static+20%Noise=${noisyStatic.lightPct}%`,
);

console.log('\nALL PHYSICS, COMPILER, LABS, ESP32, RASPBERRY PI, STM32, SENSORS, ACTUATORS & ENCYCLOPEDIA INTEGRITY TESTS PASSED!');
