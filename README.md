# CircuitLab 3D

An interactive 3D browser-based electronics workbench, real-time circuit simulator, and visual pinout atlas built with React, Three.js / React Three Fiber, Tailwind CSS, and `avr8js`.

## Highlights

- **Real Microcontroller Simulation:** Flash C++ / MicroPython / Python directly onto simulated boards — **Arduino** (Uno R3, Nano, Mega 2560, Leonardo, Uno R4 WiFi), **ESP32** (DevKit V1, S3, C3, CAM), **Raspberry Pi** (Pico, 4B, 5, Zero 2 W), and **STM32** (Blue Pill, Black Pill, Nucleo-64).
- **Real Electrical Circuit Physics:** Nodal voltage & current solver on a 400-tie-point 3D breadboard with live LED forward current/overcurrent detection, `INPUT_PULLUP` physics, 3.3V over-voltage protection warnings, and short-circuit detection.
- **11 Macro-Detailed Sensors & 6 Actuators/Displays:** Potentiometer, LDR, HC-SR501 PIR, HC-SR04 Ultrasonic, DHT22, MQ-2 Gas, MPU-6050 IMU, Capacitive Soil Moisture, KY-037 Sound, TCRT5000 IR Obstacle, GY-BMP280 Barometer, SG90 Servo, Piezo Buzzer, 5V SPDT Relay, SSD1306 OLED, 7-Segment Display, and WS2812B NeoPixel Strip.
- **Live 3D Room Environment (`ENV`):** Dynamically change room lighting (`DAYLIGHT` ↔ `MIDNIGHT`), temperature, humidity, gas ppm, sound dB (+ `CLAP!` pulse), and soil moisture — synced live to both the 3D scene lighting and sensors on the breadboard.
- **Save, Load & Share (`.circuitlab.json`):** Crash-safe auto-save drafts, named browser slots, and single-file JSON export/import to share working circuits with friends.

## Local Development

```bash
npm install
npm run dev
```

## Production Build & Physics Audit

```bash
npx tsx scripts/verify-sim.ts
npm run build
```
