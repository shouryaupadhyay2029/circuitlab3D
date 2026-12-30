import type { ComponentPinSpec } from '../types';
import { UNO_SCALE } from './arduinoUno';
import type { BoardHeaderBlock } from './arduinoFamily';

export type RaspberryPiBoardType =
  | 'raspberry-pi-pico'
  | 'raspberry-pi-5'
  | 'raspberry-pi-4b'
  | 'raspberry-pi-zero-2w';

export interface RaspberryPiBoardMeta {
  id: RaspberryPiBoardType;
  family: 'raspberry-pi';
  name: string;
  shortName: string;
  mcu: string;
  arch: 'Cortex-M0+ (RP2040)' | 'Quad Cortex-A76' | 'Quad Cortex-A72' | 'Quad Cortex-A53';
  runtimeKind: 'micropython' | 'python-linux';
  clockLabel: string;
  logicVoltage: 3.3;
  hasAdc: boolean;
  adcBits: 0 | 12;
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
  defaultWatchedPins: string[];
  pins: ComponentPinSpec[];
  headerBlocks: BoardHeaderBlock[];
  starterSketch: string;
}

const PITCH = 2.54;
const PICO_SOCKET_Y = 0.54;
const PI_SBC_SOCKET_Y = 0.62;

function toLocal(
  xMm: number,
  zMm: number,
  wMm: number,
  dMm: number,
  socketY: number,
): [number, number, number] {
  return [(xMm - wMm / 2) * UNO_SCALE, socketY, (zMm - dMm / 2) * UNO_SCALE];
}

