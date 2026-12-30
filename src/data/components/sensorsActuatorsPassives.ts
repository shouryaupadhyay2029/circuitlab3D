import type { ElectronicsComponent } from './types';

export const SENSORS_ACTUATORS_PASSIVES: ElectronicsComponent[] = [
  // ========================== SENSORS ==========================
  {
    id: 'hcsr04-ultrasonic',
    code: 'SEN-01',
    family: 'sensors',
    name: 'HC-SR04 Ultrasonic Distance Sensor',
    shortName: 'HC-SR04 Ultrasonic',
    subtitle: 'Sonar rangefinder measuring 2 cm – 400 cm with sound waves',
    status: 'NEXT',
    voltageLogic: '5V Supply (5V ECHO out)',
    specsSummary: '40 kHz Sonar · 2–400 cm Range · ±3 mm Accuracy · 15° Cone',
    laymanSummary:
      'Works exactly like a bat: one silver "eye" fires an inaudible 40 kHz chirp, the other eye listens for the echo bouncing off an object, and your Arduino multiplies travel time by the speed of sound to compute distance.',
    technicalOverview:
      'Send a 10 µs HIGH trigger pulse to TRIG. The module emits 8 cycles of 40 kHz ultrasound and raises ECHO HIGH for the exact round-trip flight time: Distance (cm) = (pulse_µs × 0.0343) / 2.',
    highlights: ['Next in CircuitLab 3D', '2 cm to 400 cm sonar', 'Simple 2-pin timing', 'Needs divider on 3.3V MCUs'],
    keySpecs: [
      { label: 'Operating Voltage', value: '5.0V DC (15 mA working)' },
      { label: 'Range / Resolution', value: '2 cm – 400 cm · ~3 mm' },
      { label: 'Trigger Pulse', value: '10 µs HIGH pulse on TRIG' },
      { label: 'Distance Formula', value: 'cm = (echo_us × 0.0343) / 2' },
    ],
    pins: [
      {
        pin: 'VCC',
        category: 'power',
        voltage: '5.0V DC',
        side: 'bottom',
        meaning: 'Main power supply for the 40 kHz ultrasonic driver and receiver amp.',
        use: 'Connect to Arduino 5V rail (standard HC-SR04 fails at 3.3V—use HC-SR04P for 3.3V).',
      },
      {
        pin: 'TRIG',
        altName: 'Trigger Input',
        category: 'digital',
        voltage: '3.3V–5V Input',
        side: 'bottom',
        meaning: 'Starts a sonar ping when pulsed HIGH for 10 microseconds.',
        use: 'Connect to any digital output pin (e.g. Arduino D9).',
      },
      {
        pin: 'ECHO',
        altName: 'Echo Pulse Output',
        category: 'digital',
        voltage: '5.0V Output',
        side: 'bottom',
        meaning: 'Stays HIGH for the round-trip duration of the sound wave.',
        use: 'Measure with pulseIn(ECHO, HIGH) on a digital input pin (e.g. D10).',
        caution: 'Outputs 5V! Use a 1kΩ + 2kΩ resistor voltage divider before connecting to ESP32 or Raspberry Pi!',
      },
      {
        pin: 'GND',
        category: 'ground',
        voltage: '0V',
        side: 'bottom',
        meaning: 'Ground reference.',
        use: 'Connect to common circuit GND.',
      },
    ],
    wiringExample: {
      title: 'Measure Centimeter Distance on Arduino Uno',
      connections: ['VCC → 5V', 'GND → GND', 'TRIG → D9', 'ECHO → D10'],
      language: 'cpp',
      code: `digitalWrite(9, LOW); delayMicroseconds(2);
digitalWrite(9, HIGH); delayMicroseconds(10);
digitalWrite(9, LOW);
long us = pulseIn(10, HIGH, 30000);
float cm = (us * 0.0343f) / 2.0f;`,
    },
    commonMistakes: [
      'Pinging faster than every 60 ms—old room echoes bounce back and corrupt the next reading.',
      'Aiming at soft cloth or angled surfaces (>15°) which absorb or deflect sound away from the receiver.',
    ],
    bestFor: ['Obstacle-avoiding robots', 'Smart trash bins', 'Water tank level meters'],
  },
  {
    id: 'dht22-sensor',
    code: 'SEN-02',
    family: 'sensors',
    name: 'DHT22 / AM2302 Temp & Humidity Sensor',
    shortName: 'DHT22 Temp/RH',
    subtitle: 'Calibrated digital temperature & relative humidity sensor',
    status: 'GUIDE',
    voltageLogic: '3.3V – 5V Single-Wire',
    specsSummary: '−40 to +80 °C (±0.5 °C) · 0–100% RH (±2%) · 0.5 Hz Sample Rate',
    laymanSummary:
      'A tiny white grid housing both a precision thermometer and humidity sensor that sends clean, factory-calibrated digital numbers over just ONE data wire.',
    technicalOverview:
      'Combines a capacitive humidity element and NTC thermistor read by an internal 8-bit MCU, outputting a 40-bit checksummed digital frame over a custom 1-wire protocol every 2 seconds.',
    highlights: ['Single data wire', 'Factory calibrated', 'Works at 3.3V & 5V', 'Needs 10kΩ pull-up (bare sensor)'],
    keySpecs: [
      { label: 'Supply Voltage', value: '3.3V – 5.5V DC' },
      { label: 'Temperature Range', value: '−40 °C to +80 °C (±0.5 °C)' },
      { label: 'Humidity Range', value: '0% – 100% RH (±2%)' },
      { label: 'Max Read Rate', value: 'Once every 2 seconds (0.5 Hz)' },
    ],
    pins: [
      {
        pin: 'Pin 1 (VCC)',
        category: 'power',
        voltage: '3.3V – 5V',
        side: 'bottom',
        meaning: 'Power supply input.',
        use: 'Connect to 5V (Arduino) or 3.3V (ESP32 / Pi).',
      },
      {
        pin: 'Pin 2 (DATA)',
        altName: 'Single-Wire Digital',
        category: 'comm',
        voltage: 'Open-Drain Logic',
        side: 'bottom',
        meaning: 'Bidirectional data line carrying 40-bit temp, humidity, and checksum.',
        use: 'Connect to any digital pin + a 4.7kΩ–10kΩ pull-up resistor to VCC (already built-in on 3-pin breakout modules).',
      },
      {
        pin: 'Pin 3 (NC)',
        altName: 'Not Connected',
        category: 'special',
        voltage: 'Floating',
        side: 'bottom',
        meaning: 'Empty pin on bare 4-pin DHT22 packages.',
        use: 'Leave unconnected.',
      },
      {
        pin: 'Pin 4 (GND)',
        category: 'ground',
        voltage: '0V',
        side: 'bottom',
        meaning: 'Ground reference.',
        use: 'Connect to common GND.',
      },
    ],
    wiringExample: {
      title: 'Read Temperature & Humidity on Pin D4',
      connections: ['Pin 1 → 5V', 'Pin 2 → D4 (with 10kΩ pull-up to 5V)', 'Pin 4 → GND'],
      language: 'cpp',
      code: `#include <DHT.h>
DHT dht(4, DHT22);
void setup() { Serial.begin(9600); dht.begin(); }
void loop() {
  delay(2000); // Wait at least 2s between reads
  Serial.println(dht.readTemperature());
}`,
    },
    commonMistakes: [
      'Polling faster than every 2 seconds causes NaN readings.',
      'Forgetting the 4.7kΩ–10kΩ pull-up resistor on bare 4-pin DHT22 sensors.',
    ],
    bestFor: ['Weather stations', 'Greenhouse & terrarium controllers', 'HVAC monitoring'],
  },
  {
    id: 'mpu6050-imu',
    code: 'SEN-03',
    family: 'sensors',
    name: 'MPU-6050 6-Axis IMU (Gyro + Accelerometer)',
    shortName: 'MPU-6050 IMU',
    subtitle: '3-axis tilt, gravity & rotation sensor over I²C',
    status: 'GUIDE',
    voltageLogic: '3.3V – 5V (Breakout) · I²C',
    specsSummary: '3-Axis Accel (±2–16g) · 3-Axis Gyro (±250–2000°/s) · I²C 0x68/0x69 · DMP',
    laymanSummary:
      'The exact type of microscopic motion chip inside smartphones and drones—tells your microcontroller how fast it is spinning and which direction is down (tilt/pitch/roll).',
    technicalOverview:
      'MEMS 3-axis gyroscope + 3-axis accelerometer with 16-bit ADCs and an onboard Digital Motion Processor (DMP) communicating via 400 kHz Fast I²C.',
    highlights: ['6 Degrees of Freedom', '16-bit internal ADCs', 'Dual I²C address (AD0)', 'Essential for balancing bots'],
    keySpecs: [
      { label: 'Interface', value: 'I²C (Default 0x68, or 0x69 if AD0=HIGH)' },
      { label: 'Gyro Ranges', value: '±250 / ±500 / ±1000 / ±2000 °/s' },
      { label: 'Accel Ranges', value: '±2g / ±4g / ±8g / ±16g' },
      { label: 'Supply (GY-521 module)', value: '3.3V–5V (onboard 3.3V LDO)' },
    ],
    pins: [
      { pin: 'VCC / GND', category: 'power', voltage: '3.3V–5V / 0V', side: 'left', meaning: 'Power supply for GY-521 regulator.', use: 'Connect to 5V (Arduino) or 3.3V (ESP32/Pi).' },
      { pin: 'SCL / SDA', altName: 'I²C Clock & Data', category: 'comm', voltage: '3.3V I²C', side: 'left', meaning: 'Two-wire I²C communication bus.', use: 'Connect to A5/A4 (Uno), GPIO22/21 (ESP32), or GPIO3/2 (Pi).' },
      { pin: 'AD0', altName: 'Address Select', category: 'special', voltage: 'LOW=0x68 / HIGH=0x69', side: 'left', meaning: 'Sets the lowest bit of the I²C address.', use: 'Tie one MPU-6050 AD0 to GND (0x68) and a second to 3.3V (0x69) to run two IMUs on one bus!' },
      { pin: 'INT', altName: 'Data Ready Interrupt', category: 'digital', voltage: '3.3V Pulse', side: 'left', meaning: 'Pulses whenever a fresh sample or motion-tap event is ready.', use: 'Connect to Arduino D2 (INT0) for exact-rate flight-controller loops.' },
      { pin: 'XDA / XCL', altName: 'Auxiliary I²C', category: 'comm', voltage: '3.3V Aux', side: 'left', meaning: 'Secondary I²C master port for attaching an external magnetometer (compass).', use: 'Usually left unconnected in 6-axis builds.' },
    ],
    wiringExample: {
      title: 'Read Pitch & Roll on Arduino Uno over I²C',
      connections: ['VCC → 5V', 'GND → GND', 'SCL → A5', 'SDA → A4'],
      language: 'cpp',
      code: `#include <Wire.h>
// Verify sensor responds at I2C address 0x68
Wire.begin();
Wire.beginTransmission(0x68);
Wire.write(0x6B); Wire.write(0); // Wake up MPU-6050 from sleep!
Wire.endTransmission(true);`,
    },
    commonMistakes: [
      'Forgetting to clear the sleep bit in register 0x6B (PWR_MGMT_1)—the MPU-6050 boots asleep and outputs all zeros.',
      'Assuming accelerometer tilt alone works during vibration—fuse gyro + accel with a complementary or Kalman filter.',
    ],
    bestFor: ['Self-balancing robots', 'Drone flight stabilization', 'Gesture-controlled wearables'],
  },
  {
    id: 'pir-hcsr501',
    code: 'SEN-04',
    family: 'sensors',
    name: 'HC-SR501 PIR Motion Sensor',
    shortName: 'PIR Motion Sensor',
    subtitle: 'Passive infrared human presence detector with Fresnel dome',
    status: 'GUIDE',
    voltageLogic: '5–20V Supply · 3.3V Digital OUT',
    specsSummary: '3–7 m Range · 120° Cone · Adjustable Delay & Sensitivity · 3.3V Logic OUT',
    laymanSummary:
      'Detects warm moving bodies (humans or pets) by watching sudden changes in infrared heat behind its faceted white dome—outputs a simple HIGH (1) when motion occurs and LOW (0) when still.',
    technicalOverview:
      'Dual-element pyroelectric sensor paired with a BISS0001 signal processor. Two orange potentiometers tune detection range (3–7 m) and output hold duration (3 s – 5 min). Outputs 3.3V HIGH so it is safe for both 5V Arduino and 3.3V ESP32/Pi.',
    highlights: ['Safe 3.3V digital output', 'No library needed', 'Adjustable hold timer', 'Ultra-low standby (<50 µA)'],
    keySpecs: [
      { label: 'Supply Voltage', value: '5V – 20V DC' },
      { label: 'Output Signal', value: '3.3V HIGH (Motion) / 0V LOW (Idle)' },
      { label: 'Warm-up Calibration', value: '30–60 seconds after power-on' },
    ],
    pins: [
      { pin: 'VCC', category: 'power', voltage: '5–20V DC', side: 'bottom', meaning: 'Power input feeding onboard 3.3V regulator.', use: 'Connect to 5V rail.' },
      { pin: 'OUT', altName: 'Motion Trigger', category: 'digital', voltage: '3.3V Digital', side: 'bottom', meaning: 'Goes HIGH (3.3V) when warm movement is detected.', use: 'Read directly via digitalRead() on Arduino, ESP32, or Raspberry Pi.' },
      { pin: 'GND', category: 'ground', voltage: '0V', side: 'bottom', meaning: 'Ground reference.', use: 'Connect to common GND.' },
    ],
    wiringExample: {
      title: 'Auto-Light Trigger on Pin D2',
      connections: ['VCC → 5V', 'OUT → D2', 'GND → GND'],
      language: 'cpp',
      code: `void loop() {
  bool motion = digitalRead(2);
  digitalWrite(13, motion ? HIGH : LOW);
}`,
    },
    commonMistakes: [
      'Testing immediately at power-on—the PIR needs ~30 seconds to learn background room heat.',
      'Turning the Time-Delay potentiometer fully clockwise (5 minutes) and thinking the sensor is stuck HIGH!',
    ],
    bestFor: ['Motion-activated hallway lights', 'Security alarms', 'Smart desk wake triggers'],
  },
  {
    id: 'ldr-potentiometer',
    code: 'SEN-05',
    family: 'sensors',
    name: 'LDR Photoresistor & Rotary Potentiometer',
    shortName: 'LDR & Potentiometer',
    subtitle: 'Fundamental resistive analog sensors & voltage dividers',
    status: 'GUIDE',
    voltageLogic: 'Passive Analog (0 – Vcc)',
    specsSummary: 'LDR: 1 kΩ (Bright) – 1 MΩ (Dark) · Potentiometer: 10 kΩ Linear 3-Pin Divider',
    laymanSummary:
      'An LDR changes resistance based on brightness, while a potentiometer changes resistance as you turn a knob. Wire them as a voltage divider so your microcontroller’s ADC pin reads a smooth 0–5V (or 0–3.3V) number.',
    technicalOverview:
      'Microcontrollers measure VOLTAGE, not resistance. A potentiometer is already a 3-terminal voltage divider; a 2-terminal LDR requires one fixed 10 kΩ series resistor so V_out = V_cc × R_bottom / (R_top + R_bottom).',
    highlights: ['Teaches voltage divider math', 'Direct ADC0–A5 input', 'No polarity on LDR', '10kΩ sweet spot'],
    keySpecs: [
      { label: 'Potentiometer Value', value: '10 kΩ linear (B10K) ideal for ADCs' },
      { label: 'LDR Pair Resistor', value: '10 kΩ fixed resistor in series' },
      { label: 'Voltage Formula', value: 'Vout = Vcc × R2 / (R1 + R2)' },
    ],
    pins: [
      { pin: 'Pin 1 (Outer)', category: 'power', voltage: 'Vcc (5V or 3.3V)', side: 'bottom', meaning: 'Top end of the resistive track.', use: 'Connect to logic reference voltage (5V on Uno, 3.3V on ESP32).' },
      { pin: 'Pin 2 (Middle Wiper)', category: 'analog', voltage: '0V – Vcc', side: 'bottom', meaning: 'Sliding contact outputting proportional voltage.', use: 'Connect directly to Analog input A0.' },
      { pin: 'Pin 3 (Outer)', category: 'ground', voltage: '0V', side: 'bottom', meaning: 'Bottom end of the resistive track.', use: 'Connect to GND.' },
    ],
    wiringExample: {
      title: 'LDR Automatic Night-Light Voltage Divider',
      connections: ['5V → LDR → Node A0 → 10kΩ Resistor → GND'],
      language: 'cpp',
      code: `void loop() {
  int light = analogRead(A0);      // Higher = brighter (0..1023)
  digitalWrite(13, light < 350);   // Turn LED ON in the dark
}`,
    },
    commonMistakes: [
      'Connecting a 2-pin LDR straight between 5V and A0 without a bottom 10kΩ resistor to GND—A0 will always read 1023.',
      'Wiring a potentiometer wiper to 5V and outer pin to GND, creating a dead short when turned to one end.',
    ],
    bestFor: ['Analog ADC learning', 'Auto night-lights', 'Speed/dimmer control knobs'],
  },

  // ========================== ACTUATORS & DISPLAYS ==========================
  {
    id: 'sg90-servo',
    code: 'ACT-01',
    family: 'actuators',
    name: 'SG90 9g Micro Servo Motor',
    shortName: 'SG90 Servo',
    subtitle: 'Closed-loop geared actuator rotating precisely 0° to 180°',
    status: 'NEXT',
    voltageLogic: '4.8–6V Power · 50 Hz PWM Signal',
    specsSummary: '0°–180° Angle · 50 Hz (1–2 ms pulse) · 1.8 kg·cm Torque · 3-Wire Header',
    laymanSummary:
      'Unlike a normal spinning motor, a servo knows its exact angle! Tell it "go to 90 degrees" and its internal gears and position sensor turn the arm to 90° and hold it there.',
    technicalOverview:
      'Controlled by a 50 Hz (20 ms period) pulse train where a ~1.0 ms pulse commands 0°, 1.5 ms commands 90° center, and ~2.0 ms commands 180°. Internal DC motor + potentiometer feedback loop handles torque automatically.',
    highlights: ['Next in CircuitLab 3D', 'Exact 0°–180° positioning', '50 Hz pulse control', 'Color-coded 3-wire plug'],
    keySpecs: [
      { label: 'Operating Voltage', value: '4.8V – 6.0V DC' },
      { label: 'Stall Current', value: '500–650 mA (external 5V for 2+ servos!)' },
      { label: 'Control Signal', value: '50 Hz PWM · 0.5–2.4 ms pulse' },
      { label: 'Wire Color Code', value: 'Brown=GND · Red=+5V · Orange=Signal' },
    ],
    pins: [
      { pin: 'Brown / Black', altName: 'GND', category: 'ground', voltage: '0V', side: 'bottom', meaning: 'Ground wire (darkest color).', use: 'Connect to BOTH external battery GND and Arduino GND!' },
      { pin: 'Red (Center)', altName: '+5V Power', category: 'power', voltage: '4.8V – 6.0V', side: 'bottom', meaning: 'Motor power supply.', use: '1 light servo can test on Arduino 5V; use an external 5V/2A supply for multiple or loaded servos.' },
      { pin: 'Orange / Yellow', altName: 'PWM Signal', category: 'pwm', voltage: '3.3V–5V Pulse', side: 'bottom', meaning: 'Angle command pulse input.', use: 'Connect to Arduino D9 or D10 using <Servo.h>.' },
    ],
    wiringExample: {
      title: 'Sweep SG90 Servo Arm on Pin D9',
      connections: ['Orange → D9', 'Red → 5V', 'Brown → GND'],
      language: 'cpp',
      code: `#include <Servo.h>
Servo arm;
void setup() { arm.attach(9); }
void loop() {
  arm.write(0);   delay(800);
  arm.write(90);  delay(800);
  arm.write(180); delay(800);
}`,
    },
    commonMistakes: [
      'Powering 3+ servos from Arduino’s 5V pin—current spikes brown out and constantly reset the Arduino.',
      'Forgetting to connect external servo battery GND to Arduino GND—causes wild servo jitter.',
    ],
    bestFor: ['Robotic arms & grippers', 'Ultrasonic radar sweepers', 'Smart locks & pan-tilt cameras'],
  },
  {
    id: 'l298n-motor-driver',
    code: 'ACT-02',
    family: 'actuators',
    name: 'L298N Dual H-Bridge Motor Driver',
    shortName: 'L298N H-Bridge',
    subtitle: 'High-current forward/reverse/speed driver for 2 DC or 1 Stepper motor',
    status: 'GUIDE',
    voltageLogic: '5–35V Motor · 5V Logic IN',
    specsSummary: '2× DC Motors (2A/ch) · Forward/Reverse/Brake · PWM Speed (ENA/ENB) · Built-in 5V LDO',
    laymanSummary:
      'Microcontroller pins are way too weak to spin heavy DC motors and cannot reverse polarity. The L298N acts as a muscle amplifier—tiny digital signals from your Arduino let big 12V batteries spin two robot wheels forward, backward, or at any speed.',
    technicalOverview:
      'Dual full H-bridge IC with flyback protection diodes. Set IN1/IN2 = HIGH/LOW for forward, LOW/HIGH for reverse, and feed PWM into ENA (after removing its jumper) to control speed.',
    highlights: ['Drives 2 DC motors or 1 stepper', 'Forward + Reverse + PWM speed', 'Up to 2A per channel', 'Built-in 5V regulator'],
    keySpecs: [
      { label: 'Motor Supply (12V)', value: '5V – 35V DC (~2V internal drop)' },
      { label: 'Max Current', value: '2A continuous per channel' },
      { label: 'Direction Control', value: 'IN1/IN2 (Motor A) · IN3/IN4 (Motor B)' },
    ],
    pins: [
      { pin: '12V / GND', altName: 'Battery Power In', category: 'power', voltage: '7–35V DC', side: 'bottom', meaning: 'High-current battery supply for the motors.', use: 'Connect 2S/3S LiPo or 12V pack; ALWAYS tie GND to Arduino GND too!' },
      { pin: '5V Terminal', altName: 'Logic Power', category: 'power', voltage: '5V Out (if jumper ON)', side: 'bottom', meaning: 'Outputs 5V from onboard 78M05 when 12V input is 7–12V and jumper is installed.', use: 'Can power Arduino VIN, or remove jumper and feed 5V when motor battery >12V.' },
      { pin: 'ENA / ENB', altName: 'PWM Speed Enable', category: 'pwm', voltage: '5V PWM', side: 'bottom', meaning: 'Controls motor speed (remove black jumper cap to use PWM).', use: 'Connect to Arduino PWM pins D5 and D6.' },
      { pin: 'IN1 – IN4', altName: 'Direction Inputs', category: 'digital', voltage: '3.3V–5V Logic', side: 'bottom', meaning: 'H-Bridge direction logic (1/0 = FWD, 0/1 = REV, 0/0 = COAST).', use: 'Connect to Arduino D7, D8, D12, D13.' },
      { pin: 'OUT1–2 / OUT3–4', altName: 'Motor Terminals', category: 'special', voltage: 'Switched Battery V', side: 'right', meaning: 'High-current bipolar outputs to the two DC motors.', use: 'Screw Motor A leads into OUT1/OUT2 and Motor B into OUT3/OUT4.' },
    ],
    wiringExample: {
      title: 'Drive Motor A Forward at 70% Speed',
      connections: ['Remove ENA jumper → ENA to D5', 'IN1 → D7 · IN2 → D8', 'L298N GND → Battery (−) AND Arduino GND'],
      language: 'cpp',
      code: `digitalWrite(7, HIGH);
digitalWrite(8, LOW);   // Forward direction
analogWrite(5, 180);    // ~70% PWM speed on ENA`,
    },
    commonMistakes: [
      'Forgetting the common GND wire between the L298N and Arduino—motors will completely ignore signals.',
      'Leaving the 5V-enable jumper installed when powering motors above 12V—burns out the onboard 78M05 regulator.',
    ],
    bestFor: ['2WD / 4WD rover robots', 'Conveyor & winch prototypes', 'Bipolar NEMA-17 steppers'],
  },
  {
    id: 'ssd1306-oled',
    code: 'ACT-03',
    family: 'actuators',
    name: 'SSD1306 0.96" I²C OLED Display',
    shortName: '0.96" I²C OLED',
    subtitle: 'Razor-sharp 128 × 64 self-emissive pixel screen on just 2 data wires',
    status: 'GUIDE',
    voltageLogic: '3.3V – 5V · I²C (0x3C)',
    specsSummary: '128 × 64 px · I²C (SDA/SCL) · Self-Lit Pixels (No Backlight) · ~15 mA',
    laymanSummary:
      'A crisp miniature OLED screen that lights up individual pixels with true ink-black contrast and connects using only 4 total wires (VCC, GND, SDA, SCL).',
    technicalOverview:
      'Driven by the Solomon Systech SSD1306 controller over I²C (address 0x3C or 0x3D). Requires a 1 KB frame buffer in SRAM (half of an Arduino Uno’s 2 KB RAM—use U8g2 page mode on tight memory builds).',
    highlights: ['Only 2 data wires (I²C)', 'Ultra-crisp contrast', 'Low current (~15 mA)', 'Works on Uno, ESP32 & Pi'],
    keySpecs: [
      { label: 'Resolution', value: '128 × 64 Monochrome / Dual-Color' },
      { label: 'I²C Address', value: '0x3C (most modules) or 0x3D' },
      { label: 'Frame Buffer RAM', value: '1,024 bytes (1 KB)' },
    ],
    pins: [
      { pin: 'GND / VCC', category: 'power', voltage: '3.3V – 5V', side: 'bottom', meaning: 'Power pins (watch pin order! Some boards swap GND and VCC).', use: 'Double-check silkscreen labels before powering on!' },
      { pin: 'SCL', altName: 'I²C Clock', category: 'comm', voltage: '3.3V–5V I²C', side: 'bottom', meaning: 'Clock signal synchronizing pixel data.', use: 'Connect to A5 (Uno), GPIO22 (ESP32), or GPIO3 (Pi).' },
      { pin: 'SDA', altName: 'I²C Data', category: 'comm', voltage: '3.3V–5V I²C', side: 'bottom', meaning: 'Serial pixel data line.', use: 'Connect to A4 (Uno), GPIO21 (ESP32), or GPIO2 (Pi).' },
    ],
    wiringExample: {
      title: 'Print Live Telemetry on SSD1306 OLED',
      connections: ['VCC → 5V (or 3.3V)', 'GND → GND', 'SCL → A5', 'SDA → A4'],
      language: 'cpp',
      code: `#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
void setup() {
  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  oled.clearDisplay(); oled.setTextColor(WHITE);
  oled.println("CIRCUITLAB 3D"); oled.display();
}`,
    },
    commonMistakes: [
      'Assuming VCC/GND pin order is universal—half of OLED modules start with GND-VCC, the other half VCC-GND!',
      'Forgetting to call oled.display() after drawing—nothing appears on screen until the buffer flushes.',
    ],
    bestFor: ['Live sensor readouts', 'Mini oscilloscopes', 'Compact status menus'],
  },
  {
    id: 'relay-5v-module',
    code: 'ACT-04',
    family: 'actuators',
    name: '5V Optocoupled Relay Module',
    shortName: '5V Relay Module',
    subtitle: 'Electrically isolated mechanical switch for high-power DC/AC loads',
    status: 'GUIDE',
    voltageLogic: '5V Coil · Isolated COM/NO/NC',
    specsSummary: '10A @ 250V AC / 30V DC · Optocoupler + Flyback Diode · Active-LOW Trigger',
    laymanSummary:
      'A relay is an electromagnet that flips a heavy-duty physical switch with an audible "click"—allowing a tiny 5V Arduino pin to safely turn a 12V water pump or AC lamp on and off without electrical contact between the two circuits.',
    technicalOverview:
      'Includes an optical isolator (PC817), driver transistor, and flyback diode across the 5V (~70 mA) relay coil. Most breakout modules are Active-LOW (sending LOW turns the relay ON).',
    highlights: ['Full galvanic isolation', 'Handles pumps, lamps & solenoids', 'Built-in flyback protection', 'COM / NO / NC terminals'],
    keySpecs: [
      { label: 'Coil Supply', value: '5V DC (~70 mA per channel)' },
      { label: 'Switch Rating', value: '10A @ 250V AC or 30V DC' },
      { label: 'Trigger Polarity', value: 'Usually Active-LOW (LOW = Closed)' },
    ],
    pins: [
      { pin: 'VCC / GND', category: 'power', voltage: '5V / 0V', side: 'left', meaning: 'Powers the internal 5V electromagnet coil.', use: 'Connect to 5V supply.' },
      { pin: 'IN', altName: 'Trigger Signal', category: 'digital', voltage: '3.3V–5V Logic', side: 'left', meaning: 'Switches the relay coil ON/OFF.', use: 'Connect to any digital pin (e.g., D7).' },
      { pin: 'COM', altName: 'Common Terminal', category: 'special', voltage: 'Isolated Load', side: 'right', meaning: 'Center moving switch contact.', use: 'Wire the incoming live/positive power line of your pump or lamp here.' },
      { pin: 'NO', altName: 'Normally Open', category: 'special', voltage: 'Isolated Load', side: 'right', meaning: 'Disconnected when relay is OFF; connects to COM when relay clicks ON.', use: 'Most common terminal: load stays OFF by default until your code turns it ON.' },
      { pin: 'NC', altName: 'Normally Closed', category: 'special', voltage: 'Isolated Load', side: 'right', meaning: 'Connected to COM when OFF; opens when relay turns ON.', use: 'Fail-safe circuits that must stay powered unless tripped.' },
    ],
    wiringExample: {
      title: 'Switch a 12V Water Pump Safely via Relay COM/NO',
      connections: ['Arduino D7 → IN · 5V → VCC · GND → GND', '12V (+) → COM · NO → Pump (+) · Pump (−) → 12V (−)'],
      language: 'cpp',
      code: `void setup() { pinMode(7, OUTPUT); digitalWrite(7, HIGH); } // Start OFF (Active-LOW)
void loop() {
  digitalWrite(7, LOW);  delay(3000); // Pump ON for 3s
  digitalWrite(7, HIGH); delay(5000); // Pump OFF
}`,
    },
    commonMistakes: [
      'Using a mechanical relay for rapid PWM dimming—mechanical contacts wear out and cannot switch at 490 Hz (use a MOSFET instead!).',
      'Touching exposed AC mains screw terminals without an insulated enclosure.',
    ],
    bestFor: ['Water pumps & irrigation', 'AC smart-home lamps (enclosed)', 'High-current 12V solenoids'],
  },
  {
    id: 'led-5mm',
    code: 'ACT-05',
    family: 'actuators',
    name: '5mm Through-Hole Domed LED',
    shortName: '5mm Domed LED',
    subtitle: 'Light-emitting diode with real forward voltage & current limits',
    status: 'LIVE',
    voltageLogic: 'Vf 1.9V–3.2V · 20 mA nom',
    specsSummary: 'Red 1.9V · Green 2.2V · Blue/White 3.0V · Polarized (Anode + / Cathode −)',
    laymanSummary:
      'A one-way electrical valve that glows when current flows from its long leg (Anode +) to its short flat-side leg (Cathode −). Because it has almost zero internal resistance once lit, it ALWAYS needs a series resistor to stop it from burning out.',
    technicalOverview:
      'Semiconductor P-N junction diode governed by forward voltage drop Vf. Series current follows I = (V_supply − V_f) / R. Exceeding ~40 mA overheats the bond wire—simulated live in CircuitLab 3D.',
    highlights: ['Live in 3D Workbench', 'Real mA current physics', 'Overcurrent fault >42 mA', 'PWM brightness dimming'],
    keySpecs: [
      { label: 'Forward Voltage (Vf)', value: 'Red 1.9V · Green 2.2V · Blue 3.0V' },
      { label: 'Nominal / Max Current', value: '10–20 mA ideal (30–40 mA max)' },
      { label: 'Resistor Formula', value: 'R = (Vs − Vf) / I (e.g. 220Ω @ 5V)' },
    ],
    pins: [
      { pin: 'Anode (+)', altName: 'Longer Leg', category: 'power', voltage: 'Positive Input', side: 'bottom', meaning: 'Positive current entry terminal.', use: 'Connect toward the GPIO pin or +5V (via a 220Ω–330Ω resistor).' },
      { pin: 'Cathode (−)', altName: 'Shorter Leg / Flat Rim', category: 'ground', voltage: 'Return to GND', side: 'bottom', meaning: 'Negative current exit terminal (marked by flat edge on plastic rim).', use: 'Connect to GND rail.' },
    ],
    wiringExample: {
      title: 'Safe 12.7 mA Red LED Circuit (Live in 3D Lab 01)',
      connections: ['D13 → 220Ω Resistor → LED Anode (+)', 'LED Cathode (−) → GND'],
      language: 'cpp',
      code: `// I = (5.0V - 1.9V) / 220Ω ≈ 14 mA (safe & bright!)
pinMode(13, OUTPUT);
digitalWrite(13, HIGH);`,
    },
    commonMistakes: [
      'Plugging the LED in backward—it will not break at 5V, it simply stays dark because diodes block reverse current.',
      'Omitting the series resistor—draws >100 mA and triggers an overcurrent fault in both real hardware and CircuitLab 3D.',
    ],
    bestFor: ['Status & logic indicators', 'Learning Ohm’s Law & PWM', 'Live testing in CircuitLab 3D'],
  },

  // ========================== PASSIVES & PROTOTYPING ==========================
  {
    id: 'breadboard-400',
    code: 'PAS-01',
    family: 'passives',
    name: '400-Tie-Point Solderless Breadboard',
    shortName: '400-Tie Breadboard',
    subtitle: 'Reusable plug-and-play prototyping matrix with hidden copper bus clips',
    status: 'LIVE',
    voltageLogic: 'Up to 5A / 36V Prototype',
    specsSummary: '30 Columns (a–e, f–j) · 4 Power Rails (+ / −) · 2.54 mm (0.1") Pitch',
    laymanSummary:
      'Lets you build and rewire circuits in seconds with zero soldering. Underneath the plastic holes are hidden metal spring clips that automatically join holes together into electrical buses.',
    technicalOverview:
      'Divided into two outer horizontal Power Rails (+ and − running across columns) and 60 inner vertical 5-hole terminal strips (a–e on the top half, f–j on the bottom half) separated by an insulating center DIP ravine.',
    highlights: ['Live in 3D Workbench', '5-hole vertical strips', 'Horizontal +/− rails', 'Center IC straddle trench'],
    keySpecs: [
      { label: 'Hole Spacing', value: '2.54 mm (0.1 inch standard DIP)' },
      { label: 'Terminal Strips', value: '30 cols × 2 halves (a–e & f–j isolated)' },
      { label: 'Power Rails', value: 'Top (+, −) and Bottom (+, −) buses' },
    ],
    pins: [
      { pin: 'Red (+) Rail', category: 'power', voltage: 'Horizontal Bus', side: 'left', meaning: 'All 25 holes along the red stripe are electrically connected together.', use: 'Distribute 5V or 3.3V across the whole breadboard.' },
      { pin: 'Blue (−) Rail', category: 'ground', voltage: 'Horizontal Bus', side: 'left', meaning: 'All 25 holes along the blue stripe are electrically connected together.', use: 'Shared common GND rail for every component.' },
      { pin: 'Rows a–e / f–j', altName: '5-Hole Column Strips', category: 'digital', voltage: 'Vertical 5-Hole Clip', side: 'right', meaning: 'In any column (e.g. Col 7), holes a–e share one metal clip, while f–j share a separate clip.', use: 'Plug two component legs into the same 5-hole strip to join them without a wire.' },
      { pin: 'Center Trench', altName: 'DIP Ravine', category: 'special', voltage: 'Insulated Gap', side: 'bottom', meaning: 'Electrically separates row e from row f.', use: 'Straddle DIP chips, tactile buttons, and Arduino Nanos across this trench so opposite pins never short!' },
    ],
    wiringExample: {
      title: 'How Series Connection Works on a Breadboard',
      connections: [
        'Arduino D13 → Hole 7a (connects to 7b–7e)',
        '220Ω Resistor spans 7b → 11b (bridges Col 7 to Col 11)',
        'LED Anode in 11c, Cathode in Blue (−) rail',
      ],
      language: 'text',
      code: `[Col 7: a-e] ──( 220Ω )── [Col 11: a-e] ──( LED )── [Blue GND Rail]`,
    },
    commonMistakes: [
      'Plugging both legs of a resistor or LED into the SAME 5-hole column (e.g. 7a and 7c)—that shorts the component out!',
      'Forgetting that top power rails and bottom power rails are NOT automatically linked unless you add jumper wires.',
    ],
    bestFor: ['Zero-solder prototyping', 'Testing circuits in CircuitLab 3D', 'Learning nodal connections'],
  },
  {
    id: 'resistor-axial',
    code: 'PAS-02',
    family: 'passives',
    name: 'Carbon-Film Axial Resistor (1/4W)',
    shortName: 'Axial Resistor',
    subtitle: 'Limits current, divides voltage, and stabilizes floating digital inputs',
    status: 'LIVE',
    voltageLogic: 'Passive · Non-Polarized · 0.25W',
    specsSummary: 'EIA 4-Band Color Code · 220Ω / 330Ω / 1kΩ / 10kΩ · ±5% Tolerance',
    laymanSummary:
      'Think of a resistor as a narrow pipe that controls how much electrical current can rush through a wire—protecting LEDs from burning out and keeping button pins from picking up random static noise.',
    technicalOverview:
      'Obeys Ohm’s Law (V = I × R) and dissipates heat P = I²R (stay under 0.25W for 1/4W parts). The first two colored bands are digits, the 3rd band is the multiplier (×10ⁿ), and the 4th (gold) is ±5% tolerance.',
    highlights: ['Live in 3D Workbench', 'Click in 3D to swap Ω', 'EIA 4-band color code', 'Current limit & pull-downs'],
    keySpecs: [
      { label: '220Ω (Red-Red-Brown)', value: 'Standard 5V LED current limiter (~13 mA)' },
      { label: '1kΩ (Brown-Black-Red)', value: 'Dim LEDs, transistor base, 5V→3.3V divider' },
      { label: '10kΩ (Brown-Black-Orange)', value: 'Button pull-up / pull-down & LDR dividers' },
      { label: 'Polarity', value: 'NONE — works in either direction' },
    ],
    pins: [
      { pin: 'Lead A / Lead B', altName: 'Symmetric Terminals', category: 'digital', voltage: 'Non-Polarized', side: 'bottom', meaning: 'Identical conductive leads—direction does not matter.', use: 'Place across two DIFFERENT breadboard columns or from a column to a power/GND rail.' },
    ],
    wiringExample: {
      title: '10kΩ Pull-Down Stabilizing a Pushbutton on D2',
      connections: ['5V → Pushbutton → Node D2', 'Node D2 → 10kΩ Resistor → GND'],
      language: 'text',
      code: `Button Open:   D2 pulled cleanly to 0V through 10kΩ (no floating noise)
Button Closed: D2 jumps to 5.0V (only 0.5 mA flows through 10kΩ)`,
    },
    commonMistakes: [
      'Plugging both resistor leads into the same vertical 5-hole breadboard strip (completely bypasses the resistor).',
      'Using a 10kΩ resistor on a bright indicator LED (it will barely glow at 0.3 mA) or a 10Ω resistor (burns out the LED).',
    ],
    bestFor: ['LED current limiting', 'Pull-down / pull-up networks', '5V to 3.3V signal dividers'],
  },
  {
    id: 'tactile-switch',
    code: 'PAS-03',
    family: 'passives',
    name: '6×6mm 4-Pin Tactile Pushbutton',
    shortName: 'Tactile Pushbutton',
    subtitle: 'Momentary SPST mechanical switch built to straddle breadboard trenches',
    status: 'LIVE',
    voltageLogic: 'Passive Switch · 50 mA max',
    specsSummary: 'SPST Momentary · 4 Legs (2 Paired Rails) · Needs Pull-Up or Pull-Down',
    laymanSummary:
      'A crisp clicky button that closes a circuit only while pressed. Its 4 legs trick almost every beginner: two pairs of legs are ALWAYS connected inside, and pressing the cap bridges the gap between the two pairs.',
    technicalOverview:
      'Internal metal bridges permanently tie legs (1–2) and (3–4). Pressing the dome shorts (1–2) to (3–4). Always pair with internal INPUT_PULLUP or an external 10kΩ pull-down resistor so the GPIO never floats.',
    highlights: ['Live clickable in 3D', 'Latch toggle in workbench', 'Learn the 4-leg bridge trap', 'Pairs with INPUT_PULLUP'],
    keySpecs: [
      { label: 'Internal Connection', value: 'Top pair bridged · Bottom pair bridged' },
      { label: 'Safe Wiring Trick', value: 'Wire diagonally opposite corners!' },
      { label: 'Debounce Time', value: '15–50 ms software debounce' },
    ],
    pins: [
      { pin: 'Legs 1 & 2 (Side A)', category: 'digital', voltage: 'Internally Connected', side: 'left', meaning: 'Always shorted together inside the switch body.', use: 'Connect one side to GPIO pin D2 (and 10kΩ pull-down to GND).' },
      { pin: 'Legs 3 & 4 (Side B)', category: 'digital', voltage: 'Internally Connected', side: 'right', meaning: 'Bridged to Side A only while button cap is pressed.', use: 'Connect to +5V (with pull-down) or GND (with INPUT_PULLUP).' },
    ],
    wiringExample: {
      title: 'Zero-Resistor Wiring Using Arduino INPUT_PULLUP',
      connections: ['Button Diagonal Leg 1 → Arduino D2', 'Button Diagonal Leg 4 → GND'],
      language: 'cpp',
      code: `void setup() { pinMode(2, INPUT_PULLUP); } // Reads HIGH normally, LOW when pressed
void loop() {
  if (digitalRead(2) == LOW) { /* Button is pressed! */ }
}`,
    },
    commonMistakes: [
      'Rotating the 4-pin button 90° and connecting wires to two legs that are ALREADY permanently shorted internally.',
      'Leaving the GPIO pin with no pull-up or pull-down resistor—causes random phantom triggers when your hand gets near the wire.',
    ],
    bestFor: ['User inputs & resets', 'Menu navigation', 'Live testing in CircuitLab 3D'],
  },
  {
    id: 'transistor-mosfet',
    code: 'PAS-04',
    family: 'passives',
    name: 'NPN Transistor (2N2222) & Logic MOSFET (IRLZ44N)',
    shortName: 'Transistor & MOSFET',
    subtitle: 'Silent solid-state electronic switches for heavy loads & high-speed PWM',
    status: 'GUIDE',
    voltageLogic: 'Low-Side Switch (0.6A – 47A)',
    specsSummary: '2N2222 NPN (E-B-C, 600 mA) · IRLZ44N Logic MOSFET (G-D-S, 55V / 47A)',
    laymanSummary:
      'An electronic faucet: a whisper-tiny signal from an Arduino or ESP32 pin opens the valve so a massive 12V LED strip, solenoid, or DC motor can draw amps straight from a power supply—at thousands of switches per second with zero clicking.',
    technicalOverview:
      'Use an NPN BJT (2N2222/BC547) with a 1 kΩ Base resistor for loads up to ~500 mA, or a logic-level N-channel MOSFET (IRLZ44N / AO3400) with a 10 kΩ Gate pull-down for multi-amp PWM loads. Always add a flyback diode (1N4007) across inductive motors/relays.',
    highlights: ['Switches amps from 1 GPIO pin', 'Supports fast PWM dimming', 'E-B-C vs G-D-S pinouts', 'Flyback diode rule'],
    keySpecs: [
      { label: '2N2222 NPN (BJT)', value: 'Current-controlled · needs 1kΩ Base resistor' },
      { label: 'IRLZ44N (Logic MOSFET)', value: 'Voltage-controlled · full ON at 3.3V–5V Gate' },
      { label: 'Inductive Protection', value: '1N4007 flyback diode reverse-biased across motor' },
    ],
    pins: [
      { pin: 'Base (B) / Gate (G)', altName: 'Control Input', category: 'pwm', voltage: '3.3V–5V Logic', side: 'left', meaning: 'Control terminal connected to your microcontroller GPIO.', use: 'Use 1kΩ series resistor on NPN Base, or 220Ω series + 10kΩ pull-down on MOSFET Gate.' },
      { pin: 'Collector (C) / Drain (D)', altName: 'Load Negative', category: 'special', voltage: 'Load Voltage (e.g. 12V)', side: 'right', meaning: 'Connects to the NEGATIVE side of your LED strip, buzzer, or motor.', use: 'Low-side switching: +12V → Load → Collector/Drain.' },
      { pin: 'Emitter (E) / Source (S)', altName: 'Ground Return', category: 'ground', voltage: '0V GND', side: 'bottom', meaning: 'Return path straight to common ground.', use: 'Connect directly to shared Power Supply GND + MCU GND.' },
    ],
    wiringExample: {
      title: 'PWM Dim a 12V LED Strip Using an IRLZ44N MOSFET',
      connections: ['Arduino D9 → 220Ω → Gate (with 10kΩ Gate-to-GND)', '12V (+) → LED Strip (+) · Strip (−) → Drain', 'Source → Common GND'],
      language: 'cpp',
      code: `// Smooth silent PWM dimming of a high-power 12V LED strip!
analogWrite(9, 128); // 50% brightness with almost zero heat`,
    },
    commonMistakes: [
      'Buying a standard IRF540/IRFZ44N instead of logic-level IRLZ44N—standard MOSFETs need 10V at the Gate and overheat at 3.3V/5V.',
      'Skipping the flyback diode across a DC motor or solenoid—inductive kickback spikes >100V and kills the transistor.',
    ],
    bestFor: ['12V LED strip dimming', 'High-current DC motors & fans', 'Solenoids & active buzzers'],
  },
  {
    id: 'capacitors-guide',
    code: 'PAS-05',
    family: 'passives',
    name: 'Ceramic (0.1 µF) & Electrolytic (100 µF) Capacitors',
    shortName: 'Capacitors',
    subtitle: 'Mini energy reservoirs that smooth power noise and filter signals',
    status: 'GUIDE',
    voltageLogic: 'Ceramic: Non-Polar · Electrolytic: Polarized!',
    specsSummary: '0.1 µF (104) Decoupling · 100–1000 µF Bulk Rail Smoothing · τ = R × C',
    laymanSummary:
      'Think of a capacitor as a tiny super-fast rechargeable water tank on your power rail: when a Wi-Fi chip or servo suddenly gulps current, the capacitor supplies it instantly so the voltage doesn’t dip and crash your microcontroller.',
    technicalOverview:
      'Stores charge Q = C × V. Small 0.1 µF ("104") ceramic discs suppress high-frequency digital switching noise right beside IC power pins, while large aluminum electrolytic cans (100 µF–1000 µF) absorb heavy servo/motor current surges.',
    highlights: ['Stops mysterious MCU resets', '0.1 µF decoupling rule', 'Polarized stripe warning', 'RC timing & filtering'],
    keySpecs: [
      { label: '0.1 µF Ceramic ("104")', value: 'Non-polarized · place next to every IC VCC/GND' },
      { label: '100–470 µF Electrolytic', value: 'POLARIZED · white stripe = Negative (−)' },
      { label: 'Voltage Rating Rule', value: 'Pick ≥2× rail voltage (e.g. 16V cap on 5V rail)' },
    ],
    pins: [
      { pin: 'Positive (+)', altName: 'Longer Lead (Electrolytic)', category: 'power', voltage: '≤ Rated Voltage', side: 'bottom', meaning: 'Connects to the higher voltage rail (e.g. +5V).', use: 'Place across +5V and GND near servos, NeoPixels, or ESP32 modules.' },
      { pin: 'Negative (−)', altName: 'White Stripe / Shorter Lead', category: 'ground', voltage: '0V GND', side: 'bottom', meaning: 'Marked clearly with a bright white/grey minus stripe on the can.', use: 'Connect to GND.', caution: 'Installing an electrolytic capacitor backwards makes it heat up and POP!' },
    ],
    wiringExample: {
      title: 'Stabilize an ESP32 or Servo Power Rail',
      connections: ['470 µF Electrolytic (+) → +5V rail, (−) stripe → GND rail', '0.1 µF Ceramic directly across IC VCC and GND pins'],
      language: 'text',
      code: `RC Time Constant (Hardware Debounce / Low-Pass Filter):
τ = R × C   →   10 kΩ × 0.1 µF = 1 ms smoothing time`,
    },
    commonMistakes: [
      'Installing an electrolytic capacitor backwards—causes bulging, smoke, or popping.',
      'Omitting a 100–470 µF capacitor on ESP8266/ESP32/servo breadboards and wondering why the chip randomly reboots.',
    ],
    bestFor: ['Eliminating Wi-Fi / servo brownouts', 'Hardware button debouncing', 'Audio & sensor noise filtering'],
  },
];
