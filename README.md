# Synchronous Generator — Vertical Engineering Reel (9:16)

An animated 2-minute vertical explainer reel covering how a **synchronous generator** works from end to end—built with **HyperFrames**, **Edge TTS**, **Whisper** (exact word timestamps), and **FFmpeg**.

## Download / Watch the Finished Reel

- **Direct MP4 download (Release v1.0):** https://github.com/torgut9/synchronous-generator-reel/releases/download/v1.0/reel.mp4
- **Repository file:** [`reel.mp4`](./reel.mp4)

## Specs

- **Resolution:** `1080 × 1920` (9:16 vertical)
- **Frame Rate:** `30 fps`
- **Duration:** `120.0 s` (2:00)
- **Video / Audio:** H.264 MP4 + AAC stereo (-14 LUFS voiceover, light upbeat background music bed, frame-synced SFX)
- **Captions:** Word-by-word Whisper-synced captions (white base, yellow active word, red problem/warning phrases)

## Chapters

1. `0:00` — **Hook:** *What Spins Your Lights?*
2. `0:07` — **Rotor & Stator:** Spinning magnet inside copper wire loops → AC
3. `0:19` — **DC Excitation:** Replacing weak permanent magnets with a controllable field winding & exciter
4. `0:34` — **3-Phase Power:** Eliminating single-coil zero-crossings with 3 coils spaced 120° apart
5. `0:51` — **Synchronous Speed:** Frequency locked to shaft speed (`f = P × RPM / 120`, 2 poles → 3,600 RPM for 60 Hz)
6. `1:12` — **Governor & AVR:** Dual automatic controls holding 60.0 Hz and 13.8 kV under sudden city load
7. `1:33` — **Synchronization:** Matching voltage, frequency, and phase angle before closing the grid breaker
8. `1:48` — **Full System Recap:** Turbine → Governor → Exciter/AVR → Rotor → 3-Phase Stator → 60.0 Hz Grid

## Re-Editing with HyperFrames

The full editable HyperFrames project is inside [`reel/`](./reel/):

```bash
cd reel
hyperframes preview
hyperframes render --fps 30 --output ../reel.mp4
```
