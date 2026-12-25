# Synchronous Generator — 3D Cel-Shaded Vertical Engineering Reel (9:16)

A full-bleed **3D cel-shaded Three.js** 2-minute vertical explainer reel showing how a **synchronous generator** works from end to end—built with **HyperFrames**, **Three.js (WebGL)**, **GSAP**, **Edge TTS**, **Whisper** (exact word timestamps), and **FFmpeg**.

## Download / Watch the Finished Reel (v2.0 — 3D Cel-Shaded Edition)

- **Direct MP4 download (Release v2.0 — 1080×1920, 41.5 MB):** https://github.com/torgut9/synchronous-generator-reel/releases/download/v2.0/reel.mp4
- **Repository file:** [`reel.mp4`](./reel.mp4)
- *(Previous 2D v1.0 archive: https://github.com/torgut9/synchronous-generator-reel/releases/tag/v1.0)*

## What's New in v2.0 (3D Cel-Shaded Edition)

- **Full-Bleed Living 3D World:** Continuous Catmull-Rom spline camera flights across a cutaway suburban house, winding river & mountain-cradled hydroelectric dam, hyperbolic cooling tower, open industrial turbine hall, outdoor substation breaker, transmission pylons, and sunlit city skyline with spinning rooftop A/C units.
- **Live 3D Cutaway Mechanisms:** Spinning helical shaft & 14-blade turbine, salient-pole electromagnet rotor with 3D cyan magnetic flux toroids & cone arrowheads, 6 symmetric upright 3-phase stator coils (`A/B/C`) with spring fly-in, overhead high-bay hall lamps flickering in exact 0 V sync, crimson under-frequency trip strobe, dynamic live-updating 3D `AVR / DC` cabinet display synced to the HUD (`OFF/WEAK` → `4.2–13.8 kV` → `12.4–13.8 kV`), physically blade-tracked `GRID BREAKER` callout, and cel-shaded starburst short-circuit lightning arc.
- **Upgraded Audio & SFX:** Normalized `-14 LUFS` voiceover, light upbeat marimba bed, and frame-synced tactile SFX (wall switch snap, bulb pop & chime, `0:28–0:32` voltage ramp riser, `0:52–0:55` droop alarm, `1:21–1:24` governor valve ratchet & pressurized steam hiss, `1:38–1:40` short-circuit crackle, sync chimes, and closing chime).

## Specs

- **Resolution:** `1080 × 1920` (9:16 vertical)
- **Frame Rate:** `30 fps` (3,600 deterministic frames)
- **Duration:** `120.0 s` (2:00)
- **Video / Audio:** H.264 High (`yuv420p`, bt709, `+faststart`, ~2.7 Mbps) + AAC-LC 48 kHz stereo (192 kbps) — `41.5 MB`
- **Captions:** Top-center word-by-word Whisper-synced captions (white base, yellow active word, red problem/warning phrases)

## Chapters

1. `0:00` — **Hook:** *What Spins Your Lights?* (Cutaway house switch & bulb → aerial flight over river & hydro dam into power plant)
2. `0:07` — **Rotor & Stator:** Spinning magnet inside copper wire loops → live AC oscilloscope
3. `0:19` — **DC Excitation:** Replacing weak permanent magnets with a controllable field winding & live-updating 3D `AVR / DC` exciter
4. `0:34` — **3-Phase Power:** Eliminating single-coil zero-crossing flicker with 3 coils spaced 120° apart
5. `0:51` — **Synchronous Speed:** Frequency locked to shaft speed (`f = P × RPM / 120`, 2 poles → 3,600 RPM for 60 Hz)
6. `1:12` — **Governor & AVR:** Rooftop A/C load surge → steam valve governor & AVR DC boost holding 60.0 Hz and 13.8 kV
7. `1:33` — **Synchronization:** Out-of-phase short circuit → matching voltage, frequency, and phase angle before cleanly closing the grid breaker
8. `1:48` — **Full System Recap:** Sweeping drone pullback uniting cutaway house, river, hydro dam, power plant, pylons, and glowing city skyline

## Re-Editing with HyperFrames

The complete editable 3D HyperFrames project is inside [`reel/`](./reel/):

```bash
cd reel
hyperframes preview
hyperframes render --fps 30 --quality delivery --output ../reel.mp4
```
