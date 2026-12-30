import type { ComponentPinSpec } from '../types';
import { UNO_SCALE } from './arduinoUno';
import type { BoardHeaderBlock } from './arduinoFamily';

export type Esp32BoardType =
  | 'esp32-devkit-v1'
  | 'esp32-s3-devkitc'
  | 'esp32-c3-supermini'
  | 'esp32-c6-devkitc'
  | 'esp32-cam';

export interface Esp32BoardMeta {
  id: Esp32BoardType;
  family: 'esp32';
  name: string;
  shortName: string;
  mcu: string;
  arch: 'Xtensa LX6' | 'Xtensa LX7' | 'RISC-V';
  clockLabel: string;
  logicVoltage: 3.3;
  adcBits: 12;
  flashBytes: number;
  sramLabel: string;
  radioLabel: string;
  badge: string;
  paletteTagline: string;
  pcbColor: string;
  widthMm: number;
  depthMm: number;
  thicknessMm: number;
  usbKind: 'micro-usb' | 'dual-usb-c' | 'usb-c' | 'ftdi-header';
  usbZMm: number;
  onboardLedPinId: string;
  onboardLedActiveLow?: boolean;
  hasRgbNeoPixel?: boolean;
  rgbPinId?: string;
  hasAdc2WifiConflict?: boolean;
  defaultWatchedPins: string[];
  pins: ComponentPinSpec[];
  headerBlocks: BoardHeaderBlock[];
  starterSketch: string;
}

const PITCH = 2.54;
const ESP_SOCKET_Y = 0.54; // Slim breadboard-friendly DevKit pin height

function toLocal(xMm: number, zMm: number, wMm: number, dMm: number): [number, number, number] {
  return [(xMm - wMm / 2) * UNO_SCALE, ESP_SOCKET_Y, (zMm - dMm / 2) * UNO_SCALE];
}

// ==================== 1. ESP32-WROOM-32 DEVKIT V1 (30-Pin) ====================
function buildEsp32DevKitPins(): ComponentPinSpec[] {
  const W = 54.4;
  const D = 27.9;
  const startX = 6.2;
  const topZ = 2.4;
  const botZ = 25.5;

  const topDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcUnit?: 1 | 2;
    adcChannel?: number;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V output from AMS1117 (max ~600mA).' },
    { id: 'GND1', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: 'GPIO15', silk: 'D15', cat: 'pwm', gpio: 15, adcUnit: 2, strapping: true, desc: 'GPIO15 / HSPI_CS0 / ADC2_CH3 / Strapping pin (silences ROM boot log if LOW).' },
    { id: 'GPIO2', silk: 'D2', cat: 'pwm', gpio: 2, adcUnit: 2, strapping: true, desc: 'GPIO2 · Onboard Blue LED + ADC2_CH2 + Touch2 (must be LOW/floating for flash boot).' },
    { id: 'GPIO4', silk: 'D4', cat: 'pwm', gpio: 4, adcUnit: 2, desc: 'GPIO4 / ADC2_CH0 / Touch0 / LEDC PWM.' },
    { id: 'GPIO16', silk: 'RX2', cat: 'pwm', gpio: 16, desc: 'GPIO16 / UART2 RX / Safe general-purpose LEDC PWM output.' },
    { id: 'GPIO17', silk: 'TX2', cat: 'pwm', gpio: 17, desc: 'GPIO17 / UART2 TX / Safe general-purpose LEDC PWM output.' },
    { id: 'GPIO5', silk: 'D5', cat: 'pwm', gpio: 5, strapping: true, desc: 'GPIO5 / VSPI_CS0 / Strapping pin (outputs PWM pulse at boot).' },
    { id: 'GPIO18', silk: 'D18', cat: 'comms', gpio: 18, desc: 'GPIO18 / VSPI_SCK / LEDC PWM.' },
    { id: 'GPIO19', silk: 'D19', cat: 'comms', gpio: 19, desc: 'GPIO19 / VSPI_MISO / LEDC PWM.' },
    { id: 'GPIO21', silk: 'D21', cat: 'comms', gpio: 21, desc: 'GPIO21 · Default Hardware I²C SDA (3.3V).' },
    { id: 'GPIO3', silk: 'RX0', cat: 'comms', gpio: 3, desc: 'GPIO3 / UART0 RX (USB-Serial bridge).' },
    { id: 'GPIO1', silk: 'TX0', cat: 'comms', gpio: 1, desc: 'GPIO1 / UART0 TX (USB-Serial bridge).' },
    { id: 'GPIO22', silk: 'D22', cat: 'comms', gpio: 22, desc: 'GPIO22 · Default Hardware I²C SCL (3.3V).' },
    { id: 'GPIO23', silk: 'D23', cat: 'comms', gpio: 23, desc: 'GPIO23 / VSPI_MOSI / LEDC PWM.' },
  ];

  const botDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    inputOnly?: boolean;
    adcUnit?: 1 | 2;
    adcChannel?: number;
    dac?: 1 | 2;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: 'VIN', silk: 'VIN', cat: 'power', fixedV: 5.0, desc: '5V power input (USB VBUS). WARNING: Never wire 5V into any 3.3V GPIO!' },
    { id: 'GND2', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: 'GPIO13', silk: 'D13', cat: 'pwm', gpio: 13, adcUnit: 2, desc: 'GPIO13 / HSPI_MOSI / ADC2_CH4 / Touch4.' },
    { id: 'GPIO12', silk: 'D12', cat: 'pwm', gpio: 12, adcUnit: 2, strapping: true, desc: 'GPIO12 / MTDI Strapping Pin (WARNING: Boot fails if pulled HIGH during reset!).' },
    { id: 'GPIO14', silk: 'D14', cat: 'pwm', gpio: 14, adcUnit: 2, desc: 'GPIO14 / HSPI_SCK / ADC2_CH6 / Touch6.' },
    { id: 'GPIO27', silk: 'D27', cat: 'pwm', gpio: 27, adcUnit: 2, desc: 'GPIO27 / ADC2_CH7 / Touch7 / LEDC PWM.' },
    { id: 'GPIO26', silk: 'D26', cat: 'analog', gpio: 26, adcUnit: 2, dac: 2, desc: 'GPIO26 · True 8-bit Hardware DAC2 (dacWrite 0–3.3V) + ADC2_CH9.' },
    { id: 'GPIO25', silk: 'D25', cat: 'analog', gpio: 25, adcUnit: 2, dac: 1, desc: 'GPIO25 · True 8-bit Hardware DAC1 (dacWrite 0–3.3V) + ADC2_CH8.' },
    { id: 'GPIO33', silk: 'D33', cat: 'analog', gpio: 33, adcUnit: 1, adcChannel: 5, desc: 'GPIO33 · Wi-Fi-safe 12-bit ADC1_CH5 + Touch8 + GPIO.' },
    { id: 'GPIO32', silk: 'D32', cat: 'analog', gpio: 32, adcUnit: 1, adcChannel: 4, desc: 'GPIO32 · Wi-Fi-safe 12-bit ADC1_CH4 + Touch9 + GPIO.' },
    { id: 'GPIO35', silk: 'D35', cat: 'analog', gpio: 35, inputOnly: true, adcUnit: 1, adcChannel: 3, desc: 'GPIO35 · INPUT-ONLY 12-bit ADC1_CH7 (NO OUTPUT driver, NO internal pull-up/down!).' },
    { id: 'GPIO34', silk: 'D34', cat: 'analog', gpio: 34, inputOnly: true, adcUnit: 1, adcChannel: 2, desc: 'GPIO34 · INPUT-ONLY 12-bit ADC1_CH6 (NO OUTPUT driver, NO internal pull-up/down!).' },
    { id: 'GPIO39', silk: 'VN', cat: 'analog', gpio: 39, inputOnly: true, adcUnit: 1, adcChannel: 1, desc: 'GPIO39 (Sensor VN) · INPUT-ONLY 12-bit ADC1_CH3 (Wi-Fi safe).' },
    { id: 'GPIO36', silk: 'VP', cat: 'analog', gpio: 36, inputOnly: true, adcUnit: 1, adcChannel: 0, desc: 'GPIO36 (Sensor VP) · INPUT-ONLY 12-bit ADC1_CH0 (Wi-Fi safe).' },
    { id: 'EN', silk: 'EN', cat: 'control', fixedV: 3.3, desc: 'Chip Enable / Active-LOW Reset (pull to GND to reboot ESP32).' },
  ];

  const pins: ComponentPinSpec[] = [];
  topDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, topZ, W, D),
      headerGroup: d.cat === 'power' || d.cat === 'ground' ? 'power' : 'digital-high',
      gpioNum: d.gpio,
      adcUnit: d.adcUnit,
      adcChannel: d.adcChannel,
      strappingPin: d.strapping,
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
      position: toLocal(startX + i * PITCH, botZ, W, D),
      headerGroup: d.cat === 'analog' ? 'analog' : 'digital-low',
      gpioNum: d.gpio,
      inputOnly: d.inputOnly,
      adcUnit: d.adcUnit,
      adcChannel: d.adcChannel,
      dacChannel: d.dac,
      strappingPin: d.strapping,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  return pins;
}

