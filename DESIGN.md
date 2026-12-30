# DESIGN.md — CircuitLab 3D (Component 01: Arduino Uno R3)

## 1. Concept & Physical Metaphor
**CircuitLab 3D** is an interactive 3D electronics workbench and cycle-accurate microcontroller laboratory.
Its visual identity fuses **Teenage Engineering / Braun anodized lab instrumentation** with a **precision anti-static ESD electronics workbench**.

- **Physical World:** Matte anodized aluminum instrument housing (`#ECEAE4`) with micro-grain texture, recessed graphite OLED/oscilloscope wells (`#111417`), precision 1px technical hairlines, physical micro-switches with tactile travel, and a dark matte ESD cutting mat (`#1A1E22`) under soft architectural studio lighting where the authentic **Arduino Teal PCB (`#007D84`)**, brushed nickel USB-B shroud, gold-plated ICSP pins, and live glowing SMD LEDs command 100% of the visual focus.
- **Signature Moment:** A dimensionally accurate (68.6 × 53.4 mm) interactive 3D Arduino Uno R3 executing **real ATmega328P machine code at 16 MHz** via `avr8js` the instant the page opens — with glowing `ON`/`L`/`TX`/`RX` SMD LEDs, a physically clickable 3D Reset switch, hoverable/probable 3D header pins, a live 60fps Logic Analyzer, and an in-browser Arduino C++ → AVR compiler.

## 2. Color Architecture
- `--chassis`: `#ECEAE4` (Warm matte anodized aluminum shell & docked panels)
- `--chassis-elevated`: `#F6F5F1` (Raised tactile keycaps, cards, segmented rails)
- `--chassis-recessed`: `#E0DDD5` (Recessed button tracks, input wells)
- `--border`: `rgba(18, 21, 24, 0.12)` (1px precision technical hairlines)
- `--border-strong`: `rgba(18, 21, 24, 0.22)`
- `--ink`: `#14171A` (Deep technical graphite ink)
- `--ink-muted`: `#5B626A` (Secondary technical labels & indices)
- `--well-bg`: `#121518` (Recessed OLED serial monitor, code well, oscilloscope & 3D ESD stage)
- `--well-ink`: `#E6ECEF`
- `--accent`: `#E85D2A` (Safety-orange lab hardware action / run / active probe accent)
- `--arduino-teal`: `#00828A` (Authentic Arduino Uno R3 PCB solder mask & status accent)
- `--led-green`: `#22E57A` (`ON` power LED / HIGH logic rail)
- `--led-amber`: `#FF9B1A` (`L` Pin 13 / `TX` / `RX` SMD LED glow)

## 3. Typography
- **Display / Hardware Labels:** `Space Grotesk` (Google Fonts) — crisp geometric technical headings, tight tracking (`-0.03em`).
- **UI Body:** `DM Sans` — high legibility across controls and inspection panels.
- **Telemetry / Pinout / Code / Registers:** `JetBrains Mono` with `font-variant-numeric: tabular-nums`.

## 4. Layout & Surface Discipline
- Full-viewport (`100svh`, zero accidental page overflow) split workbench:
  - **Top Hardware Transport Strip (52px):** Brand identifier, `COMPONENT 01 // ARDUINO UNO R3` badge, tactile Run/Pause/Reset/Step switches, live 16 MHz cycle counter, and 3D camera angle switcher (`ISO`, `TOP`, `SIDE`, `MACRO`).
  - **Primary 3D ESD Workbench Stage (~62–66% width on desktop):** Full-bleed WebGL 3D canvas with soft contact shadows, procedural ESD grid mat, floating bottom-left HUD pill for quick board interaction hints (click Reset button, click/hover pins, drag to orbit), and live floating pin inspector tooltip when hovering any of the 32 pins.
  - **Right Docked Instrument Console (420px on desktop, collapsible drawer on mobile):** Segmented tabs with `motion/react` `layoutId` spring indicator:
    1. **SKETCH** — Live Arduino C++ editor, 5 curated presets, Compile & Flash to AVR Flash, Upload Raw `.HEX` support, real compiled byte telemetry.
    2. **SCOPE & SERIAL** — Real-time 60fps Canvas Logic Analyzer (4 assignable channels with live edge capture) + live `USART0` Serial Monitor with interactive TX input box.
    3. **PINS & CPU** — Full 32-pin interactive matrix (click to highlight in 3D, toggle virtual HIGH/LOW inputs, adjust A0–A5 voltage sliders) + live ATmega328P register bank (`PC`, `SP`, `SREG`, `DDRB/PORTB`, `DDRD/PORTD`, `DDRC/PORTC`).

## 5. Tactile Materiality & Motion Rules
- Every raised button has top specular highlight (`inset 0 1px 0 rgba(255,255,255,0.85)`), bottom lip shadow, and physical `translateY(1px)` press depression.
- Recessed dark instrument screens (Code Editor, Serial Monitor, Logic Analyzer) sit inside inset glass bezels (`inset 0 2px 8px rgba(0,0,0,0.6)`).
- Subtle 3% monochrome surface grain across anodized panels.
- Critically damped springs (`stiffness: 420, damping: 34`) for tab pills and panel drawers.
- Zero dead idle screens: On initial load, the Arduino Uno R3 boots immediately and runs the `01 · Blink + Serial Heartbeat` AVR binary live at 16 MHz.
