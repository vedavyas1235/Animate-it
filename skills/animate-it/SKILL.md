---
name: animate-it
description: Convert any HTML animation file locally into a maximum-clarity Studio MP4 video with automatic duration detection (up to 20 min). Defaults to 1080p at 30 FPS and supports 720p, 1080p, 1440p/2K, 4K, custom FPS (24/30/60+), duration overrides, and portrait/landscape orientation. Trigger when the user calls /animate-it or asks to convert or export an HTML file to MP4.
---

# Animate It (Local Studio-Hybrid HTML → MP4)

Convert a standalone `.html` animation (Canvas, WebGL, Three.js, GSAP, Anime.js, CSS animations, SVG, custom fonts, DOM layouts) directly on the user's local machine into a lossless-frame, deterministic **MP4** video.

It uses **one single maximum-clarity pipeline**:
- **Full Virtual Clock (`TIME_SHIM`):** Locks `Date`, `performance.now`, `requestAnimationFrame`, `setTimeout`, `setInterval`, CSS `document.getAnimations()`, GSAP, and Anime.js so zero frames are dropped.
- **Lossless PNG Pipe + Retina HiDPI Scaling:** Captures lossless PNG frames at `deviceScaleFactor` scaling (`1080p` logical viewport with `2x` HiDPI at `4K`) and streams directly to FFmpeg via `image2pipe`.
- **Hardware GPU Encoding:** Automatically uses `h264_nvenc` / `h264_amf` / `h264_qsv` if supported on the machine, falling back cleanly to high-clarity CPU `libx264` (`-crf 15`).

---

## Step 1: Verify Runtime Dependencies

The renderer script lives in `scripts/render.mjs` next to this `SKILL.md` and requires `puppeteer-core` and `ffmpeg-static` in `scripts/node_modules`.
- Check whether `scripts/node_modules` exists inside this skill directory.
- If it is missing, **do not silently fetch packages at runtime** — ask the user first before running the one-time lockfile dependency setup documented in `README.md` (`skills/animate-it/scripts`), or ask them to run it directly.

*(Uses `puppeteer-core` with the user's already-installed Chrome, Edge, Chromium, or Brave browser — no extra Chromium download — plus bundled `ffmpeg-static`.)*

---

## Step 2: Parse Export Specifications

Unless the user explicitly asks for different settings, **always use these defaults**:
- **Duration:** `--duration auto` (auto-detects duration from GSAP timelines, CSS/Web Animations, `<video>`/`<audio>`, or explicit JS metadata up to `1200s` / 20 minutes; falls back to `10s` if the HTML is an endless procedural loop)
- **Resolution:** `--resolution 1080p` (`1920×1080`)
- **Frame rate:** `--fps 30`
- **Orientation:** `--orientation landscape`

Map natural-language user requests directly to CLI flags:

| User Request Example | Flags to Pass |
| :--- | :--- |
| *"Convert `hero.html` to MP4"* (no extra specs) | `--input hero.html` *(uses `1080p`, `30` FPS, `auto` duration)* |
| *"Export this in 720p 60 FPS"* | `--input <file.html> --resolution 720p --fps 60` |
| *"Export in 4K 60 FPS"* | `--input <file.html> --resolution 4k --fps 60` |
| *"Export in 4K 30 FPS portrait for 15 seconds"* | `--input <file.html> --resolution 4k --fps 30 --orientation portrait --duration 15` |
| *"Render at 2K for 2 minutes"* | `--input <file.html> --resolution 2k --duration 2m` |

**Supported Options (`scripts/render.mjs`):**
- `-i, --input <path>` — Path to the HTML file (required)
- `-o, --output <path>` — Output `.mp4` path (defaults to `<inputDir>/<inputName>.mp4`)
- `-r, --resolution <preset>` — `720p`, `1080p` (default), `1440p` / `2k`, `4k` / `2160p`
- `-f, --fps <number>` — `1` to `120` (default: `30`)
- `-d, --duration <val>` — `auto` (default) or `1`–`1200` seconds (also accepts `15s`, `2m`, `1m30s`)
- `--fallback-duration <sec>` — Duration used when an infinite procedural loop has no finite end (default: `10`)
- `--orientation <mode>` — `landscape` (default) or `portrait`
- `--chrome <path>` — Optional custom Chrome/Chromium/Edge binary path

---

## Step 3: Run the Conversion & Report Result

Execute the script directly in the local environment (note: on Windows sandboxed environments, headless Chrome / filesystem access outside the project root may require running with full local permissions if blocked):

```bash
node "<path-to-this-skill-dir>/scripts/render.mjs" --input "<file.html>" [options]
```

Once finished:
1. Confirm the output `.mp4` file exists on disk.
2. Report to the user:
   - **Output MP4 path** (clickable file link)
   - **Resolution & Orientation** (e.g. `1920×1080`, `3840×2160`)
   - **FPS & Duration** (mentioning whether duration was auto-detected and from what signal, or user-specified)
   - **Encoder used & file size**