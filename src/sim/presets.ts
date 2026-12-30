export interface SketchPreset {
  id: string;
  index: string;
  name: string;
  tagline: string;
  watchedPins: string[];
  code: string;
}

export const SKETCH_PRESETS: SketchPreset[] = [
  {
    id: 'blink-heartbeat',
    index: '01',
    name: 'Blink + Serial Heartbeat',
    tagline: 'Toggles built-in LED (D13) & streams live cycle telemetry over USART0',
    watchedPins: ['D13', 'D9', 'D10', 'D11'],
    code: `// Component 01: Arduino Uno R3 (ATmega328P @ 16 MHz)
// Runs real compiled AVR machine code inside avr8js

int beat = 0;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(9, OUTPUT);
  Serial.begin(9600);
  Serial.println("=== ARDUINO UNO R3 BOOT OK ===");
  Serial.println("MCU: ATmega328P @ 16MHz");
}

void loop() {
  beat++;
  digitalWrite(LED_BUILTIN, HIGH);
  analogWrite(9, 180);
  Serial.print("[BEAT #");
  Serial.print(beat);
  Serial.println("] D13=HIGH  PWM9=70%");
  delay(450);

  digitalWrite(LED_BUILTIN, LOW);
  analogWrite(9, 32);
  delay(450);
}
`,
  },
  {
    id: 'pwm-breathe',
    index: '02',
    name: '3-Channel Hardware PWM Wave',
    tagline: 'Drives Timer1 (D9, D10) & Timer2 (D11) hardware PWM registers in phase',
    watchedPins: ['D9', 'D10', 'D11', 'D13'],
    code: `// Hardware Timer1 & Timer2 3-Phase PWM Breathing
// Watch D9, D10, D11 on the Logic Analyzer & 3D header pins

int stepVal = 0;
int dir = 12;

void setup() {
  pinMode(9, OUTPUT);
  pinMode(10, OUTPUT);
  pinMode(11, OUTPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Hardware PWM Sweep Active (D9, D10, D11)");
}

void loop() {
  analogWrite(9, stepVal);
  analogWrite(10, 255 - stepVal);
  analogWrite(11, (stepVal + 128) % 256);

  if (stepVal > 128) {
    digitalWrite(LED_BUILTIN, HIGH);
  } else {
    digitalWrite(LED_BUILTIN, LOW);
  }

  stepVal += dir;
  if (stepVal >= 248) {
    dir = -12;
    Serial.println("PWM Peak -> Reversing sweep");
  }
  if (stepVal <= 8) {
    dir = 12;
  }
  delay(35);
}
`,
  },
  {
    id: 'binary-chaser',
    index: '03',
    name: '8-Bit PORTD/B Knight Rider',
    tagline: 'Sweeps logic HIGH across D2–D13 so every 3D header pin lights in sequence',
    watchedPins: ['D13', 'D12', 'D11', 'D8'],
    code: `// 3D Pin Header Scanner (D2 -> D13 -> D2)
// Enable "3D Pin Probes" to watch voltage ripple across the board

void setup() {
  for (int p = 2; p <= 13; p++) {
    pinMode(p, OUTPUT);
  }
  Serial.begin(9600);
  Serial.println("12-Pin Header Scanner Running...");
}

void loop() {
  for (int p = 2; p <= 13; p++) {
    digitalWrite(p, HIGH);
    delay(65);
    digitalWrite(p, LOW);
  }
  Serial.println("Sweep Forward Complete");

  for (int p = 12; p >= 3; p--) {
    digitalWrite(p, HIGH);
    delay(65);
    digitalWrite(p, LOW);
  }
}
`,
  },
  {
    id: 'adc-sensor-read',
    index: '04',
    name: 'Analog ADC Reader (A0 → PWM)',
    tagline: 'Reads live 10-bit ADC on A0 (drag A0 voltage slider in Pins tab!) & drives D9 PWM',
    watchedPins: ['D9', 'D13', 'D6', 'D5'],
    code: `// 10-Bit ADC -> PWM Live Bridge
// Open the "PINS & CPU" tab and drag the A0 Voltage Slider (0-5V)!

void setup() {
  pinMode(9, OUTPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("ADC Monitor Ready. Adjust A0 (0.0V - 5.0V):");
}

void loop() {
  int raw = analogRead(A0);      // 0..1023 from real ATmega328P ADC
  int pwm = raw / 4;             // scale to 0..255
  analogWrite(9, pwm);

  if (raw > 512) {
    digitalWrite(LED_BUILTIN, HIGH);
  } else {
    digitalWrite(LED_BUILTIN, LOW);
  }

  Serial.print("A0 raw=");
  Serial.print(raw);
  Serial.print("  PWM(D9)=");
  Serial.println(pwm);
  delay(280);
}
`,
  },
  {
    id: 'serial-interactive',
    index: '05',
    name: 'Serial Command & Pin Trigger',
    tagline: 'Send "1" or "0" in Serial Monitor or click pin D2 in 3D to toggle D13!',
    watchedPins: ['D2', 'D13', 'D10', 'D11'],
    code: `// Interactive Serial & Digital Input Controller
// Type '1' or '0' in Serial Monitor, OR click D2 in 3D / Pins tab!

int state = 0;

void setup() {
  pinMode(2, INPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(10, OUTPUT);
  Serial.begin(9600);
  Serial.println("Ready! Send '1' (ON), '0' (OFF), or toggle Pin D2:");
}

void loop() {
  if (Serial.available()) {
    int c = Serial.read();
    if (c == '1') {
      state = 1;
      Serial.println("RX -> LED D13 FORCED ON");
    } else if (c == '0') {
      state = 0;
      Serial.println("RX -> LED D13 FORCED OFF");
    }
  }

  int btn = digitalRead(2);
  int active = state || btn;
  digitalWrite(LED_BUILTIN, active);
  analogWrite(10, active ? 220 : 0);
  delay(40);
}
`,
  },
];
