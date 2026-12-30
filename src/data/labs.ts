import type { ConsoleTab } from '../components/WorkbenchConsole';

export interface GuidedLab {
  id: string;
  number: string;
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Challenge';
  duration: string;
  presetId: string;
  defaultTab: ConsoleTab;
  summary: string;
  concepts: string[];
  formula?: string;
  steps: string[];
}

export const GUIDED_LABS: GuidedLab[] = [
  {
    id: 'lab-01-blink-serial',
    number: '01',
    title: 'Digital Output, Current Limiting & USART0 Telemetry',
    level: 'Beginner',
    duration: '5 min',
    presetId: 'blink-heartbeat',
    defaultTab: 'scope',
    summary:
      'Drive both the on-board D13 SMD LED and an external 5mm Red LED through a 220Ω series resistor while streaming live heartbeat packets over hardware USART0.',
    concepts: ['PORTB / DDRB', 'Ohm’s Law (12.7 mA)', 'USART0 9600 Baud', 'Logic Analyzer'],
    formula: 'I = (5.0V - 1.9V) / 245Ω ≈ 12.7 mA',
    steps: [
      'Inspect the Red 5mm LED wired from Arduino D13 through the 220Ω resistor on Column 7.',
      'Click the 220Ω resistor in 3D and switch it to 1kΩ, then 10kΩ — observe the LED dim and mA drop.',
      'Open the SCOPE / TX tab to inspect the live square wave on D13 alongside Serial Monitor output.',
    ],
  },
  {
    id: 'lab-02-hardware-pwm',
    number: '02',
    title: '3-Channel Hardware Timer PWM Breathing',
    level: 'Beginner',
    duration: '8 min',
    presetId: 'pwm-breathe',
    defaultTab: 'scope',
    summary:
      'Configure ATmega328P Timer1 (OC1A/OC1B) and Timer2 (OC2A) compare registers to modulate voltage smoothly across pins D9, D10, and D11 without blocking the CPU.',
    concepts: ['Timer1 / Timer2 Fast PWM', 'OCR1A / OCR2A Duty', 'Phase Shift', 'Average Voltage'],
    formula: 'V_avg = 5.0V × (duty / 255)',
    steps: [
      'Watch the external Green 5mm LED on Column 15 smoothly breathe as D9 sweeps 0–255 duty cycle.',
      'Switch to the SCOPE / TX tab to see 3 out-of-phase PWM waveforms across D9, D10, and D11.',
      'Click the MACRO camera preset to inspect the Green LED brightness in close-up.',
    ],
  },
  {
    id: 'lab-03-button-pulldown',
    number: '03',
    title: 'Tactile Pushbutton Input, Pull-Downs & Serial Control',
    level: 'Intermediate',
    duration: '10 min',
    presetId: 'serial-interactive',
    defaultTab: 'scope',
    summary:
      'Read a real physical 4-pin breadboard pushbutton stabilized by a 10kΩ pull-down resistor on pin D2, and combine hardware input with live Serial RX commands.',
    concepts: ['10kΩ Pull-Down', 'digitalRead(2)', '4-Pin Switch Bridge', 'USART0 RX Interrupt'],
    formula: 'V_D2 = 0V (Open via 10kΩ) → 5V (Pressed)',
    steps: [
      'Press and hold the orange 3D Pushbutton on Columns 22–24 of the breadboard (or click & Latch Closed).',
      'Watch D2 rise to 5.0V, triggering the ATmega328P sketch to light both D13 and the external Red LED.',
      'Send "1" or "0" in the Serial Monitor input box to toggle the LED over virtual USB-Serial RX.',
    ],
  },
  {
    id: 'lab-04-adc-bridge',
    number: '04',
    title: '10-Bit Analog-to-Digital Conversion (A0 → D9 PWM)',
    level: 'Intermediate',
    duration: '10 min',
    presetId: 'adc-sensor-read',
    defaultTab: 'pins',
    summary:
      'Sample continuous 0–5V analog voltages through the ATmega328P ADMUX/ADCSRA 10-bit ADC peripheral and convert them directly into live PWM brightness on the Green 5mm LED.',
    concepts: ['10-Bit ADC (0–1023)', 'ADMUX / ADCSRA', 'Linear Scaling', 'Live Register Telemetry'],
    formula: 'ADC = round((V_in / 5.0V) × 1023)',
    steps: [
      'Open the PINS / CPU tab and drag the virtual A0 voltage slider between 0.0V and 5.0V.',
      'Watch the external Green 5mm LED on D9 brighten/dim proportionally to your A0 input voltage.',
      'Observe the Red LED on D13 cross its digital threshold at 2.5V (ADC > 512).',
    ],
  },
  {
    id: 'lab-05-overcurrent-chaser',
    number: '05',
    title: '12-Pin Header Scanner & Overcurrent Circuit Safety',
    level: 'Challenge',
    duration: '12 min',
    presetId: 'binary-chaser',
    defaultTab: 'sketch',
    summary:
      'Sweep HIGH logic sequentially across D2–D13, place additional 3D LEDs onto the breadboard, and test why omitting a current-limiting resistor triggers an overcurrent fault.',
    concepts: ['PORTD + PORTB Scan', 'Breadboard Bus Strips', 'Overcurrent Protection (>42mA)'],
    formula: 'I_bare = (5.0V - 1.9V) / 22Ω ≈ 141 mA (FAULT)',
    steps: [
      'Enable 3D PROBES and watch the luminous voltage beacons ripple sequentially across D2 to D13.',
      'Click + LED in the top toolbar and snap a new Blue 5mm LED onto an empty breadboard row.',
      'Use WIRE mode to connect 5V directly to its anode and GND to its cathode — observe the overcurrent alert, then add a 220Ω resistor!',
    ],
  },
];