// ==================== 2. ESP32-S3-DEVKITC-1 (Dual USB-C + AI SIMD + RGB LED) ====================
function buildEsp32S3Pins(): ComponentPinSpec[] {
  const W = 62.7;
  const D = 25.4;
  const startX = 7.4;
  const topZ = 2.2;
  const botZ = 23.2;

  const topDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcUnit?: 1 | 2;
    adcChannel?: number;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V supply rail.' },
    { id: 'RST', silk: 'RST', cat: 'control', fixedV: 3.3, desc: 'Active-LOW chip reset (EN).' },
    { id: 'GPIO4', silk: '4', cat: 'analog', gpio: 4, adcUnit: 1, adcChannel: 3, desc: 'GPIO4 / 12-bit ADC1_CH3 / Touch4 / LEDC PWM.' },
    { id: 'GPIO5', silk: '5', cat: 'analog', gpio: 5, adcUnit: 1, adcChannel: 4, desc: 'GPIO5 / 12-bit ADC1_CH4 / Touch5 / LEDC PWM.' },
    { id: 'GPIO6', silk: '6', cat: 'analog', gpio: 6, adcUnit: 1, adcChannel: 5, desc: 'GPIO6 / 12-bit ADC1_CH5 / Touch6 / LEDC PWM.' },
    { id: 'GPIO7', silk: '7', cat: 'analog', gpio: 7, adcUnit: 1, desc: 'GPIO7 / 12-bit ADC1_CH6 / Touch7.' },
    { id: 'GPIO15', silk: '15', cat: 'pwm', gpio: 15, adcUnit: 2, desc: 'GPIO15 / ADC2_CH4 / 32kHz XTAL_P.' },
    { id: 'GPIO16', silk: '16', cat: 'pwm', gpio: 16, adcUnit: 2, desc: 'GPIO16 / ADC2_CH5 / LEDC PWM.' },
    { id: 'GPIO17', silk: '17', cat: 'comms', gpio: 17, adcUnit: 2, desc: 'GPIO17 / UART1 TX / ADC2_CH6.' },
    { id: 'GPIO18', silk: '18', cat: 'comms', gpio: 18, adcUnit: 2, desc: 'GPIO18 / UART1 RX / ADC2_CH7.' },
    { id: 'GPIO8', silk: '8', cat: 'comms', gpio: 8, adcUnit: 1, desc: 'GPIO8 / Default I²C SDA / ADC1_CH7.' },
    { id: 'GPIO9', silk: '9', cat: 'comms', gpio: 9, adcUnit: 1, desc: 'GPIO9 / Default I²C SCL / ADC1_CH8.' },
    { id: 'GPIO10', silk: '10', cat: 'comms', gpio: 10, adcUnit: 1, desc: 'GPIO10 / SPI CS / ADC1_CH9.' },
    { id: 'GPIO11', silk: '11', cat: 'comms', gpio: 11, adcUnit: 2, desc: 'GPIO11 / SPI MOSI / LEDC PWM.' },
    { id: 'GPIO12', silk: '12', cat: 'comms', gpio: 12, adcUnit: 2, desc: 'GPIO12 / SPI SCK / LEDC PWM.' },
    { id: 'GPIO13', silk: '13', cat: 'comms', gpio: 13, adcUnit: 2, desc: 'GPIO13 / SPI MISO / LEDC PWM.' },
    { id: 'GPIO14', silk: '14', cat: 'pwm', gpio: 14, adcUnit: 2, desc: 'GPIO14 / Touch14 / LEDC PWM.' },
    { id: 'GND1', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
  ];

  const botDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcUnit?: 1 | 2;
    adcChannel?: number;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '5V', silk: '5V', cat: 'power', fixedV: 5.0, desc: '5V USB VBUS rail. WARNING: Never wire 5V into 3.3V GPIOs!' },
    { id: 'GND2', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: 'GPIO1', silk: '1', cat: 'analog', gpio: 1, adcUnit: 1, adcChannel: 0, desc: 'GPIO1 / 12-bit ADC1_CH0 / Touch1 (Wi-Fi safe).' },
    { id: 'GPIO2', silk: '2', cat: 'analog', gpio: 2, adcUnit: 1, adcChannel: 1, desc: 'GPIO2 / 12-bit ADC1_CH1 / Touch2 (Wi-Fi safe).' },
    { id: 'GPIO3', silk: '3', cat: 'analog', gpio: 3, adcUnit: 1, adcChannel: 2, strapping: true, desc: 'GPIO3 / 12-bit ADC1_CH2 / JTAG strapping pin.' },
    { id: 'GPIO43', silk: 'TX', cat: 'comms', gpio: 43, desc: 'GPIO43 / UART0 TX.' },
    { id: 'GPIO44', silk: 'RX', cat: 'comms', gpio: 44, desc: 'GPIO44 / UART0 RX.' },
    { id: 'GPIO42', silk: '42', cat: 'pwm', gpio: 42, desc: 'GPIO42 / MTMS / General GPIO.' },
    { id: 'GPIO41', silk: '41', cat: 'pwm', gpio: 41, desc: 'GPIO41 / MTDI / General GPIO.' },
    { id: 'GPIO40', silk: '40', cat: 'pwm', gpio: 40, desc: 'GPIO40 / MTDO / General GPIO.' },
    { id: 'GPIO39', silk: '39', cat: 'pwm', gpio: 39, desc: 'GPIO39 / MTCK / General GPIO.' },
    { id: 'GPIO38', silk: '38', cat: 'pwm', gpio: 38, desc: 'GPIO38 / RGB LED on v1.1 boards / General GPIO.' },
    { id: 'GPIO21', silk: '21', cat: 'pwm', gpio: 21, desc: 'GPIO21 / Clean general-purpose GPIO & LEDC PWM.' },
    { id: 'GPIO20', silk: '20', cat: 'comms', gpio: 20, desc: 'GPIO20 / Native USB D+.' },
    { id: 'GPIO19', silk: '19', cat: 'comms', gpio: 19, desc: 'GPIO19 / Native USB D−.' },
    { id: 'GPIO0', silk: '0', cat: 'control', gpio: 0, strapping: true, desc: 'GPIO0 / BOOT button strapping pin.' },
    { id: 'GPIO47', silk: '47', cat: 'pwm', gpio: 47, desc: 'GPIO47 / SPICLK_P / General GPIO.' },
    { id: 'GPIO48', silk: '48', cat: 'pwm', gpio: 48, desc: 'GPIO48 · Onboard Addressable RGB NeoPixel (use neopixelWrite(48, r, g, b))!' },
  ];

  const pins: ComponentPinSpec[] = [];
  topDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, topZ, W, D),
      headerGroup: d.cat === 'power' || d.cat === 'ground' ? 'power' : 'digital-high',
      gpioNum: d.gpio,
      adcUnit: d.adcUnit,
      adcChannel: d.adcChannel,
      strappingPin: d.strapping,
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
      position: toLocal(startX + i * PITCH, botZ, W, D),
      headerGroup: d.cat === 'analog' ? 'analog' : 'digital-low',
      gpioNum: d.gpio,
      adcUnit: d.adcUnit,
      adcChannel: d.adcChannel,
      strappingPin: d.strapping,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  return pins;
}

