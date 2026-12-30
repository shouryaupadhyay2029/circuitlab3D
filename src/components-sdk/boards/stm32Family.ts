import type { ComponentPinSpec } from '../types';
import { UNO_SCALE } from './arduinoUno';
import type { BoardHeaderBlock } from './arduinoFamily';

export type Stm32BoardType = 'stm32-blue-pill' | 'stm32-black-pill';

export interface Stm32BoardMeta {
  id: Stm32BoardType;
  family: 'stm32';
  name: string;
  shortName: string;
  mcu: string;
  arch: 'Arm Cortex-M3' | 'Arm Cortex-M4F (FPU)';
  clockLabel: string;
  clockHz: number;
  logicVoltage: 3.3;
  adcBits: 12;
  flashBytes: number;
  sramLabel: string;
  badge: string;
  paletteTagline: string;
  pcbColor: string;
  widthMm: number;
  depthMm: number;
  thicknessMm: number;
  usbKind: 'micro-usb' | 'usb-c';
  usbZMm: number;
  onboardLedPinId: string;
  onboardLedActiveLow: true;
  hasBootJumpers: boolean;
  hasUserKeyButton: boolean;
  defaultWatchedPins: string[];
  pins: ComponentPinSpec[];
  headerBlocks: BoardHeaderBlock[];
  starterSketch: string;
}

const PITCH = 2.54;
const STM_SOCKET_Y = 0.54;

function toLocal(
  xMm: number,
  zMm: number,
  wMm: number,
  dMm: number,
): [number, number, number] {
  return [(xMm - wMm / 2) * UNO_SCALE, STM_SOCKET_Y, (zMm - dMm / 2) * UNO_SCALE];
}

/**
 * Shared 40-pin Pill layout (2x20 side headers + 4-pin SWD header on right edge).
 * Authentic STM32F103C8T6 / STM32F411CEU6 port pinout with real FT (5V-tolerant) vs 3.3V-only flags
 * and PC13 strict 3 mA backup-domain current limit!
 */
