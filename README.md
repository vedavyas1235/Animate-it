# Animated Skills 🎬⚡

An open, cross-agent **HTML-to-MP4 Skill** for **Claude Code** and **Antigravity**.  
Install directly from GitHub, point your AI agent at any `.html` animation file, and export maximum-clarity Studio MP4 videos **100% locally on your machine**.

---

## ✨ Features

* **Single Maximum-Clarity Engine (Studio Hybrid):** No blurry canvas-only hacks or broken DOM snapshots. Uses headless Chrome/Edge + full `TIME_SHIM` virtual clock + lossless PNG streaming into FFmpeg.
* **GPU Hardware Acceleration:** Automatically probes and uses `h264_nvenc` (NVIDIA), `h264_amf` (AMD), or `h264_qsv` (Intel), with crisp CPU `libx264` (`-crf 15`) fallback.
* **Smart Auto-Duration (Up to 20 Minutes):** Automatically detects timeline length from GSAP (`globalTimeline`), CSS/Web Animations (`document.getAnimations()`), `<video>`/`<audio>`, or explicit JS/meta duration constants (up to `1200s`), falling back to `10s` for infinite procedural loops.
* **Smart Defaults + Natural Language Overrides:**
  * **Default:** `1080p` (`1920×1080`), `30 FPS`, `landscape`, `auto` duration.
  * **On-demand overrides:** Simply tell the agent *"Export in 4K 60 FPS"*, *"720p 60 FPS"*, *"4K 30 FPS portrait for 20s"*, etc.
* **Zero Extra Chromium Download:** Reuses your installed Google Chrome or Microsoft Edge via `puppeteer-core` plus bundled `ffmpeg-static`.

---

## 📦 Installation

### Option 1: Skills CLI (Claude Code, Antigravity, Cursor, etc.)
```bash
npx skills add <your-github-username>/<your-repo-name>
```

### Option 2: Manual Install
* **Antigravity (Global):** Copy `skills/animate-it` into `~/.gemini/config/skills/animate-it`
* **Antigravity (Workspace):** Copy `skills/animate-it` into `.agents/skills/animate-it`
* **Claude Code (Global):** Copy `skills/animate-it` into `~/.claude/skills/animate-it`

Then install the tiny script dependencies once:
```bash
npm install --prefix "<installed-skill-path>/scripts"
```
*(Your agent will also run this automatically on first use.)*

---

## 🚀 Usage Examples

Once installed, call `/animate-it` or ask your agent directly:

* *"Use `/animate-it` on `intro.html`"* → Exports `intro.mp4` at **1080p, 30 FPS**, auto-detected duration
* *"Export `hero.html` in 4K 60 FPS"* → Exports `hero.mp4` at **3840×2160 (Retina 2× HiDPI), 60 FPS**
* *"Convert `reel.html` to 720p 60 FPS portrait for 15s"* → Exports `reel.mp4` at **720×1280, 60 FPS, 15s**

### Direct CLI Usage
```bash
node skills/animate-it/scripts/render.mjs --input animation.html --resolution 4k --fps 60
```

---

## 🛠️ Requirements

* **Node.js** 18+
* **Google Chrome**, **Microsoft Edge**, or **Chromium** installed locally