// ==================== 3. ESP32-C3 SUPERMINI (RISC-V Ultra-Compact 16-Pin) ====================
function buildEsp32C3Pins(): ComponentPinSpec[] {
  const W = 25.0; // Slightly scaled legibly while preserving compact 22.5×18mm silhouette
  const D = 18.0;
  const startX = 3.6;
  const topZ = 2.0;
  const botZ = 16.0;

  const topDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcUnit?: 1 | 2;
    adcChannel?: number;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '5V', silk: '5V', cat: 'power', fixedV: 5.0, desc: '5V USB-C power input (WARNING: GPIOs are strictly 3.3V!).' },
    { id: 'GND', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V output.' },
    { id: 'GPIO4', silk: '4', cat: 'analog', gpio: 4, adcUnit: 1, adcChannel: 4, desc: 'GPIO4 / 12-bit ADC1_CH4 / SPI SCK.' },
    { id: 'GPIO3', silk: '3', cat: 'analog', gpio: 3, adcUnit: 1, adcChannel: 3, desc: 'GPIO3 / 12-bit ADC1_CH3 / LEDC PWM.' },
    { id: 'GPIO2', silk: '2', cat: 'analog', gpio: 2, adcUnit: 1, adcChannel: 2, strapping: true, desc: 'GPIO2 / 12-bit ADC1_CH2 / Boot strapping pin.' },
    { id: 'GPIO1', silk: '1', cat: 'analog', gpio: 1, adcUnit: 1, adcChannel: 1, desc: 'GPIO1 / 12-bit ADC1_CH1 / LEDC PWM.' },
    { id: 'GPIO0', silk: '0', cat: 'analog', gpio: 0, adcUnit: 1, adcChannel: 0, desc: 'GPIO0 / 12-bit ADC1_CH0 / LEDC PWM.' },
  ];

  const botDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    strapping?: boolean;
    desc: string;
  }> = [
    { id: 'GPIO5', silk: '5', cat: 'pwm', gpio: 5, desc: 'GPIO5 / SPI MISO / LEDC PWM.' },
    { id: 'GPIO6', silk: '6', cat: 'pwm', gpio: 6, desc: 'GPIO6 / SPI MOSI / LEDC PWM.' },
    { id: 'GPIO7', silk: '7', cat: 'pwm', gpio: 7, desc: 'GPIO7 / SPI SS / LEDC PWM.' },
    { id: 'GPIO8', silk: '8', cat: 'pwm', gpio: 8, strapping: true, desc: 'GPIO8 · Onboard Blue LED (Active-LOW!) + I²C SDA.' },
    { id: 'GPIO9', silk: '9', cat: 'comms', gpio: 9, strapping: true, desc: 'GPIO9 · BOOT Button + I²C SCL.' },
    { id: 'GPIO10', silk: '10', cat: 'pwm', gpio: 10, desc: 'GPIO10 / Clean general-purpose GPIO & LEDC PWM.' },
    { id: 'GPIO20', silk: 'RX', cat: 'comms', gpio: 20, desc: 'GPIO20 / UART0 RX.' },
    { id: 'GPIO21', silk: 'TX', cat: 'comms', gpio: 21, desc: 'GPIO21 / UART0 TX.' },
  ];

  const pins: ComponentPinSpec[] = [];
  topDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, topZ, W, D),
      headerGroup: d.cat === 'power' || d.cat === 'ground' ? 'power' : 'analog',
      gpioNum: d.gpio,
      adcUnit: d.adcUnit,
      adcChannel: d.adcChannel,
      strappingPin: d.strapping,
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
      position: toLocal(startX + i * PITCH, botZ, W, D),
      headerGroup: 'digital-low',
      gpioNum: d.gpio,
      strappingPin: d.strapping,
      description: d.desc,
    });
  });
  return pins;
}