function buildPillPins(W: number, D: number, startX: number, topZ: number, botZ: number): ComponentPinSpec[] {
  // Top Row (20 pins, Left -> Right with USB on Left)
  const topDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcChannel?: number;
    ft?: boolean;
    maxMa?: number;
    fixedV?: number;
    desc: string;
  }> = [
    { id: 'VBAT', silk: 'VBAT', cat: 'power', fixedV: 3.3, desc: 'RTC Backup Battery Input (1.8V–3.6V).' },
    { id: 'PC13', silk: 'C13', cat: 'digital', gpio: 45, maxMa: 3, desc: 'PC13 · Onboard Active-LOW LED! Strict 3 mA max current (backup domain — never drive heavy loads!).' },
    { id: 'PC14', silk: 'C14', cat: 'digital', gpio: 46, maxMa: 3, desc: 'PC14 · 32.768 kHz LSE Crystal / 3.3V-only GPIO (3 mA max).' },
    { id: 'PC15', silk: 'C15', cat: 'digital', gpio: 47, maxMa: 3, desc: 'PC15 · 32.768 kHz LSE Crystal / 3.3V-only GPIO (3 mA max).' },
    { id: 'PA0', silk: 'A0', cat: 'analog', gpio: 0, adcChannel: 0, desc: 'PA0 · 12-bit ADC_IN0 / TIM2_CH1 / WKUP (3.3V-ONLY — NOT 5V-tolerant!).' },
    { id: 'PA1', silk: 'A1', cat: 'analog', gpio: 1, adcChannel: 1, desc: 'PA1 · 12-bit ADC_IN1 / TIM2_CH2 (3.3V-ONLY — NOT 5V-tolerant!).' },
    { id: 'PA2', silk: 'A2', cat: 'analog', gpio: 2, adcChannel: 2, desc: 'PA2 · 12-bit ADC_IN2 / USART2 TX (3.3V-ONLY — NOT 5V-tolerant!).' },
    { id: 'PA3', silk: 'A3', cat: 'analog', gpio: 3, adcChannel: 3, desc: 'PA3 · 12-bit ADC_IN3 / USART2 RX (3.3V-ONLY — NOT 5V-tolerant!).' },
    { id: 'PA4', silk: 'A4', cat: 'analog', gpio: 4, adcChannel: 4, desc: 'PA4 · 12-bit ADC_IN4 / SPI1 NSS (3.3V-ONLY).' },
    { id: 'PA5', silk: 'A5', cat: 'analog', gpio: 5, adcChannel: 5, desc: 'PA5 · 12-bit ADC_IN5 / SPI1 SCK (3.3V-ONLY).' },
    { id: 'PA6', silk: 'A6', cat: 'pwm', gpio: 6, desc: 'PA6 · ADC_IN6 / TIM3_CH1 PWM / SPI1 MISO (3.3V-ONLY).' },
    { id: 'PA7', silk: 'A7', cat: 'pwm', gpio: 7, desc: 'PA7 · ADC_IN7 / TIM3_CH2 PWM / SPI1 MOSI (3.3V-ONLY).' },
    { id: 'PB0', silk: 'B0', cat: 'pwm', gpio: 16, desc: 'PB0 · ADC_IN8 / TIM3_CH3 PWM (3.3V-ONLY).' },
    { id: 'PB1', silk: 'B1', cat: 'pwm', gpio: 17, desc: 'PB1 · ADC_IN9 / TIM3_CH4 PWM (3.3V-ONLY).' },
    { id: 'PB10', silk: 'B10', cat: 'comms', gpio: 26, ft: true, desc: 'PB10 · 5V-Tolerant (FT) · I2C2 SCL / USART3 TX.' },
    { id: 'PB11', silk: 'B11', cat: 'comms', gpio: 27, ft: true, desc: 'PB11 · 5V-Tolerant (FT) · I2C2 SDA / USART3 RX.' },
    { id: 'NRST', silk: 'RST', cat: 'control', fixedV: 3.3, desc: 'Active-LOW Hardware Reset (NRST).' },
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V Power Rail.' },
    { id: 'GND1', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground Reference (0V).' },
    { id: 'GND2', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground Reference (0V).' },
  ];

  // Bottom Row (20 pins, Left -> Right with USB on Left — rich in 5V-Tolerant FT pins!)
  const botDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    ft?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: 'PB12', silk: 'B12', cat: 'digital', gpio: 28, ft: true, desc: 'PB12 · 5V-Tolerant (FT) · SPI2 NSS.' },
    { id: 'PB13', silk: 'B13', cat: 'comms', gpio: 29, ft: true, desc: 'PB13 · 5V-Tolerant (FT) · SPI2 SCK.' },
    { id: 'PB14', silk: 'B14', cat: 'comms', gpio: 30, ft: true, desc: 'PB14 · 5V-Tolerant (FT) · SPI2 MISO.' },
    { id: 'PB15', silk: 'B15', cat: 'comms', gpio: 31, ft: true, desc: 'PB15 · 5V-Tolerant (FT) · SPI2 MOSI.' },
    { id: 'PA8', silk: 'A8', cat: 'pwm', gpio: 8, ft: true, desc: 'PA8 · 5V-Tolerant (FT) · TIM1_CH1 Hardware PWM / MCO.' },
    { id: 'PA9', silk: 'A9', cat: 'comms', gpio: 9, ft: true, desc: 'PA9 · 5V-Tolerant (FT) · USART1 TX / TIM1_CH2 PWM.' },
    { id: 'PA10', silk: 'A10', cat: 'comms', gpio: 10, ft: true, desc: 'PA10 · 5V-Tolerant (FT) · USART1 RX / TIM1_CH3 PWM.' },
    { id: 'PA11', silk: 'A11', cat: 'comms', gpio: 11, ft: true, desc: 'PA11 · 5V-Tolerant (FT) · USB D- / CAN RX / TIM1_CH4.' },
    { id: 'PA12', silk: 'A12', cat: 'comms', gpio: 12, ft: true, desc: 'PA12 · 5V-Tolerant (FT) · USB D+ / CAN TX.' },
    { id: 'PA15', silk: 'A15', cat: 'digital', gpio: 15, ft: true, desc: 'PA15 · 5V-Tolerant (FT) · JTAG JTDI / TIM2_CH1.' },
    { id: 'PB3', silk: 'B3', cat: 'digital', gpio: 19, ft: true, desc: 'PB3 · 5V-Tolerant (FT) · SPI1 SCK alt / SWO.' },
    { id: 'PB4', silk: 'B4', cat: 'digital', gpio: 20, ft: true, desc: 'PB4 · 5V-Tolerant (FT) · TIM3_CH1 alt.' },
    { id: 'PB5', silk: 'B5', cat: 'digital', gpio: 21, ft: true, desc: 'PB5 · 5V-Tolerant (FT) · I2C1 SMBA / SPI1 MOSI alt.' },
    { id: 'PB6', silk: 'B6', cat: 'pwm', gpio: 22, ft: true, desc: 'PB6 · 5V-Tolerant (FT) · I2C1 SCL / TIM4_CH1 PWM.' },
    { id: 'PB7', silk: 'B7', cat: 'pwm', gpio: 23, ft: true, desc: 'PB7 · 5V-Tolerant (FT) · I2C1 SDA / TIM4_CH2 PWM.' },
    { id: 'PB8', silk: 'B8', cat: 'pwm', gpio: 24, ft: true, desc: 'PB8 · 5V-Tolerant (FT) · CAN RX / TIM4_CH3 PWM.' },
    { id: 'PB9', silk: 'B9', cat: 'pwm', gpio: 25, ft: true, desc: 'PB9 · 5V-Tolerant (FT) · CAN TX / TIM4_CH4 PWM.' },
    { id: '5V', silk: '5V', cat: 'power', fixedV: 5.0, desc: '5V USB VBUS Rail. Safe ONLY on FT (5V-Tolerant) digital pins — NEVER wire 5V to PA0–PA7 analog pins!' },
    { id: 'GND3', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground Reference (0V).' },
    { id: '3V3_2', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V Output.' },
  ];

  const pins: ComponentPinSpec[] = [];
  topDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.ft ? `${d.id} (5V-FT)` : d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, topZ, W, D),
      headerGroup: d.cat === 'analog' ? 'analog' : d.cat === 'power' || d.cat === 'ground' ? 'power' : 'digital-high',
      gpioNum: d.gpio,
      adcChannel: d.adcChannel,
      fiveVoltTolerant: d.ft,
      maxCurrentMa: d.maxMa,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });

  botDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.ft ? `${d.id} (5V-FT)` : d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, botZ, W, D),
      headerGroup: 'digital-low',
      gpioNum: d.gpio,
      fiveVoltTolerant: d.ft,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });

  return pins;
}