// ==================== 1. RASPBERRY PI PICO / PICO W (40-Pin RP2040) ====================
function buildPicoPins(): ComponentPinSpec[] {
  const W = 51.0;
  const D = 21.0;
  const startX = 1.4;
  const topZ = 1.6;
  const botZ = 19.4;

  // Pins 40 -> 21 (top row, left -> right with Micro-USB on left)
  const topDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcChannel?: number;
    fixedV?: number;
    desc: string;
  }> = [
    { id: 'VBUS', silk: 'VBUS', cat: 'power', fixedV: 5.0, desc: 'Pin 40 · USB 5V power output. WARNING: Never wire 5V directly to 3.3V GP pins!' },
    { id: 'VSYS', silk: 'VSYS', cat: 'power', fixedV: 5.0, desc: 'Pin 39 · Main buck-boost input (1.8V–5.5V DC).' },
    { id: 'GND1', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Pin 38 · Ground reference (0V).' },
    { id: '3V3_EN', silk: '3VEN', cat: 'control', fixedV: 3.3, desc: 'Pin 37 · Pull LOW to disable onboard 3.3V buck-boost regulator.' },
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Pin 36 · Regulated 3.3V output (up to 300mA).' },
    { id: 'ADC_VREF', silk: 'VREF', cat: 'power', fixedV: 3.3, desc: 'Pin 35 · Precision 3.3V analog reference for 12-bit SAR ADC.' },
    { id: 'GP28', silk: 'GP28', cat: 'analog', gpio: 28, adcChannel: 2, desc: 'Pin 34 · GP28 / ADC2 (12-bit read_u16) / Hardware PWM.' },
    { id: 'GND2', silk: 'AGND', cat: 'ground', fixedV: 0, desc: 'Pin 33 · Analog Ground reference (0V).' },
    { id: 'GP27', silk: 'GP27', cat: 'analog', gpio: 27, adcChannel: 1, desc: 'Pin 32 · GP27 / ADC1 (12-bit read_u16) / I2C1 SCL / PWM.' },
    { id: 'GP26', silk: 'GP26', cat: 'analog', gpio: 26, adcChannel: 0, desc: 'Pin 31 · GP26 / ADC0 (12-bit read_u16) / I2C1 SDA / PWM.' },
    { id: 'RUN', silk: 'RUN', cat: 'control', fixedV: 3.3, desc: 'Pin 30 · Active-LOW hardware reset.' },
    { id: 'GP22', silk: 'GP22', cat: 'pwm', gpio: 22, desc: 'Pin 29 · GP22 / Hardware PWM / PIO.' },
    { id: 'GND3', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Pin 28 · Ground reference (0V).' },
    { id: 'GP21', silk: 'GP21', cat: 'comms', gpio: 21, desc: 'Pin 27 · GP21 / I2C0 SCL / PWM / PIO.' },
    { id: 'GP20', silk: 'GP20', cat: 'comms', gpio: 20, desc: 'Pin 26 · GP20 / I2C0 SDA / PWM / PIO.' },
    { id: 'GP19', silk: 'GP19', cat: 'comms', gpio: 19, desc: 'Pin 25 · GP19 / SPI0 TX / PWM / PIO.' },
    { id: 'GP18', silk: 'GP18', cat: 'comms', gpio: 18, desc: 'Pin 24 · GP18 / SPI0 SCK / PWM / PIO.' },
    { id: 'GND4', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Pin 23 · Ground reference (0V).' },
    { id: 'GP17', silk: 'GP17', cat: 'comms', gpio: 17, desc: 'Pin 22 · GP17 / SPI0 CSn / UART0 RX / PWM.' },
    { id: 'GP16', silk: 'GP16', cat: 'comms', gpio: 16, desc: 'Pin 21 · GP16 / SPI0 RX / UART0 TX / PWM.' },
  ];

  // Pins 1 -> 20 (bottom row, left -> right)
  const botDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    fixedV?: number;
    desc: string;
  }> = [
    { id: 'GP0', silk: 'GP0', cat: 'comms', gpio: 0, desc: 'Pin 1 · GP0 / UART0 TX / I2C0 SDA / PWM.' },
    { id: 'GP1', silk: 'GP1', cat: 'comms', gpio: 1, desc: 'Pin 2 · GP1 / UART0 RX / I2C0 SCL / PWM.' },
    { id: 'GND5', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Pin 3 · Ground reference (0V).' },
    { id: 'GP2', silk: 'GP2', cat: 'pwm', gpio: 2, desc: 'Pin 4 · GP2 / SPI0 SCK / I2C1 SDA / PWM.' },
    { id: 'GP3', silk: 'GP3', cat: 'pwm', gpio: 3, desc: 'Pin 5 · GP3 / SPI0 TX / I2C1 SCL / PWM.' },
    { id: 'GP4', silk: 'GP4', cat: 'pwm', gpio: 4, desc: 'Pin 6 · GP4 / UART1 TX / I2C0 SDA / PWM.' },
    { id: 'GP5', silk: 'GP5', cat: 'pwm', gpio: 5, desc: 'Pin 7 · GP5 / UART1 RX / I2C0 SCL / PWM.' },
    { id: 'GND6', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Pin 8 · Ground reference (0V).' },
    { id: 'GP6', silk: 'GP6', cat: 'pwm', gpio: 6, desc: 'Pin 9 · GP6 / Hardware PWM / PIO.' },
    { id: 'GP7', silk: 'GP7', cat: 'pwm', gpio: 7, desc: 'Pin 10 · GP7 / Hardware PWM / PIO.' },
    { id: 'GP8', silk: 'GP8', cat: 'pwm', gpio: 8, desc: 'Pin 11 · GP8 / UART1 TX / PWM.' },
    { id: 'GP9', silk: 'GP9', cat: 'pwm', gpio: 9, desc: 'Pin 12 · GP9 / UART1 RX / PWM.' },
    { id: 'GND7', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Pin 13 · Ground reference (0V).' },
    { id: 'GP10', silk: 'GP10', cat: 'pwm', gpio: 10, desc: 'Pin 14 · GP10 / SPI1 SCK / PWM.' },
    { id: 'GP11', silk: 'GP11', cat: 'pwm', gpio: 11, desc: 'Pin 15 · GP11 / SPI1 TX / PWM.' },
    { id: 'GP12', silk: 'GP12', cat: 'pwm', gpio: 12, desc: 'Pin 16 · GP12 / SPI1 RX / PWM.' },
    { id: 'GP13', silk: 'GP13', cat: 'pwm', gpio: 13, desc: 'Pin 17 · GP13 / SPI1 CSn / PWM.' },
    { id: 'GND8', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Pin 18 · Ground reference (0V).' },
    { id: 'GP14', silk: 'GP14', cat: 'pwm', gpio: 14, desc: 'Pin 19 · GP14 / Clean GPIO / PWM.' },
    { id: 'GP15', silk: 'GP15', cat: 'pwm', gpio: 15, desc: 'Pin 20 · GP15 / Clean GPIO / Hardware PWM.' },
  ];

  const pins: ComponentPinSpec[] = [];
  topDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, topZ, W, D, PICO_SOCKET_Y),
      headerGroup: d.cat === 'analog' ? 'analog' : d.cat === 'power' || d.cat === 'ground' ? 'power' : 'digital-high',
      gpioNum: d.gpio,
      adcChannel: d.adcChannel,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  botDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, botZ, W, D, PICO_SOCKET_Y),
      headerGroup: 'digital-low',
      gpioNum: d.gpio,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  return pins;
}

// ==================== STANDARD 40-PIN RASPBERRY PI LINUX SBC HEADER (PI 5, PI 4B, ZERO 2 W) ====================
function buildLinuxPi40Pins(
  W: number,
  D: number,
  startX: number,
  outerZ: number,
  innerZ: number,
): ComponentPinSpec[] {
  // Even row (outer edge: Pins 2, 4, 6, ..., 40)
  const evenRow: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '5V_1', silk: '5V', cat: 'power', fixedV: 5.0, desc: 'Physical Pin 2 · 5V Power Rail (WARNING: NEVER wire 5V to 3.3V GPIO!)' },
    { id: '5V_2', silk: '5V', cat: 'power', fixedV: 5.0, desc: 'Physical Pin 4 · 5V Power Rail.' },
    { id: 'GND4', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 6 · Ground (0V).' },
    { id: 'GPIO14', silk: 'TX14', cat: 'comms', gpio: 14, desc: 'Physical Pin 8 · BCM GPIO14 (UART0 TXD, 3.3V).' },
    { id: 'GPIO15', silk: 'RX15', cat: 'comms', gpio: 15, desc: 'Physical Pin 10 · BCM GPIO15 (UART0 RXD, 3.3V).' },
    { id: 'GPIO18', silk: 'G18', cat: 'pwm', gpio: 18, desc: 'Physical Pin 12 · BCM GPIO18 (Hardware PWM0, 3.3V).' },
    { id: 'GND5', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 14 · Ground (0V).' },
    { id: 'GPIO23', silk: 'G23', cat: 'digital', gpio: 23, desc: 'Physical Pin 16 · BCM GPIO23 (3.3V Digital GPIO).' },
    { id: 'GPIO24', silk: 'G24', cat: 'digital', gpio: 24, desc: 'Physical Pin 18 · BCM GPIO24 (3.3V Digital GPIO).' },
    { id: 'GND6', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 20 · Ground (0V).' },
    { id: 'GPIO25', silk: 'G25', cat: 'digital', gpio: 25, desc: 'Physical Pin 22 · BCM GPIO25 (3.3V Digital GPIO).' },
    { id: 'GPIO8', silk: 'CE0', cat: 'comms', gpio: 8, desc: 'Physical Pin 24 · BCM GPIO8 (SPI0 CE0).' },
    { id: 'GPIO7', silk: 'CE1', cat: 'comms', gpio: 7, desc: 'Physical Pin 26 · BCM GPIO7 (SPI0 CE1).' },
    { id: 'ID_SC', silk: 'IDSC', cat: 'control', fixedV: 3.3, desc: 'Physical Pin 28 · HAT EEPROM ID_SC.' },
    { id: 'GND7', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 30 · Ground (0V).' },
    { id: 'GPIO12', silk: 'G12', cat: 'pwm', gpio: 12, desc: 'Physical Pin 32 · BCM GPIO12 (Hardware PWM0).' },
    { id: 'GND8', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 34 · Ground (0V).' },
    { id: 'GPIO16', silk: 'G16', cat: 'digital', gpio: 16, desc: 'Physical Pin 36 · BCM GPIO16 (3.3V Digital GPIO).' },
    { id: 'GPIO20', silk: 'G20', cat: 'comms', gpio: 20, desc: 'Physical Pin 38 · BCM GPIO20 (SPI1 MOSI).' },
    { id: 'GPIO21', silk: 'G21', cat: 'comms', gpio: 21, desc: 'Physical Pin 40 · BCM GPIO21 (SPI1 SCLK).' },
  ];

  // Odd row (inner row: Pins 1, 3, 5, ..., 39)
  const oddRow: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Physical Pin 1 · Regulated 3.3V Power.' },
    { id: 'GPIO2', silk: 'SDA', cat: 'comms', gpio: 2, desc: 'Physical Pin 3 · BCM GPIO2 (I2C1 SDA, 1.8kΩ pull-up to 3.3V).' },
    { id: 'GPIO3', silk: 'SCL', cat: 'comms', gpio: 3, desc: 'Physical Pin 5 · BCM GPIO3 (I2C1 SCL, 1.8kΩ pull-up to 3.3V).' },
    { id: 'GPIO4', silk: 'G4', cat: 'digital', gpio: 4, desc: 'Physical Pin 7 · BCM GPIO4 (GPCLK0 / 1-Wire).' },
    { id: 'GND1', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 9 · Ground (0V).' },
    { id: 'GPIO17', silk: 'G17', cat: 'digital', gpio: 17, desc: 'Physical Pin 11 · BCM GPIO17 (Clean 3.3V GPIO — classic LED pin!).' },
    { id: 'GPIO27', silk: 'G27', cat: 'digital', gpio: 27, desc: 'Physical Pin 13 · BCM GPIO27 (Clean 3.3V GPIO — great for buttons!).' },
    { id: 'GPIO22', silk: 'G22', cat: 'digital', gpio: 22, desc: 'Physical Pin 15 · BCM GPIO22 (Clean 3.3V GPIO).' },
    { id: '3V3_2', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Physical Pin 17 · Regulated 3.3V Power.' },
    { id: 'GPIO10', silk: 'MOSI', cat: 'comms', gpio: 10, desc: 'Physical Pin 19 · BCM GPIO10 (SPI0 MOSI).' },
    { id: 'GPIO9', silk: 'MISO', cat: 'comms', gpio: 9, desc: 'Physical Pin 21 · BCM GPIO9 (SPI0 MISO).' },
    { id: 'GPIO11', silk: 'SCLK', cat: 'comms', gpio: 11, desc: 'Physical Pin 23 · BCM GPIO11 (SPI0 SCLK).' },
    { id: 'GND2', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 25 · Ground (0V).' },
    { id: 'ID_SD', silk: 'IDSD', cat: 'control', fixedV: 3.3, desc: 'Physical Pin 27 · HAT EEPROM ID_SD.' },
    { id: 'GPIO5', silk: 'G5', cat: 'digital', gpio: 5, desc: 'Physical Pin 29 · BCM GPIO5 (3.3V GPIO).' },
    { id: 'GPIO6', silk: 'G6', cat: 'digital', gpio: 6, desc: 'Physical Pin 31 · BCM GPIO6 (3.3V GPIO).' },
    { id: 'GPIO13', silk: 'G13', cat: 'pwm', gpio: 13, desc: 'Physical Pin 33 · BCM GPIO13 (Hardware PWM1).' },
    { id: 'GPIO19', silk: 'G19', cat: 'pwm', gpio: 19, desc: 'Physical Pin 35 · BCM GPIO19 (Hardware PWM1).' },
    { id: 'GPIO26', silk: 'G26', cat: 'digital', gpio: 26, desc: 'Physical Pin 37 · BCM GPIO26 (3.3V GPIO).' },
    { id: 'GND3', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Physical Pin 39 · Ground (0V).' },
  ];

  const pins: ComponentPinSpec[] = [];
  evenRow.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, outerZ, W, D, PI_SBC_SOCKET_Y),
      headerGroup: 'digital-high',
      gpioNum: d.gpio,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  oddRow.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, innerZ, W, D, PI_SBC_SOCKET_Y),
      headerGroup: 'digital-low',
      gpioNum: d.gpio,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  return pins;
}

export const RASPBERRY_PI_BOARD_CATALOG: Record<RaspberryPiBoardType, RaspberryPiBoardMeta> = {
  'raspberry-pi-pico': {
    id: 'raspberry-pi-pico',
    family: 'raspberry-pi',
    name: 'Raspberry Pi Pico / Pico W (RP2040)',
    shortName: 'PI PICO (RP2040)',
    mcu: 'RP2040 Dual Cortex-M0+',
    arch: 'Cortex-M0+ (RP2040)',
    runtimeKind: 'micropython',
    clockLabel: '133 MHz',
    logicVoltage: 3.3,
    hasAdc: true,
    adcBits: 12,
    flashBytes: 2_097_152,
    sramLabel: '264 KB SRAM',
    badge: 'MICROPYTHON · 3.3V · PIO',
    paletteTagline: '133 MHz Dual-Core · MicroPython · 16 PWM · 3× 12-bit ADC (GP26–28)',
    pcbColor: '#0B7242',
    widthMm: 51.0,
    depthMm: 21.0,
    thicknessMm: 1.4,
    usbKind: 'micro-usb',
    usbZMm: 10.5,
    onboardLedPinId: 'GP25',
    defaultWatchedPins: ['GP15', 'GP14', 'GP26', 'GP0'],
    pins: buildPicoPins(),
    headerBlocks: [
      { count: 20, startXMm: 1.4, zMm: 1.6 },
      { count: 20, startXMm: 1.4, zMm: 19.4 },
    ],
    starterSketch: `# Raspberry Pi Pico / Pico W — MicroPython (RP2040 @ 133 MHz, 3.3V)
# Real MicroPython API: machine.Pin, PWM (16-bit duty_u16), ADC (read_u16 on GP26..28)

from machine import Pin, PWM, ADC
import time

led = Pin("LED", Pin.OUT)     # Onboard green LED (GP25 / Pico W CYW43 LED)
pwm = PWM(Pin(15))            # Hardware PWM on GP15 (Physical Pin 20)
pwm.freq(1000)
adc0 = ADC(26)                # 12-bit ADC0 on GP26 (scaled 0..65535)

step = 0
print("Raspberry Pi Pico (RP2040 MicroPython) Boot OK!")

while True:
    raw = adc0.read_u16()
    duty = (step * 12000) % 65536
    led.toggle()
    pwm.duty_u16(duty)
    print("ADC0(GP26)=", raw, " PWM15_u16=", duty)
    step = step + 1
    time.sleep(0.45)
`,
  },

  'raspberry-pi-5': {
    id: 'raspberry-pi-5',
    family: 'raspberry-pi',
    name: 'Raspberry Pi 5 (40-Pin Linux GPIO)',
    shortName: 'RASPBERRY PI 5',
    mcu: 'BCM2712 + RP1 I/O Chip',
    arch: 'Quad Cortex-A76',
    runtimeKind: 'python-linux',
    clockLabel: '2.4 GHz',
    logicVoltage: 3.3,
    hasAdc: false,
    adcBits: 0,
    flashBytes: 8_388_608,
    sramLabel: '8 GB LPDDR4X',
    badge: 'PYTHON · 40-PIN · 3.3V',
    paletteTagline: '2.4 GHz Quad A76 · RP1 I/O · Python gpiozero · STRICT 3.3V (No ADC)',
    pcbColor: '#0A683B',
    widthMm: 85.0,
    depthMm: 56.0,
    thicknessMm: 1.6,
    usbKind: 'usb-c',
    usbZMm: 53.2,
    onboardLedPinId: 'GPIO17',
    defaultWatchedPins: ['GPIO17', 'GPIO18', 'GPIO27', 'GPIO2'],
    pins: buildLinuxPi40Pins(85.0, 56.0, 7.6, 2.5, 5.04),
    headerBlocks: [
      { count: 20, startXMm: 7.6, zMm: 2.5 },
      { count: 20, startXMm: 7.6, zMm: 5.04 },
    ],
    starterSketch: `# Raspberry Pi 5 (BCM2712 + RP1) — Python 3 + gpiozero
# BCM numbering: GPIO17 = Physical Pin 11, GPIO18 = Pin 12 (Hardware PWM0)
# NOTE: Strict 3.3V GPIO ONLY — Raspberry Pi 5 has NO built-in ADC!

from gpiozero import LED, PWMLED, Button
from time import sleep

status_led = LED(17)          # Physical Pin 11 (BCM GPIO17)
pwm_out = PWMLED(18)          # Physical Pin 12 (BCM GPIO18 Hardware PWM0)
btn = Button(27, pull_up=True) # Physical Pin 13 (BCM GPIO27)

beat = 0
print("Raspberry Pi 5 (Debian Linux · RP1 GPIO) Online!")

while True:
    status_led.toggle()
    level = ((beat % 4) + 1) * 0.25
    pwm_out.value = level
    print("Pi 5 GPIO17 toggle | PWM18=", level, " BTN27=", btn.is_pressed)
    beat = beat + 1
    sleep(0.5)
`,
  },

  'raspberry-pi-4b': {
    id: 'raspberry-pi-4b',
    family: 'raspberry-pi',
    name: 'Raspberry Pi 4 Model B',
    shortName: 'RASPBERRY PI 4B',
    mcu: 'BCM2711 Quad Cortex-A72',
    arch: 'Quad Cortex-A72',
    runtimeKind: 'python-linux',
    clockLabel: '1.8 GHz',
    logicVoltage: 3.3,
    hasAdc: false,
    adcBits: 0,
    flashBytes: 4_194_304,
    sramLabel: '4 GB LPDDR4',
    badge: 'PYTHON · 40-PIN · 3.3V',
    paletteTagline: '1.8 GHz Quad A72 · 40-Pin BCM GPIO · Python gpiozero · 5V/3A USB-C',
    pcbColor: '#0A6E3F',
    widthMm: 85.0,
    depthMm: 56.0,
    thicknessMm: 1.6,
    usbKind: 'usb-c',
    usbZMm: 53.2,
    onboardLedPinId: 'GPIO17',
    defaultWatchedPins: ['GPIO17', 'GPIO18', 'GPIO27', 'GPIO4'],
    pins: buildLinuxPi40Pins(85.0, 56.0, 7.6, 2.5, 5.04),
    headerBlocks: [
      { count: 20, startXMm: 7.6, zMm: 2.5 },
      { count: 20, startXMm: 7.6, zMm: 5.04 },
    ],
    starterSketch: `# Raspberry Pi 4 Model B (BCM2711 @ 1.8 GHz) — Python gpiozero
# Identical 40-pin BCM header to Pi 5 · Strict 3.3V logic (No built-in ADC)

from gpiozero import LED, PWMLED
from time import sleep

led = LED(17)       # Physical Pin 11 (BCM GPIO17)
dim = PWMLED(18)    # Physical Pin 12 (BCM GPIO18 PWM0)

cycle = 0
print("Raspberry Pi 4B (BCM2711 Python GPIO) Ready!")

while True:
    led.on()
    dim.value = 0.85
    print("[Pi 4B] Cycle #", cycle, " GPIO17=HIGH PWM18=85%")
    sleep(0.45)
    led.off()
    dim.value = 0.2
    cycle = cycle + 1
    sleep(0.45)
`,
  },

  'raspberry-pi-zero-2w': {
    id: 'raspberry-pi-zero-2w',
    family: 'raspberry-pi',
    name: 'Raspberry Pi Zero 2 W',
    shortName: 'PI ZERO 2 W',
    mcu: 'RP3A0 Quad Cortex-A53',
    arch: 'Quad Cortex-A53',
    runtimeKind: 'python-linux',
    clockLabel: '1.0 GHz',
    logicVoltage: 3.3,
    hasAdc: false,
    adcBits: 0,
    flashBytes: 2_097_152,
    sramLabel: '512 MB SDRAM',
    badge: 'SLIM LINUX · WIFI · 40-PIN',
    paletteTagline: '65×30 mm Ultra-Slim · Quad A53 · Wi-Fi + BLE · 40-Pin Python GPIO',
    pcbColor: '#0D7845',
    widthMm: 65.0,
    depthMm: 30.0,
    thicknessMm: 1.5,
    usbKind: 'micro-usb',
    usbZMm: 27.6,
    onboardLedPinId: 'GPIO17',
    defaultWatchedPins: ['GPIO17', 'GPIO18', 'GPIO27', 'GPIO2'],
    pins: buildLinuxPi40Pins(65.0, 30.0, 8.2, 2.3, 4.84),
    headerBlocks: [
      { count: 20, startXMm: 8.2, zMm: 2.3 },
      { count: 20, startXMm: 8.2, zMm: 4.84 },
    ],
    starterSketch: `# Raspberry Pi Zero 2 W (RP3A0 Quad A53 · 65x30 mm Slim Linux SBC)
# Same 40-pin BCM GPIO pinout as Pi 4 / Pi 5 · 3.3V Logic ONLY!

from gpiozero import LED, PWMLED
from time import sleep

led = LED(17)      # Physical Pin 11 (BCM GPIO17)
pwm = PWMLED(18)   # Physical Pin 12 (BCM GPIO18)

tick = 0
print("Raspberry Pi Zero 2 W (Wi-Fi + 40-Pin Python) Online!")

while True:
    led.toggle()
    pwm.value = 0.75 if (tick % 2 == 0) else 0.15
    print("[Zero 2 W] Heartbeat #", tick)
    tick = tick + 1
    sleep(0.5)
`,
  },
};

export const RASPBERRY_PI_BOARD_LIST: RaspberryPiBoardMeta[] = [
  RASPBERRY_PI_BOARD_CATALOG['raspberry-pi-pico'],
  RASPBERRY_PI_BOARD_CATALOG['raspberry-pi-5'],
  RASPBERRY_PI_BOARD_CATALOG['raspberry-pi-4b'],
  RASPBERRY_PI_BOARD_CATALOG['raspberry-pi-zero-2w'],
];

export function isRaspberryPiBoard(
  boardType: string | null | undefined,
): boardType is RaspberryPiBoardType {
  return Boolean(boardType && boardType in RASPBERRY_PI_BOARD_CATALOG);
}