// ==================== 4. ESP32-C6-DEVKITC-1 (Wi-Fi 6 + Zigbee / Thread / Matter) ====================
function buildEsp32C6Pins(): ComponentPinSpec[] {
  const W = 58.0;
  const D = 25.4;
  const startX = 7.2;
  const topZ = 2.2;
  const botZ = 23.2;

  const topDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcUnit?: 1 | 2;
    adcChannel?: number;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V supply.' },
    { id: '5V', silk: '5V', cat: 'power', fixedV: 5.0, desc: '5V USB VBUS rail (WARNING: GPIOs are strictly 3.3V!).' },
    { id: 'RST', silk: 'RST', cat: 'control', fixedV: 3.3, desc: 'Chip reset (Active-LOW).' },
    { id: 'GPIO0', silk: '0', cat: 'analog', gpio: 0, adcUnit: 1, adcChannel: 0, desc: 'GPIO0 / 12-bit ADC1_CH0 / LP GPIO0.' },
    { id: 'GPIO1', silk: '1', cat: 'analog', gpio: 1, adcUnit: 1, adcChannel: 1, desc: 'GPIO1 / 12-bit ADC1_CH1 / LP GPIO1.' },
    { id: 'GPIO2', silk: '2', cat: 'analog', gpio: 2, adcUnit: 1, adcChannel: 2, desc: 'GPIO2 / 12-bit ADC1_CH2 / LP GPIO2.' },
    { id: 'GPIO3', silk: '3', cat: 'analog', gpio: 3, adcUnit: 1, adcChannel: 3, desc: 'GPIO3 / 12-bit ADC1_CH3 / LP GPIO3.' },
    { id: 'GPIO4', silk: '4', cat: 'analog', gpio: 4, adcUnit: 1, adcChannel: 4, strapping: true, desc: 'GPIO4 / 12-bit ADC1_CH4 / JTAG TMS.' },
    { id: 'GPIO5', silk: '5', cat: 'analog', gpio: 5, adcUnit: 1, adcChannel: 5, desc: 'GPIO5 / 12-bit ADC1_CH5 / LP I²C SDA.' },
    { id: 'GPIO6', silk: '6', cat: 'comms', gpio: 6, adcUnit: 1, desc: 'GPIO6 / 12-bit ADC1_CH6 / I²C SDA.' },
    { id: 'GPIO7', silk: '7', cat: 'comms', gpio: 7, desc: 'GPIO7 / I²C SCL / LEDC PWM.' },
    { id: 'GPIO8', silk: '8', cat: 'pwm', gpio: 8, strapping: true, desc: 'GPIO8 · Onboard Addressable RGB NeoPixel (neopixelWrite(8, r, g, b))!' },
    { id: 'GPIO9', silk: '9', cat: 'control', gpio: 9, strapping: true, desc: 'GPIO9 · BOOT button strapping pin.' },
    { id: 'GPIO10', silk: '10', cat: 'pwm', gpio: 10, desc: 'GPIO10 / Clean general-purpose GPIO & PWM.' },
    { id: 'GPIO11', silk: '11', cat: 'pwm', gpio: 11, desc: 'GPIO11 / Clean general-purpose GPIO & PWM.' },
  ];

  const botDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    fixedV?: number;
    desc: string;
  }> = [
    { id: 'GND1', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: 'GPIO16', silk: 'TX', cat: 'comms', gpio: 16, desc: 'GPIO16 / UART0 TX.' },
    { id: 'GPIO17', silk: 'RX', cat: 'comms', gpio: 17, desc: 'GPIO17 / UART0 RX.' },
    { id: 'GPIO12', silk: '12', cat: 'comms', gpio: 12, desc: 'GPIO12 / Native USB D−.' },
    { id: 'GPIO13', silk: '13', cat: 'comms', gpio: 13, desc: 'GPIO13 / Native USB D+.' },
    { id: 'GPIO14', silk: '14', cat: 'pwm', gpio: 14, desc: 'GPIO14 / General GPIO & LEDC PWM.' },
    { id: 'GPIO15', silk: '15', cat: 'pwm', gpio: 15, desc: 'GPIO15 / Strapping / General GPIO.' },
    { id: 'GPIO18', silk: '18', cat: 'comms', gpio: 18, desc: 'GPIO18 / SPI CS / LEDC PWM.' },
    { id: 'GPIO19', silk: '19', cat: 'comms', gpio: 19, desc: 'GPIO19 / SPI MOSI / LEDC PWM.' },
    { id: 'GPIO20', silk: '20', cat: 'comms', gpio: 20, desc: 'GPIO20 / SPI MISO / LEDC PWM.' },
    { id: 'GPIO21', silk: '21', cat: 'comms', gpio: 21, desc: 'GPIO21 / SPI SCK / LEDC PWM.' },
    { id: 'GPIO22', silk: '22', cat: 'pwm', gpio: 22, desc: 'GPIO22 / TWAI (CAN) / General GPIO.' },
    { id: 'GPIO23', silk: '23', cat: 'pwm', gpio: 23, desc: 'GPIO23 / TWAI (CAN) / General GPIO.' },
    { id: 'GND2', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: '3V3_2', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V supply.' },
  ];

  const pins: ComponentPinSpec[] = [];
  topDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, topZ, W, D),
      headerGroup: d.cat === 'power' || d.cat === 'ground' ? 'power' : 'analog',
      gpioNum: d.gpio,
      adcUnit: d.adcUnit,
      adcChannel: d.adcChannel,
      strappingPin: d.strapping,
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
      position: toLocal(startX + i * PITCH, botZ, W, D),
      headerGroup: 'digital-low',
      gpioNum: d.gpio,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  return pins;
}