export interface CatalogComponent {
  id: string;
  code: string;
  name: string;
  category: 'Microcontroller' | 'Prototyping' | 'Output' | 'Passive' | 'Input' | 'Robotics / Sensor';
  status: 'LIVE' | 'NEXT';
  specs: string;
  description: string;
  highlights: string[];
}

export const COMPONENT_CATALOG: CatalogComponent[] = [
  {
    id: 'arduino-uno-r3',
    code: 'MCU-01',
    name: 'Arduino Uno Rev3 (ATmega328P-PU)',
    category: 'Microcontroller',
    status: 'LIVE',
    specs: '16 MHz · 32 KB Flash · 2 KB SRAM · 20 GPIO · 6 PWM · 6 ADC',
    description:
      'Dimensionally accurate 68.6 × 53.4 mm 3D board executing real compiled 16-bit AVR machine code via avr8js with clickable Reset switch and live USB-B power cable.',
    highlights: ['Cycle-accurate avr8js core', 'PBR copper trace relief', 'Live ON / L / TX / RX LEDs'],
  },
  {
    id: 'breadboard-400',
    code: 'BRD-01',
    name: '400-Tie-Point Solderless Breadboard',
    category: 'Prototyping',
    status: 'LIVE',
    specs: '83 × 55 mm · 30 Columns (a–e, f–j) · 4 Power Rails (+ / −)',
    description:
      'Single-draw-call instanced 400-socket breadboard with authentic internal bus connectivity and instant strip highlighting when hovering sockets.',
    highlights: ['Real 5-hole strip buses', '1 GPU draw call for 400 holes', 'Zero-flicker O(1) snapping'],
  },
  {
    id: 'led-5mm',
    code: 'OPT-01',
    name: '5mm Through-Hole Domed LED',
    category: 'Output',
    status: 'LIVE',
    specs: 'Red / Green / Amber / Blue / White · Vf 1.9V–2.9V · 20mA nom',
    description:
      'Translucent domed epoxy 5mm LED with internal metallic anvil, real diode forward-voltage nodal physics, PWM brightness scaling, and >42mA overcurrent fault detection.',
    highlights: ['Real forward current (mA)', 'Overcurrent safety warning', '60fps optical bloom halo'],
  },
  {
    id: 'resistor-axial',
    code: 'PAS-01',
    name: 'Carbon-Film Axial Resistor (1/4W)',
    category: 'Passive',
    status: 'LIVE',
    specs: '220Ω · 330Ω · 1kΩ · 10kΩ · ±5% EIA 4-Band Color Code',
    description:
      'Sculpted carbon-film axial resistor with dynamically generated EIA 4-band color rings. Click in 3D to swap resistance values live and observe circuit current change.',
    highlights: ['Exact EIA 4-band rings', 'Live nodal voltage solver', 'Pull-down & current limiting'],
  },
  {
    id: 'tactile-switch',
    code: 'INP-01',
    name: '6×6mm 4-Pin Tactile Pushbutton',
    category: 'Input',
    status: 'LIVE',
    specs: 'SPST Momentary + Latch · Center-Trench Straddle · 4-Pin Bridge',
    description:
      'Clickable 3D spring-animated pushbutton with authentic internal top/bottom pin bridging and momentary press or hands-free latched closure.',
    highlights: ['Press-and-hold in 3D', 'Latch toggle for debugging', 'Tactile Web Audio click'],
  },
  {
    id: 'dupont-wire',
    code: 'CON-01',
    name: 'Male-to-Male 3D Dupont Jumper Wire',
    category: 'Prototyping',
    status: 'LIVE',
    specs: '6 Color Jackets · Auto-Staggered Cubic Bézier · Magnetic Snap',
    description:
      'Smooth curved silicone jumper wires with molded black Dupont housings that magnetically snap into Arduino headers and breadboard sockets.',
    highlights: ['60fps rubber-band preview', 'Anti-clipping arc stagger', 'Click wire to unplug'],
  },
  {
    id: 'sg90-servo',
    code: 'ROB-01',
    name: 'SG90 9g Micro Servo Motor',
    category: 'Robotics / Sensor',
    status: 'NEXT',
    specs: '50 Hz PWM (1–2 ms pulse) · 0°–180° Physical 3D Arm Rotation',
    description:
      'Translucent blue micro servo driven directly by real ATmega328P Timer1 PWM pulse width, rotating a physical 3D servo horn smoothly in real time.',
    highlights: ['Real 50Hz pulse decoding', 'Smooth 3D horn physics', 'Robotics wedge component'],
  },
  {
    id: 'hcsr04-ultrasonic',
    code: 'SEN-01',
    name: 'HC-SR04 Ultrasonic Distance Sensor',
    category: 'Robotics / Sensor',
    status: 'NEXT',
    specs: '2 cm – 400 cm · TRIG / ECHO Pulse Timing · 3D Draggable Obstacle',
    description:
      'Dual-transducer ultrasonic module measuring live 3D raycast distance to a draggable physical obstacle block on the workbench mat.',
    highlights: ['Real 3D spatial distance', 'Accurate microsecond ECHO', 'Impossible in 2D simulators'],
  },
  {
    id: 'esp32-devkit',
    code: 'MCU-02',
    name: 'ESP32-S3 DevKitC (Dual-Core Wi-Fi/BLE)',
    category: 'Microcontroller',
    status: 'NEXT',
    specs: '240 MHz · 3.3V Logic · 45 GPIO · Hardware PWM / I2C / SPI',
    description:
      'Next-stage 32-bit microcontroller board built on the same CircuitLab Component SDK so users can wire modern IoT projects on the same 3D breadboard.',
    highlights: ['Same Component SDK', '3.3V logic-level checks', 'WASM Xtensa/RISC-V core'],
  },
];
