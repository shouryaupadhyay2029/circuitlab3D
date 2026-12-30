export type ComponentFamilyId =
  | 'arduino'
  | 'raspberry-pi'
  | 'esp-stm'
  | 'sensors'
  | 'actuators'
  | 'passives';

export type PinCategory =
  | 'power'
  | 'ground'
  | 'digital'
  | 'analog'
  | 'pwm'
  | 'comm'
  | 'special';

export interface PinDetail {
  pin: string;
  altName?: string;
  category: PinCategory;
  voltage: string;
  meaning: string;
  use: string;
  caution?: string;
  /** Optional side placement for the visual pinout diagram */
  side?: 'left' | 'right' | 'bottom';
}

export interface SpecPair {
  label: string;
  value: string;
}

export interface ElectronicsComponent {
  id: string;
  code: string;
  family: ComponentFamilyId;
  name: string;
  shortName: string;
  subtitle: string;
  status: 'LIVE' | 'NEXT' | 'GUIDE';
  voltageLogic: string;
  specsSummary: string;
  laymanSummary: string;
  technicalOverview: string;
  highlights: string[];
  keySpecs: SpecPair[];
  pins: PinDetail[];
  wiringExample: {
    title: string;
    connections: string[];
    code: string;
    language: string;
  };
  commonMistakes: string[];
  bestFor: string[];
}

export interface ComponentFamilyMeta {
  id: ComponentFamilyId;
  label: string;
  shortLabel: string;
  tagline: string;
  badge: string;
}

export const COMPONENT_FAMILIES: ComponentFamilyMeta[] = [
  {
    id: 'arduino',
    label: 'Arduino Boards',
    shortLabel: 'ARDUINO',
    tagline: 'Beginner-friendly 8-bit AVR & 32-bit Arm microcontroller boards.',
    badge: 'MCU · 5V / 3.3V',
  },
  {
    id: 'raspberry-pi',
    label: 'Raspberry Pi',
    shortLabel: 'RASPBERRY PI',
    tagline: 'Full Linux single-board computers & the RP2040 Pico microcontroller.',
    badge: 'SBC & RP2040',
  },
  {
    id: 'esp-stm',
    label: 'ESP & STM32',
    shortLabel: 'ESP / STM32',
    tagline: 'Wi-Fi / Bluetooth IoT chips and industrial 32-bit Arm Cortex MCUs.',
    badge: 'IoT & 32-BIT',
  },
  {
    id: 'sensors',
    label: 'Sensors & Inputs',
    shortLabel: 'SENSORS',
    tagline: 'Measure distance, temperature, motion, orientation, and light.',
    badge: 'MEASURE',
  },
  {
    id: 'actuators',
    label: 'Actuators & Displays',
    shortLabel: 'ACTUATORS',
    tagline: 'Turn electrical signals into motion, light, switching, and graphics.',
    badge: 'OUTPUT',
  },
  {
    id: 'passives',
    label: 'Passives & Prototyping',
    shortLabel: 'PASSIVES',
    tagline: 'Breadboards, resistors, capacitors, switches, and transistor drivers.',
    badge: 'FOUNDATIONS',
  },
];