// ==================== 5. ESP32-CAM (AI-Thinker OV2640 + MicroSD + Flash LED) ====================
function buildEsp32CamPins(): ComponentPinSpec[] {
  const W = 40.5;
  const D = 27.0;
  const startX = 11.4;
  const topZ = 2.4;
  const botZ = 24.6;

  const topDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    adcUnit?: 1 | 2;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '5V', silk: '5V', cat: 'power', fixedV: 5.0, desc: '5V power input (recommended ≥500mA for Wi-Fi + OV2640 camera).' },
    { id: 'GND1', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: 'GPIO12', silk: 'IO12', cat: 'pwm', gpio: 12, adcUnit: 2, strapping: true, desc: 'GPIO12 / SD DATA2 / Boot strap (keep LOW on reset!).' },
    { id: 'GPIO13', silk: 'IO13', cat: 'pwm', gpio: 13, adcUnit: 2, desc: 'GPIO13 / SD DATA3 / General GPIO & PWM.' },
    { id: 'GPIO15', silk: 'IO15', cat: 'pwm', gpio: 15, adcUnit: 2, strapping: true, desc: 'GPIO15 / SD CMD / General GPIO & PWM.' },
    { id: 'GPIO14', silk: 'IO14', cat: 'pwm', gpio: 14, adcUnit: 2, desc: 'GPIO14 / SD CLK / General GPIO & PWM.' },
    { id: 'GPIO2', silk: 'IO2', cat: 'pwm', gpio: 2, adcUnit: 2, strapping: true, desc: 'GPIO2 / SD DATA0 / General GPIO & PWM.' },
    { id: 'GPIO4', silk: 'IO4', cat: 'pwm', gpio: 4, adcUnit: 2, desc: 'GPIO4 · High-Power Onboard White Camera Flash LED (PWM dimmable)!' },
  ];

  const botDefs: Array<{
    id: string;
    silk: string;
    cat: ComponentPinSpec['category'];
    gpio?: number;
    strapping?: boolean;
    fixedV?: number;
    desc: string;
  }> = [
    { id: '3V3', silk: '3V3', cat: 'power', fixedV: 3.3, desc: 'Regulated 3.3V output.' },
    { id: 'GPIO16', silk: 'IO16', cat: 'comms', gpio: 16, desc: 'GPIO16 / UART2 RX (note: shared with PSRAM CS on some clones).' },
    { id: 'GPIO0', silk: 'IO0', cat: 'control', gpio: 0, strapping: true, desc: 'GPIO0 · Bridge to GND during boot to enter FTDI Flash Mode!' },
    { id: 'GND2', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
    { id: 'VCC', silk: 'VCC', cat: 'power', fixedV: 3.3, desc: 'Selectable 3.3V/5V output pin (default 3.3V).' },
    { id: 'GPIO3', silk: 'U0R', cat: 'comms', gpio: 3, desc: 'GPIO3 (U0R) · UART0 RX for FTDI USB-TTL programmer.' },
    { id: 'GPIO1', silk: 'U0T', cat: 'comms', gpio: 1, desc: 'GPIO1 (U0T) · UART0 TX for FTDI USB-TTL programmer.' },
    { id: 'GND3', silk: 'GND', cat: 'ground', fixedV: 0, desc: 'Ground reference (0V).' },
  ];

  const pins: ComponentPinSpec[] = [];
  topDefs.forEach((d, i) => {
    pins.push({
      id: d.id,
      label: d.id,
      silkscreen: d.silk,
      category: d.cat,
      position: toLocal(startX + i * PITCH, topZ, W, D),
      headerGroup: d.cat === 'power' || d.cat === 'ground' ? 'power' : 'digital-high',
      gpioNum: d.gpio,
      adcUnit: d.adcUnit,
      strappingPin: d.strapping,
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
      position: toLocal(startX + i * PITCH, botZ, W, D),
      headerGroup: 'digital-low',
      gpioNum: d.gpio,
      strappingPin: d.strapping,
      fixedVoltage: d.fixedV,
      description: d.desc,
    });
  });
  return pins;
}

