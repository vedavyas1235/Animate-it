<div align="center">

![Animate It — Studio-Hybrid HTML to MP4 Skill](assets/banner.png)

# Animate It

**Turn any standalone `.html` animation into a maximum-clarity Studio MP4 video directly inside Claude Code, Antigravity, OpenCode, Cursor, or your terminal — 100% locally.**

[![Engine](https://img.shields.io/badge/Engine-Studio--Hybrid-6366f1?style=for-the-badge)](skills/animate-it/scripts/render.mjs)
[![Default](https://img.shields.io/badge/Default-1080p%20%40%2030fps-0ea5e9?style=for-the-badge)](#export-defaults--overrides)
[![Max Resolution](https://img.shields.io/badge/Max%20Res-4K%20Retina%20HiDPI-ec4899?style=for-the-badge)](#resolution-presets)
[![License](https://img.shields.io/badge/Runs-100%25%20Local-10b981?style=for-the-badge)](#requirements)

</div>

---

## Why Animate It?

Instead of forcing you to choose between blurry screen-recording hacks and slow cloud uploads, **Animate It** uses **one single maximum-clarity pipeline (Studio-Hybrid)**:

* **Zero Dropped Frames (`TIME_SHIM`):** Locks `Date`, `performance.now`, `requestAnimationFrame`, `setTimeout`, `setInterval`, CSS `document.getAnimations()`, GSAP, and Anime.js to a deterministic virtual clock. Even heavy WebGL, Three.js, Canvas, and `backdrop-filter` scenes render frame-by-frame cleanly.
* **Smart Auto-Duration (Up to 20 Minutes / `1200s`):** Automatically detects the exact animation duration from GSAP timelines, CSS/Web Animations, `<video>`/`<audio>`, or explicit metadata constants — falling back to `10s` for infinite procedural loops.
* **Smart Defaults + Natural Language Overrides:** Runs at **`1080p`, `30 FPS`, `landscape`, `auto` duration** by default, or exports in **`720p`**, **`1440p / 2K`**, **`4K`**, **`60 FPS`**, **`portrait`**, and custom durations whenever you ask.
* **GPU Hardware Acceleration:** Automatically probes `h264_nvenc` (NVIDIA), `h264_amf` (AMD), and `h264_qsv` (Intel) with real driver verification, falling back cleanly to studio-grade CPU `libx264` (`-preset slow -crf 15`).
* **Zero Extra Chromium Download:** Reuses your installed Google Chrome, Microsoft Edge, Chromium, or Brave via `puppeteer-core` + bundled `ffmpeg-static`.

---

## Studio-Hybrid Pipeline

![Studio-Hybrid 4-Stage Pipeline](assets/pipeline.png)

### Sample Export Frame (`1920×1080 @ 30 FPS`, Auto-Detected `4s`, `h264_nvenc`)

![Sample Rendered Frame](assets/sample-render.png)

---

## Installation

### Option 1: Universal One-Line Install (`npx skills`) — Recommended

Works across **Claude Code, Antigravity, OpenCode, Cursor, Codex**, and other Skills CLI-compatible agents:

```bash
npx skills add vedavyas1235/Animate-it
```

Or install **globally** without confirmation prompts:

```bash
npx skills add vedavyas1235/Animate-it -g -y
```

---

### Option 2: Install Per Agent Platform

<details>
<summary><strong>Claude Code</strong></summary>

1. Clone this repository or run the Skills CLI:
   ```bash
   npx skills add vedavyas1235/Animate-it -g -y
   ```
   **OR manual install:**
   * **Global (all projects):** Copy `skills/animate-it` into `~/.claude/skills/animate-it`
     * *Windows:* `%USERPROFILE%\.claude\skills\animate-it`
     * *macOS / Linux:* `~/.claude/skills/animate-it`
   * **Project-only:** Copy `skills/animate-it` into `.claude/skills/animate-it` inside your repo

2. Install the lightweight runtime dependencies once (`puppeteer-core` + `ffmpeg-static`):
   ```bash
   npm install --prefix ~/.claude/skills/animate-it/scripts
   ```

</details>

<details>
<summary><strong>Antigravity (AGY)</strong></summary>

1. Clone this repository or run the Skills CLI:
   ```bash
   npx skills add vedavyas1235/Animate-it -g -y
   ```
   **OR manual install:**
   * **Global (all workspaces):** Copy `skills/animate-it` into `~/.gemini/config/skills/animate-it`
     * *Windows:* `C:\Users\<you>\.gemini\config\skills\animate-it`
     * *macOS / Linux:* `~/.gemini/config/skills/animate-it`
   * **Workspace-only:** Copy `skills/animate-it` into `.agents/skills/animate-it` inside your workspace

2. Install runtime dependencies once:
   ```bash
   npm install --prefix ~/.gemini/config/skills/animate-it/scripts
   ```

</details>

<details>
<summary><strong>OpenCode (and `.agents/skills` Compatible Agents)</strong></summary>

OpenCode discovers skills from both `~/.config/opencode/skills/` and the universal `~/.agents/skills/` convention:

1. **Using Skills CLI:**
   ```bash
   npx skills add vedavyas1235/Animate-it -g -y
   ```
2. **OR manual install for OpenCode:**
   * **Global:** Copy `skills/animate-it` into `~/.config/opencode/skills/animate-it` (or `~/.agents/skills/animate-it`)
   * **Project-only:** Copy `skills/animate-it` into `.opencode/skills/animate-it` (or `.agents/skills/animate-it`)

3. Install runtime dependencies once:
   ```bash
   npm install --prefix ~/.config/opencode/skills/animate-it/scripts
   ```

</details>

<details>
<summary><strong>Standalone / Direct Git Clone (No Agent Needed)</strong></summary>

```bash
git clone https://github.com/vedavyas1235/Animate-it.git
cd Animate-it
npm install --prefix skills/animate-it/scripts
```

Then convert any HTML file directly from your terminal:

```bash
node skills/animate-it/scripts/render.mjs --input path/to/animation.html
```

</details>

> **Note:** When used via an AI agent (`/animate-it`), the agent also checks `scripts/node_modules` automatically and runs `npm install` on first launch if missing.

---

## Usage Examples

Once installed, trigger `/animate-it` or just describe what you want in natural language:

| What You Tell Your Agent | Output Produced |
| :--- | :--- |
| *"Use `/animate-it` on `intro.html`"* | `intro.mp4` at **1080p, 30 FPS**, auto-detected duration |
| *"Export `hero.html` in 720p 60 FPS"* | `hero.mp4` at **1280×720, 60 FPS**, auto-detected duration |
| *"Export `showcase.html` in 4K 60 FPS"* | `showcase.mp4` at **3840×2160 (2× Retina HiDPI), 60 FPS** |
| *"Convert `reel.html` to 1080p 30 FPS portrait for 15s"* | `reel.mp4` at **1080×1920, 30 FPS, 15s** |
| *"Render `explainer.html` in 2K for 2 minutes"* | `explainer.mp4` at **2560×1440, 30 FPS, 120s** |

### Direct CLI Examples

```bash
# Default (1080p, 30 FPS, auto-detected duration up to 20 min)
node skills/animate-it/scripts/render.mjs --input hero.html

# 4K 60 FPS
node skills/animate-it/scripts/render.mjs --input hero.html --resolution 4k --fps 60

# 720p 60 FPS portrait reel, 15 seconds
node skills/animate-it/scripts/render.mjs --input reel.html --resolution 720p --fps 60 --orientation portrait --duration 15

# Endless procedural Canvas/WebGL loop with 20s fallback override
node skills/animate-it/scripts/render.mjs --input particles.html --fallback-duration 20
```

---

## Export Defaults & Overrides

### CLI Options (`skills/animate-it/scripts/render.mjs`)

| Flag | Alias | Default | Description |
| :--- | :--- | :--- | :--- |
| `--input <path>` | `-i` | *(required)* | Input `.html` file path (positional arg also supported) |
| `--output <path>` | `-o` | `<inputDir>/<name>.mp4` | Custom output `.mp4` path |
| `--resolution <preset>` | `-r` | `1080p` | `720p`, `1080p`, `1440p` / `2k`, `4k` / `2160p` |
| `--fps <number>` | `-f` | `30` | Frame rate from `1` to `120` |
| `--duration <val>` | `-d` | `auto` | `auto` or `1`–`1200` seconds (supports `15`, `15s`, `2m`, `1m30s`) |
| `--fallback-duration <sec>` | — | `10` | Duration used when an infinite loop has no finite end |
| `--orientation <mode>` | — | `landscape` | `landscape` (`16:9`) or `portrait` (`9:16`) |
| `--wait <ms>` | — | `150` | Initial settle delay after page load (in ms) |
| `--chrome <path>` | — | auto-detect | Custom Chrome, Edge, Chromium, or Brave executable path |
| `--help` | `-h` | — | Print help text |

### Resolution Presets

| Preset | Landscape Output | Portrait Output | Viewport Strategy |
| :--- | :--- | :--- | :--- |
| `720p` | `1280 × 720` | `720 × 1280` | `1080p` logical viewport + Lanczos downscale |
| `1080p` *(default)* | `1920 × 1080` | `1080 × 1920` | Native `1080p` (`1×` scale) |
| `1440p` / `2k` | `2560 × 1440` | `1440 × 2560` | `1080p` logical viewport at `1.33×` Retina HiDPI |
| `4k` / `2160p` | `3840 × 2160` | `2160 × 3840` | `1080p` logical viewport at `2×` Retina HiDPI |

---

## How Auto-Duration Detection Works

When `--duration auto` (the default) is active, `render.mjs` inspects your HTML animation in priority order (clamped between `1s` and `1200s` / 20 minutes):

1. **Explicit runtime globals / attributes:** `window.__ANIMATE_DURATION__`, `window.ANIMATION_DURATION`, `window.DURATION`, `data-duration` on `<html>` or `<body>`
2. **GSAP:** `gsap.globalTimeline.totalDuration()` (or single-cycle `duration()`)
3. **CSS & Web Animations API:** `document.getAnimations()` maximum finite `endTime` (or single loop cycle)
4. **HTML5 Media:** `<video>` / `<audio>` element durations
5. **Static HTML/JS hints:** `<meta name="duration" content="...">`, `ANIMATION_DURATION`, `TOTAL_DURATION`, `DURATION_SEC`, `VIDEO_DURATION`, `DURATION_MS`
6. **Procedural Fallback:** `--fallback-duration` (`10s` by default) if the animation is an infinite `requestAnimationFrame` loop with no finite end

---

## Repository Structure

```text
Animate-it/
├── assets/
│   ├── banner.png                   # README hero showcase graphic
│   ├── pipeline.png                 # 4-stage Studio-Hybrid architecture diagram
│   └── sample-render.png            # Actual 1080p frame rendered by animate-it
└── skills/
    └── animate-it/
        ├── SKILL.md                 # Cross-agent skill instructions (/animate-it)
        └── scripts/
            ├── package.json         # puppeteer-core + ffmpeg-static
            ├── package-lock.json
            └── render.mjs           # Studio-Hybrid local HTML-to-MP4 engine
```

---

## Requirements & Troubleshooting

* **Node.js `18+`**
* **Google Chrome**, **Microsoft Edge**, **Chromium**, or **Brave** installed locally (auto-detected on Windows, macOS, and Linux — or pass `--chrome <path>`)
* **Relative assets (`./fonts`, `./images`, `./script.js`):** Automatically served via an ephemeral localhost HTTP server so Chromium loads relative files cleanly without `file://` CORS errors
* **Sandboxed AI Terminals:** If your AI agent runs commands inside a restricted sandbox, launching Chrome or accessing files outside the workspace may require running the command with local host permissions