export const STM32_BOARD_CATALOG: Record<Stm32BoardType, Stm32BoardMeta> = {
  'stm32-blue-pill': {
    id: 'stm32-blue-pill',
    family: 'stm32',
    name: 'STM32F103C8T6 "Blue Pill"',
    shortName: 'STM32 BLUE PILL',
    mcu: 'STM32F103C8T6 (Cortex-M3)',
    arch: 'Arm Cortex-M3',
    clockLabel: '72 MHz',
    clockHz: 72_000_000,
    logicVoltage: 3.3,
    adcBits: 12,
    flashBytes: 65_536,
    sramLabel: '20 KB SRAM',
    badge: '72 MHz · CORTEX-M3 · FT 5V',
    paletteTagline: '72 MHz Cortex-M3 · PA/PB/PC Ports · BOOT0/1 · Active-LOW PC13 (3mA)',
    pcbColor: '#0E4DA4',
    widthMm: 53.3,
    depthMm: 22.9,
    thicknessMm: 1.5,
    usbKind: 'micro-usb',
    usbZMm: 11.45,
    onboardLedPinId: 'PC13',
    onboardLedActiveLow: true,
    hasBootJumpers: true,
    hasUserKeyButton: false,
    defaultWatchedPins: ['PC13', 'PA8', 'PB6', 'PA0'],
    pins: buildPillPins(53.3, 22.9, 2.5, 1.8, 21.1),
    headerBlocks: [
      { count: 20, startXMm: 2.5, zMm: 1.8 },
      { count: 20, startXMm: 2.5, zMm: 21.1 },
    ],
    starterSketch: `// STM32F103C8T6 "Blue Pill" — 72 MHz Arm Cortex-M3 (3.3V + Selective 5V-FT Pins)
// PC13 onboard LED is ACTIVE-LOW (LOW = ON) & limited to 3 mA!
// PA8 / PB6 are 5V-Tolerant (FT) Hardware Timer PWM outputs; PA0 is 12-bit ADC (3.3V-ONLY!)

void setup() {
  Serial.begin(115200);
  pinMode(PC13, OUTPUT);   // Active-LOW onboard LED (3 mA max!)
  pinMode(PA8, OUTPUT);    // TIM1_CH1 Hardware PWM (5V-Tolerant FT pin)
  pinMode(PB6, OUTPUT);    // TIM4_CH1 Hardware PWM (5V-Tolerant FT pin)
  Serial.println("STM32F103C8T6 Blue Pill @ 72 MHz Ready!");
}

int step = 0;

void loop() {
  // Active-LOW PC13 blink (LOW turns LED ON!)
  HAL_GPIO_TogglePin(GPIOC, GPIO_PIN_13);

  int adc0 = analogRead(PA0);          // 12-bit SAR ADC (0..4095 over 0..3.3V)
  int pwm = (step * 42) % 256;
  analogWrite(PA8, pwm);               // TIM1_CH1 PWM
  analogWrite(PB6, 255 - pwm);         // TIM4_CH1 inverted PWM

  Serial.print("PA0(12b)=");
  Serial.print(adc0);
  Serial.print(" | TIM1_PA8=");
  Serial.println(pwm);

  step++;
  HAL_Delay(450);
}
`,
  },

  'stm32-black-pill': {
    id: 'stm32-black-pill',
    family: 'stm32',
    name: 'STM32F411CEU6 "Black Pill"',
    shortName: 'STM32 BLACK PILL',
    mcu: 'STM32F411CEU6 (Cortex-M4F)',
    arch: 'Arm Cortex-M4F (FPU)',
    clockLabel: '100 MHz',
    clockHz: 100_000_000,
    logicVoltage: 3.3,
    adcBits: 12,
    flashBytes: 524_288,
    sramLabel: '128 KB SRAM',
    badge: '100 MHz · CORTEX-M4F · USB-C',
    paletteTagline: '100 MHz Cortex-M4 + FPU · 512KB Flash · USB-C · KEY(PA0) · Active-LOW PC13',
    pcbColor: '#161B22',
    widthMm: 52.8,
    depthMm: 20.8,
    thicknessMm: 1.5,
    usbKind: 'usb-c',
    usbZMm: 10.4,
    onboardLedPinId: 'PC13',
    onboardLedActiveLow: true,
    hasBootJumpers: false,
    hasUserKeyButton: true,
    defaultWatchedPins: ['PC13', 'PA8', 'PB6', 'PA0'],
    pins: buildPillPins(52.8, 20.8, 2.25, 1.65, 19.15),
    headerBlocks: [
      { count: 20, startXMm: 2.25, zMm: 1.65 },
      { count: 20, startXMm: 2.25, zMm: 19.15 },
    ],
    starterSketch: `// STM32F411CEU6 "Black Pill" — 100 MHz Arm Cortex-M4F (USB-C + FPU)
// PC13 onboard blue LED is ACTIVE-LOW (3 mA max!)
// Onboard KEY button is wired to PA0 (Active-LOW with INPUT_PULLUP)

void setup() {
  Serial.begin(115200);
  pinMode(PC13, OUTPUT);        // Active-LOW onboard blue LED (3 mA max)
  pinMode(PA0, INPUT_PULLUP);   // Onboard KEY pushbutton (click in 3D!)
  pinMode(PA8, OUTPUT);         // TIM1_CH1 5V-Tolerant (FT) PWM
  pinMode(PB6, OUTPUT);         // TIM4_CH1 5V-Tolerant (FT) PWM
  Serial.println("STM32F411CEU6 Black Pill @ 100 MHz (Cortex-M4F) Online!");
}

int phase = 0;

void loop() {
  int keyDown = (digitalRead(PA0) == LOW);
  digitalWrite(PC13, (phase % 2 == 0 || keyDown) ? LOW : HIGH); // Active-LOW!

  int duty = keyDown ? 245 : ((phase * 50) % 256);
  analogWrite(PA8, duty);
  analogWrite(PB6, 255 - duty);

  Serial.print("F411 KEY(PA0)=");
  Serial.print(keyDown ? "PRESSED" : "OPEN");
  Serial.print(" | PA8_PWM=");
  Serial.println(duty);

  phase++;
  delay(400);
}
`,
  },
};

export const STM32_BOARD_LIST: Stm32BoardMeta[] = [
  STM32_BOARD_CATALOG['stm32-blue-pill'],
  STM32_BOARD_CATALOG['stm32-black-pill'],
];

export function isStm32Board(
  boardType: string | null | undefined,
): boardType is Stm32BoardType {
  return Boolean(boardType && boardType in STM32_BOARD_CATALOG);
}