export const ESP32_BOARD_CATALOG: Record<Esp32BoardType, Esp32BoardMeta> = {
  'esp32-devkit-v1': {
    id: 'esp32-devkit-v1',
    family: 'esp32',
    name: 'ESP32-WROOM-32 DevKit v1',
    shortName: 'ESP32 DEVKIT',
    mcu: 'Xtensa LX6 Dual-Core',
    arch: 'Xtensa LX6',
    clockLabel: '240 MHz',
    logicVoltage: 3.3,
    adcBits: 12,
    flashBytes: 4_194_304,
    sramLabel: '520 KB SRAM',
    radioLabel: 'Wi-Fi 4 + BT/BLE',
    badge: '3.3V · WIFI + BLE · DAC',
    paletteTagline: '240 MHz Dual-Core · 3.3V · 12-bit ADC · 2× DAC · Wi-Fi + BLE',
    pcbColor: '#191D23',
    widthMm: 54.4,
    depthMm: 27.9,
    thicknessMm: 1.6,
    usbKind: 'micro-usb',
    usbZMm: 13.95,
    onboardLedPinId: 'GPIO2',
    hasAdc2WifiConflict: true,
    defaultWatchedPins: ['GPIO2', 'GPIO16', 'GPIO25', 'GPIO34'],
    pins: buildEsp32DevKitPins(),
    headerBlocks: [
      { count: 15, startXMm: 6.2, zMm: 2.4 },
      { count: 15, startXMm: 6.2, zMm: 25.5 },
    ],
    starterSketch: `// ESP32-WROOM-32 DevKit v1 (3.3V Logic · 240 MHz Dual-Core)
// Real ESP32 features: WiFi.begin(), 12-bit ADC1 (GPIO34), DAC1 (GPIO25), LEDC PWM (GPIO16)
// Note: GPIO34/35/36/39 are INPUT-ONLY; never feed 5V into 3.3V GPIOs!

const int LED_PIN = 2;   // Onboard Blue LED
const int PWM_PIN = 16;  // Breadboard LEDC PWM
const int DAC_PIN = 25;  // True 8-bit Analog DAC1 (0..3.3V)
const int ADC_PIN = 34;  // Wi-Fi-safe 12-bit ADC1 (0..4095)

int stepVal = 0;

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(PWM_PIN, OUTPUT);
  WiFi.begin("CircuitLab-IoT", "esp32demo");
  Serial.println("ESP32-WROOM-32 Boot OK (3.3V Logic)");
  Serial.print("Wi-Fi IP: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  int raw = analogRead(ADC_PIN);     // 12-bit: 0..4095 over 0..3.3V
  int duty = (stepVal * 40) % 256;
  digitalWrite(LED_PIN, HIGH);
  analogWrite(PWM_PIN, duty);
  dacWrite(DAC_PIN, duty);           // Genuine analog voltage on GPIO25!
  Serial.print("ADC1(GPIO34)=");
  Serial.print(raw);
  Serial.print("  DAC1=");
  Serial.println(duty);
  delay(450);
  digitalWrite(LED_PIN, LOW);
  delay(350);
  stepVal = stepVal + 1;
}
`,
  },

  'esp32-s3-devkitc': {
    id: 'esp32-s3-devkitc',
    family: 'esp32',
    name: 'ESP32-S3-DevKitC-1 (AI + RGB)',
    shortName: 'ESP32-S3',
    mcu: 'Xtensa LX7 Dual + AI SIMD',
    arch: 'Xtensa LX7',
    clockLabel: '240 MHz',
    logicVoltage: 3.3,
    adcBits: 12,
    flashBytes: 8_388_608,
    sramLabel: '512 KB + 8 MB PSRAM',
    radioLabel: 'Wi-Fi 4 + BLE 5.0',
    badge: '3.3V · DUAL USB-C · RGB',
    paletteTagline: 'Dual USB-C · AI Vector SIMD · 8 MB PSRAM · RGB NeoPixel (GPIO48)',
    pcbColor: '#171B21',
    widthMm: 62.7,
    depthMm: 25.4,
    thicknessMm: 1.6,
    usbKind: 'dual-usb-c',
    usbZMm: 8.5,
    onboardLedPinId: 'GPIO48',
    hasRgbNeoPixel: true,
    rgbPinId: 'GPIO48',
    defaultWatchedPins: ['GPIO48', 'GPIO16', 'GPIO1', 'GPIO4'],
    pins: buildEsp32S3Pins(),
    headerBlocks: [
      { count: 18, startXMm: 7.4, zMm: 2.2 },
      { count: 18, startXMm: 7.4, zMm: 23.2 },
    ],
    starterSketch: `// ESP32-S3-DevKitC-1 (Dual LX7 240 MHz · Native USB-OTG · RGB NeoPixel)
// Drives the live 3D onboard WS2812 RGB LED on GPIO48 via neopixelWrite()!

const int RGB_PIN = 48;
const int PWM_PIN = 16;
int phase = 0;

void setup() {
  Serial.begin(115200);
  pinMode(RGB_PIN, OUTPUT);
  pinMode(PWM_PIN, OUTPUT);
  WiFi.begin("CircuitLab-AI", "s3vector");
  Serial.println("ESP32-S3-DevKitC-1 (AI SIMD + RGB) Ready!");
}

void loop() {
  int adc = analogRead(1); // GPIO1 = Wi-Fi-safe 12-bit ADC1_CH0
  if (phase == 0) {
    neopixelWrite(RGB_PIN, 0, 210, 240);   // Electric Cyan
  } else if (phase == 1) {
    neopixelWrite(RGB_PIN, 255, 145, 25);  // Warm Amber
  } else {
    neopixelWrite(RGB_PIN, 45, 235, 130);  // Signal Emerald
  }
  analogWrite(PWM_PIN, (phase + 1) * 75);
  Serial.print("[ESP32-S3] Phase=");
  Serial.print(phase);
  Serial.print(" ADC1(GPIO1)=");
  Serial.println(adc);
  phase = (phase + 1) % 3;
  delay(550);
}
`,
  },

  'esp32-c3-supermini': {
    id: 'esp32-c3-supermini',
    family: 'esp32',
    name: 'ESP32-C3 SuperMini (RISC-V)',
    shortName: 'ESP32-C3 MINI',
    mcu: '32-bit RISC-V Single-Core',
    arch: 'RISC-V',
    clockLabel: '160 MHz',
    logicVoltage: 3.3,
    adcBits: 12,
    flashBytes: 4_194_304,
    sramLabel: '400 KB SRAM',
    radioLabel: 'Wi-Fi 4 + BLE 5.0',
    badge: 'RISC-V · ULTRA-MINI · 3.3V',
    paletteTagline: '160 MHz RISC-V · Thumb-Size USB-C · Active-LOW LED (GPIO8)',
    pcbColor: '#161A20',
    widthMm: 25.0,
    depthMm: 18.0,
    thicknessMm: 1.6,
    usbKind: 'usb-c',
    usbZMm: 9.0,
    onboardLedPinId: 'GPIO8',
    onboardLedActiveLow: true,
    defaultWatchedPins: ['GPIO8', 'GPIO10', 'GPIO0', 'GPIO1'],
    pins: buildEsp32C3Pins(),
    headerBlocks: [
      { count: 8, startXMm: 3.6, zMm: 2.0 },
      { count: 8, startXMm: 3.6, zMm: 16.0 },
    ],
    starterSketch: `// ESP32-C3 SuperMini (160 MHz 32-bit RISC-V · Ultra-Compact 3.3V)
// NOTE: Onboard Blue LED on GPIO8 is ACTIVE-LOW (LOW = ON, HIGH = OFF)!

const int LED_PIN = 8;
const int OUT_PIN = 10;

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(OUT_PIN, OUTPUT);
  WiFi.begin("CircuitLab-Mini", "riscv160");
  Serial.println("ESP32-C3 SuperMini (RISC-V 160 MHz) Boot OK!");
}

void loop() {
  int raw = analogRead(0);         // 12-bit ADC1_CH0 on GPIO0 (0..4095)
  digitalWrite(LED_PIN, LOW);      // Active-LOW: turns onboard LED ON!
  analogWrite(OUT_PIN, 200);
  Serial.print("C3 RISC-V ADC0=");
  Serial.println(raw);
  delay(400);
  digitalWrite(LED_PIN, HIGH);     // Active-LOW: turns onboard LED OFF!
  analogWrite(OUT_PIN, 30);
  delay(400);
}
`,
  },

  'esp32-c6-devkitc': {
    id: 'esp32-c6-devkitc',
    family: 'esp32',
    name: 'ESP32-C6-DevKitC-1 (Wi-Fi 6 + Matter)',
    shortName: 'ESP32-C6',
    mcu: 'HP+LP RISC-V Dual-Domain',
    arch: 'RISC-V',
    clockLabel: '160 MHz',
    logicVoltage: 3.3,
    adcBits: 12,
    flashBytes: 8_388_608,
    sramLabel: '512 KB SRAM',
    radioLabel: 'Wi-Fi 6 + BLE 5.3 + Zigbee/Thread',
    badge: 'WIFI 6 · ZIGBEE · MATTER',
    paletteTagline: 'Wi-Fi 6 + IEEE 802.15.4 (Zigbee/Thread/Matter) · RGB LED (GPIO8)',
    pcbColor: '#181C22',
    widthMm: 58.0,
    depthMm: 25.4,
    thicknessMm: 1.6,
    usbKind: 'dual-usb-c',
    usbZMm: 8.5,
    onboardLedPinId: 'GPIO8',
    hasRgbNeoPixel: true,
    rgbPinId: 'GPIO8',
    defaultWatchedPins: ['GPIO8', 'GPIO10', 'GPIO0', 'GPIO1'],
    pins: buildEsp32C6Pins(),
    headerBlocks: [
      { count: 15, startXMm: 7.2, zMm: 2.2 },
      { count: 15, startXMm: 7.2, zMm: 23.2 },
    ],
    starterSketch: `// ESP32-C6-DevKitC-1 (160 MHz RISC-V · Wi-Fi 6 + Zigbee / Thread / Matter)
// Drives the live 3D onboard RGB LED on GPIO8 and PWM on GPIO10.

const int RGB_PIN = 8;
const int PWM_PIN = 10;
int mode = 0;

void setup() {
  Serial.begin(115200);
  pinMode(RGB_PIN, OUTPUT);
  pinMode(PWM_PIN, OUTPUT);
  WiFi.begin("Matter-WiFi6", "thread802154");
  Serial.println("ESP32-C6 Wi-Fi 6 + Zigbee/Thread Radio Online!");
}

void loop() {
  if (mode == 0) {
    neopixelWrite(RGB_PIN, 30, 230, 150);  // Thread Mint
  } else {
    neopixelWrite(RGB_PIN, 90, 170, 255);  // Wi-Fi 6 Azure
  }
  analogWrite(PWM_PIN, mode == 0 ? 220 : 60);
  Serial.print("ESP32-C6 ADC1(GPIO0)=");
  Serial.println(analogRead(0));
  mode = 1 - mode;
  delay(550);
}
`,
  },

  'esp32-cam': {
    id: 'esp32-cam',
    family: 'esp32',
    name: 'ESP32-CAM (OV2640 Vision)',
    shortName: 'ESP32-CAM',
    mcu: 'Xtensa LX6 + OV2640 + 4 MB PSRAM',
    arch: 'Xtensa LX6',
    clockLabel: '240 MHz',
    logicVoltage: 3.3,
    adcBits: 12,
    flashBytes: 4_194_304,
    sramLabel: '520 KB + 4 MB PSRAM',
    radioLabel: 'Wi-Fi 4 + OV2640 2MP + SD',
    badge: 'OV2640 CAM · FLASH GPIO4',
    paletteTagline: '2MP OV2640 Camera · MicroSD · High-Power White Flash LED (GPIO4)',
    pcbColor: '#15191F',
    widthMm: 40.5,
    depthMm: 27.0,
    thicknessMm: 1.6,
    usbKind: 'ftdi-header',
    usbZMm: 13.5,
    onboardLedPinId: 'GPIO4',
    hasAdc2WifiConflict: true,
    defaultWatchedPins: ['GPIO4', 'GPIO2', 'GPIO13', 'GPIO14'],
    pins: buildEsp32CamPins(),
    headerBlocks: [
      { count: 8, startXMm: 11.4, zMm: 2.4 },
      { count: 8, startXMm: 11.4, zMm: 24.6 },
    ],
    starterSketch: `// ESP32-CAM AI-Thinker (OV2640 2MP Camera + MicroSD + Flash LED on GPIO4)
// NOTE: Flashed via external FTDI UART (U0R/U0T) with GPIO0 bridged to GND!

const int FLASH_LED = 4;   // High-power white camera strobe LED
const int AUX_PIN   = 13;  // Free GPIO for breadboard circuits
int frameNum = 1;

void setup() {
  Serial.begin(115200);
  pinMode(FLASH_LED, OUTPUT);
  pinMode(AUX_PIN, OUTPUT);
  WiFi.begin("CircuitLab-Cam", "ov2640stream");
  Serial.println("ESP32-CAM OV2640 MJPEG Server Ready!");
  Serial.print("Stream URL: http://");
  Serial.println(WiFi.localIP());
}

void loop() {
  // Pulse camera flash LED + report frame capture
  analogWrite(FLASH_LED, 230);
  digitalWrite(AUX_PIN, HIGH);
  Serial.print("[OV2640] Captured JPEG Frame #");
  Serial.println(frameNum);
  delay(220);
  analogWrite(FLASH_LED, 0);
  digitalWrite(AUX_PIN, LOW);
  frameNum = frameNum + 1;
  delay(780);
}
`,
  },
};

export const ESP32_BOARD_LIST: Esp32BoardMeta[] = [
  ESP32_BOARD_CATALOG['esp32-devkit-v1'],
  ESP32_BOARD_CATALOG['esp32-s3-devkitc'],
  ESP32_BOARD_CATALOG['esp32-c3-supermini'],
  ESP32_BOARD_CATALOG['esp32-c6-devkitc'],
  ESP32_BOARD_CATALOG['esp32-cam'],
];

export function isEsp32Board(boardType: string | null | undefined): boardType is Esp32BoardType {
  return Boolean(boardType && boardType in ESP32_BOARD_CATALOG);
}
