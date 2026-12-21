#!/usr/bin/env node
/**
 * Animate It — Studio-Hybrid Local HTML-to-MP4 Renderer
 *
 * Uses headless Chrome/Edge + deterministic virtual clock (TIME_SHIM) +
 * lossless PNG pipe directly into FFmpeg (with GPU NVENC/AMF/QSV auto-detect
 * and libx264 fallback) for maximum visual clarity.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_DURATION_SEC = 1200; // 20 minutes
const DEFAULT_FALLBACK_DURATION_SEC = 10;

const RESOLUTION_PRESETS = {
  '720p':  { width: 1280, height: 720,  logicalW: 1920, logicalH: 1080, dsf: 1,     scaleOutput: true },
  '1080p': { width: 1920, height: 1080, logicalW: 1920, logicalH: 1080, dsf: 1,     scaleOutput: false },
  '1440p': { width: 2560, height: 1440, logicalW: 1920, logicalH: 1080, dsf: 4 / 3, scaleOutput: true },
  '2k':    { width: 2560, height: 1440, logicalW: 1920, logicalH: 1080, dsf: 4 / 3, scaleOutput: true },
  '4k':    { width: 3840, height: 2160, logicalW: 1920, logicalH: 1080, dsf: 2,     scaleOutput: false },
  '2160p': { width: 3840, height: 2160, logicalW: 1920, logicalH: 1080, dsf: 2,     scaleOutput: false },
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm':  'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.mjs':  'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif':  'image/gif',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2':'font/woff2',
  '.ttf':  'font/ttf',
  '.otf':  'font/otf',
  '.mp3':  'audio/mpeg',
  '.wav':  'audio/wav',
  '.mp4':  'video/mp4',
  '.webm': 'video/webm',
};

function printHelp() {
  console.log(`
Animate It — Studio-Hybrid Local HTML-to-MP4 Converter

Usage:
  node render.mjs --input <file.html> [options]

Options:
  -i, --input <path>               Input HTML file path (or pass positionally)
  -o, --output <path>              Output MP4 path (default: <inputDir>/<name>.mp4)
  -r, --resolution <preset>        720p | 1080p | 1440p | 2k | 4k (default: 1080p)
  -f, --fps <number>               Frame rate 1-120 (default: 30)
  -d, --duration <val>             Duration in seconds (e.g. 15, 2m, 1m30s) or "auto" (default: auto, max 1200s / 20m)
      --fallback-duration <sec>    Duration when HTML is an infinite loop (default: 10)
      --orientation <mode>         landscape | portrait (default: landscape)
      --wait <ms>                  Initial settle wait after load in ms (default: 150)
      --chrome <path>              Custom Chrome/Edge executable path
  -h, --help                       Show help
`);
}

function parseDurationValue(raw) {
  if (raw === undefined || raw === null) return 'auto';
  const s = String(raw).trim().toLowerCase();
  if (s === '' || s === 'auto') return 'auto';

  // Supports "1m30s", "2m", "45s", or plain numeric seconds
  const minSec = s.match(/^(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?$/);
  if (minSec && (minSec[1] || minSec[2])) {
    const mins = minSec[1] ? Number(minSec[1]) : 0;
    const secs = minSec[2] ? Number(minSec[2]) : 0;
    return clampDuration(mins * 60 + secs);
  }

  const num = Number(s);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`Invalid duration value: "${raw}". Use "auto" or positive seconds (1-${MAX_DURATION_SEC}).`);
  }
  return clampDuration(num);
}

function clampDuration(sec) {
  return Math.min(MAX_DURATION_SEC, Math.max(1, Number(sec.toFixed(2))));
}

function parseArgs(argv) {
  const opts = {
    input: null,
    output: null,
    resolution: '1080p',
    fps: 30,
    duration: 'auto',
    fallbackDuration: DEFAULT_FALLBACK_DURATION_SEC,
    orientation: 'landscape',
    waitMs: 150,
    chromePath: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };

    if (arg === '-h' || arg === '--help') {
      printHelp();
      process.exit(0);
    } else if (arg === '-i' || arg === '--input') {
      opts.input = next();
    } else if (arg === '-o' || arg === '--output') {
      opts.output = next();
    } else if (arg === '-r' || arg === '--resolution') {
      opts.resolution = next().toLowerCase();
    } else if (arg === '-f' || arg === '--fps') {
      opts.fps = Number(next());
    } else if (arg === '-d' || arg === '--duration') {
      opts.duration = parseDurationValue(next());
    } else if (arg === '--fallback-duration') {
      opts.fallbackDuration = clampDuration(Number(next()));
    } else if (arg === '--orientation') {
      opts.orientation = next().toLowerCase();
    } else if (arg === '--wait') {
      opts.waitMs = Math.max(0, Number(next()) || 0);
    } else if (arg === '--chrome') {
      opts.chromePath = next();
    } else if (!arg.startsWith('-') && !opts.input) {
      opts.input = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!opts.input) {
    throw new Error('Input HTML file is required. Pass --input <file.html>.');
  }
  if (!RESOLUTION_PRESETS[opts.resolution]) {
    throw new Error(`Unsupported resolution "${opts.resolution}". Supported: ${Object.keys(RESOLUTION_PRESETS).join(', ')}`);
  }
  if (!Number.isFinite(opts.fps) || opts.fps < 1 || opts.fps > 120) {
    throw new Error(`Invalid FPS "${opts.fps}". Must be between 1 and 120.`);
  }
  if (opts.orientation !== 'landscape' && opts.orientation !== 'portrait') {
    throw new Error(`Invalid orientation "${opts.orientation}". Use "landscape" or "portrait".`);
  }

  return opts;
}

async function loadDependencies() {
  let puppeteer;
  let ffmpegStaticPath = null;

  try {
    const pptrMod = await import('puppeteer-core');
    puppeteer = pptrMod.default || pptrMod;
  } catch {
    throw new Error(
      `Missing dependency "puppeteer-core" in ${__dirname}. Complete the one-time scripts setup in README.md first.`
    );
  }

  try {
    const ffMod = await import('ffmpeg-static');
    const resolved = ffMod.default || ffMod;
    if (typeof resolved === 'string' && fs.existsSync(resolved)) {
      ffmpegStaticPath = resolved;
    }
  } catch {}

  return { puppeteer, ffmpegStaticPath };
}

function findChromeExecutable(customPath) {
  if (customPath) {
    if (!fs.existsSync(customPath)) throw new Error(`Chrome executable not found at: ${customPath}`);
    return customPath;
  }

  const winLocalAppData = process.platform === 'win32'
    ? path.join(os.homedir(), 'AppData', 'Local')
    : '';

  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        path.join(winLocalAppData, 'Google\\Chrome\\Application\\chrome.exe'),
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        path.join(winLocalAppData, 'Microsoft\\Edge\\Application\\msedge.exe'),
        path.join(winLocalAppData, 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'),
      ]
    : process.platform === 'darwin'
    ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      ]
    : [
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/snap/bin/chromium',
        '/usr/bin/microsoft-edge',
      ];

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }

  // Fallback PATH check on POSIX/Windows
  const whichCmd = process.platform === 'win32' ? 'where' : 'which';
  for (const bin of ['google-chrome', 'chromium', 'chromium-browser', 'chrome', 'msedge']) {
    const r = spawnSync(whichCmd, [bin], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout) {
      const firstLine = r.stdout.split(/\r?\n/).map(s => s.trim()).find(Boolean);
      if (firstLine && fs.existsSync(firstLine)) return firstLine;
    }
  }

  throw new Error(
    'No Chrome/Chromium/Edge browser executable found. Install Google Chrome or Microsoft Edge, or pass --chrome <path>.'
  );
}

function findFfmpegExecutable(ffmpegStaticPath) {
  if (ffmpegStaticPath && fs.existsSync(ffmpegStaticPath)) return ffmpegStaticPath;
  const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (probe.status === 0) return 'ffmpeg';
  throw new Error(
    `No FFmpeg binary found in ${__dirname} or system PATH. Complete the one-time scripts setup in README.md or ensure ffmpeg is on PATH.`
  );
}

function detectWorkingHardwareEncoder(ffmpegBin) {
  let encodersOut = '';
  try {
    const r = spawnSync(ffmpegBin, ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 5000 });
    encodersOut = (r.stdout || '') + (r.stderr || '');
  } catch {
    return null;
  }

  const candidates = ['h264_nvenc', 'h264_amf', 'h264_qsv'].filter(enc => encodersOut.includes(enc));
  for (const enc of candidates) {
    // Verify the GPU driver can actually initialize this encoder with a quick dummy frame
    const test = spawnSync(
      ffmpegBin,
      ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-vframes', '1', '-vcodec', enc, '-f', 'null', '-'],
      { encoding: 'utf8', timeout: 6000 }
    );
    if (test.status === 0) {
      return enc;
    }
  }

  return null;
}

// Virtual Clock + Animation Scrubbing Shim (Studio-Hybrid)
const TIME_SHIM = `
(function () {
  if (window.__ANIMATE_IT_SHIM__) return;
  window.__ANIMATE_IT_SHIM__ = true;

  // Ensure WebGL canvases retain backbuffer for screenshot capture
  var __origGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, options) {
    if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
      options = Object.assign({}, options || {}, { preserveDrawingBuffer: true });
    } else if (type === '2d') {
      options = Object.assign({}, options || {}, { willReadFrequently: true });
    }
    return __origGetContext.call(this, type, options);
  };

  var vtime = 0;

  var _origDate = Date;
  function FakeDate() {
    if (!(this instanceof FakeDate)) return new _origDate(Math.floor(vtime)).toString();
    if (arguments.length === 0) return new _origDate(Math.floor(vtime));
    return new (Function.prototype.bind.apply(_origDate, [null].concat([].slice.call(arguments))))();
  }
  FakeDate.now = function () { return Math.floor(vtime); };
  FakeDate.parse = _origDate.parse;
  FakeDate.UTC = _origDate.UTC;
  FakeDate.prototype = _origDate.prototype;
  try { window.Date = FakeDate; } catch (e) {}

  if (window.performance) {
    try {
      Object.defineProperty(window.performance, 'now', {
        value: function () { return vtime; },
        configurable: true,
      });
    } catch (e) {
      try { window.performance.now = function () { return vtime; }; } catch (e2) {}
    }
  }

  var _origRaf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
  var rafCallbacks = [];
  var rafId = 0;
  window.requestAnimationFrame = function (cb) {
    rafId++;
    rafCallbacks.push({ id: rafId, cb: cb });
    return rafId;
  };
  window.cancelAnimationFrame = function (id) {
    rafCallbacks = rafCallbacks.filter(function (x) { return x.id !== id; });
  };

  var timers = [];
  var timerId = 0;
  var _origSetTimeout = window.setTimeout;
  window.setTimeout = function (fn, delay) {
    timerId++;
    var args = [].slice.call(arguments, 2);
    timers.push({ id: timerId, fn: fn, due: vtime + (Number(delay) || 0), args: args, interval: 0 });
    return timerId;
  };
  window.setInterval = function (fn, delay) {
    timerId++;
    var args = [].slice.call(arguments, 2);
    var d = Math.max(1, Number(delay) || 16);
    timers.push({ id: timerId, fn: fn, due: vtime + d, args: args, interval: d });
    return timerId;
  };
  window.clearTimeout = window.clearInterval = function (id) {
    timers = timers.filter(function (t) { return t.id !== id; });
  };

  function scrubAnimations() {
    try {
      if (document.getAnimations) {
        document.getAnimations().forEach(function (a) {
          try {
            a.pause();
            if (a.__vstartTime === undefined) a.__vstartTime = vtime;
            a.currentTime = vtime - a.__vstartTime;
          } catch (e) {}
        });
      }
    } catch (e) {}

    try {
      if (window.gsap && window.gsap.globalTimeline) {
        window.gsap.globalTimeline.pause();
        window.gsap.globalTimeline.seek(vtime / 1000, false);
      }
    } catch (e) {}

    try {
      if (window.__animeInstances && Array.isArray(window.__animeInstances)) {
        window.__animeInstances.forEach(function (a) {
          try { a.pause(); a.seek(vtime); } catch (e) {}
        });
      }
    } catch (e) {}
  }

  window.__advanceVTime = function (targetMs) {
    var STEP = 8;
    if (targetMs === 0 && vtime === 0) {
      // Tick initial frame 0 callbacks
      var due0 = timers.filter(function (t) { return t.due <= 0; });
      for (var k = 0; k < due0.length; k++) {
        var t0 = due0[k];
        try { if (typeof t0.fn === 'function') t0.fn.apply(window, t0.args || []); else (0, eval)(String(t0.fn)); } catch (e) {}
        timers = timers.filter(function (x) { return x.id !== t0.id; });
      }
      var cbs0 = rafCallbacks.splice(0);
      for (var j0 = 0; j0 < cbs0.length; j0++) {
        try { cbs0[j0].cb(0); } catch (e) {}
      }
      scrubAnimations();
      try { document.documentElement && document.documentElement.getBoundingClientRect(); } catch (e) {}
      return;
    }

    while (vtime < targetMs) {
      vtime = Math.min(vtime + STEP, targetMs);
      var due = timers.filter(function (t) { return t.due <= vtime; }).sort(function (a, b) { return a.due - b.due; });
      for (var i = 0; i < due.length; i++) {
        var t = due[i];
        try { if (typeof t.fn === 'function') t.fn.apply(window, t.args || []); else (0, eval)(String(t.fn)); } catch (e) {}
        if (t.interval > 0) t.due = vtime + t.interval;
        else timers = timers.filter(function (x) { return x.id !== t.id; });
      }
      var cbs = rafCallbacks.splice(0);
      for (var j = 0; j < cbs.length; j++) {
        try { cbs[j].cb(vtime); } catch (e) {}
      }
    }
    scrubAnimations();
    try { document.documentElement && document.documentElement.getBoundingClientRect(); } catch (e) {}
  };

  window.__renderFrame = function (targetMs) {
    return new Promise(function (resolve) {
      window.__advanceVTime(targetMs);
      if (typeof _origRaf === 'function') {
        _origRaf(function () {
          _origRaf(resolve);
        });
      } else {
        _origSetTimeout(resolve, 0);
      }
    });
  };
})();
`;

function startLocalStaticServer(serveDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
        if (!relPath) relPath = 'index.html';
        const fullPath = path.resolve(serveDir, relPath);

        // Prevent directory traversal outside serveDir
        if (!fullPath.startsWith(path.resolve(serveDir))) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }

        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }

        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(fullPath).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err?.message || err));
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        urlBase: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

function detectStaticHtmlDuration(htmlSource) {
  // Look for explicit author-defined duration constants/meta tags in HTML source
  const metaMatch = htmlSource.match(/<meta\s+name=["']duration["']\s+content=["'](\d+(?:\.\d+)?)["']/i);
  if (metaMatch) {
    const val = Number(metaMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= MAX_DURATION_SEC) {
      return { seconds: val, reason: 'meta[name="duration"]' };
    }
  }

  const jsSecPatterns = [
    /(?:const|let|var)\s+(?:ANIMATION_DURATION|TOTAL_DURATION|DURATION_SEC|VIDEO_DURATION)\s*=\s*(\d+(?:\.\d+)?)\s*;/,
    /window\.__ANIMATE_DURATION__\s*=\s*(\d+(?:\.\d+)?)/,
  ];
  for (const re of jsSecPatterns) {
    const m = htmlSource.match(re);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val) && val >= 1 && val <= MAX_DURATION_SEC) {
        return { seconds: val, reason: 'explicit JS duration constant' };
      }
    }
  }

  const jsMsMatch = htmlSource.match(/(?:const|let|var)\s+(?:TOTAL_DURATION_MS|DURATION_MS)\s*=\s*(\d+(?:\.\d+)?)\s*;/);
  if (jsMsMatch) {
    const sec = Number(jsMsMatch[1]) / 1000;
    if (Number.isFinite(sec) && sec >= 1 && sec <= MAX_DURATION_SEC) {
      return { seconds: sec, reason: 'explicit JS DURATION_MS constant' };
    }
  }

  return null;
}

async function detectRuntimeDuration(page, htmlSource, fallbackDurationSec) {
  // Advance slightly so DOMContentLoaded / initial CSS animations instantiate
  await page.evaluate(async () => {
    if (typeof window.__renderFrame === 'function') {
      await window.__renderFrame(0);
      await window.__renderFrame(16);
    }
  });

  const probed = await page.evaluate(() => {
    // 1. Explicit runtime globals or root data-duration
    const candidates = [
      window.__ANIMATE_DURATION__,
      window.ANIMATION_DURATION,
      window.DURATION,
      document.documentElement?.getAttribute('data-duration'),
      document.body?.getAttribute('data-duration'),
    ];
    for (const c of candidates) {
      const n = Number(c);
      if (Number.isFinite(n) && n > 0) {
        return { seconds: n, reason: 'explicit HTML/window duration' };
      }
    }

    // 2. GSAP global timeline
    try {
      if (window.gsap && window.gsap.globalTimeline) {
        const total = window.gsap.globalTimeline.totalDuration();
        if (Number.isFinite(total) && total > 0 && total < 1e6) {
          return { seconds: total, reason: 'GSAP globalTimeline.totalDuration()' };
        }
        const cycle = window.gsap.globalTimeline.duration();
        if (Number.isFinite(cycle) && cycle > 0 && cycle < 1e6) {
          return { seconds: cycle, reason: 'GSAP single cycle duration()' };
        }
      }
    } catch {}

    // 3. CSS / Web Animations API (document.getAnimations)
    try {
      if (document.getAnimations) {
        const anims = document.getAnimations();
        let maxFiniteMs = 0;
        let maxInfiniteCycleMs = 0;

        for (const a of anims) {
          const timing = a.effect?.getComputedTiming?.();
          if (!timing) continue;

          const delay = Number(timing.delay) || 0;
          const endDelay = Number(timing.endDelay) || 0;
          const iterDur = Number(timing.duration) || 0;
          const iters = timing.iterations;

          if (Number.isFinite(iters)) {
            const end = Number.isFinite(timing.endTime)
              ? Number(timing.endTime)
              : delay + iterDur * iters + endDelay;
            if (Number.isFinite(end) && end > maxFiniteMs) {
              maxFiniteMs = end;
            }
          } else if (Number.isFinite(iterDur) && iterDur > 0) {
            const oneCycle = delay + iterDur;
            if (oneCycle > maxInfiniteCycleMs) maxInfiniteCycleMs = oneCycle;
          }
        }

        if (maxFiniteMs > 0) {
          return { seconds: maxFiniteMs / 1000, reason: 'CSS / Web Animations finite endTime' };
        }
        if (maxInfiniteCycleMs > 0) {
          return { seconds: maxInfiniteCycleMs / 1000, reason: 'CSS / Web Animations single loop cycle' };
        }
      }
    } catch {}

    // 4. Embedded HTML5 video/audio elements
    try {
      let maxMediaSec = 0;
      document.querySelectorAll('video, audio').forEach((el) => {
        if (Number.isFinite(el.duration) && el.duration > maxMediaSec) {
          maxMediaSec = el.duration;
        }
      });
      if (maxMediaSec > 0) {
        return { seconds: maxMediaSec, reason: 'HTML <video>/<audio> duration' };
      }
    } catch {}

    return null;
  });

  if (probed && probed.seconds > 0) {
    return { seconds: clampDuration(probed.seconds), reason: probed.reason };
  }

  const staticDetected = detectStaticHtmlDuration(htmlSource);
  if (staticDetected) {
    return { seconds: clampDuration(staticDetected.seconds), reason: staticDetected.reason };
  }

  return {
    seconds: clampDuration(fallbackDurationSec),
    reason: `no finite timeline detected (procedural/infinite animation); using fallback ${fallbackDurationSec}s`,
  };
}

function writeFrameWithBackpressure(stream, chunk) {
  return new Promise((resolve, reject) => {
    const onErr = (err) => {
      cleanup();
      reject(err);
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      stream.off('error', onErr);
      stream.off('drain', onDrain);
    };

    stream.on('error', onErr);
    const ok = stream.write(chunk);
    if (ok) {
      cleanup();
      resolve();
    } else {
      stream.once('drain', onDrain);
    }
  });
}

async function run() {
  const opts = parseArgs(process.argv.slice(2));
  const absInput = path.resolve(opts.input);
  if (!fs.existsSync(absInput)) {
    throw new Error(`Input HTML file not found: ${absInput}`);
  }

  const { puppeteer, ffmpegStaticPath } = await loadDependencies();
  const chromePath = findChromeExecutable(opts.chromePath);
  const ffmpegBin = findFfmpegExecutable(ffmpegStaticPath);
  const hwEncoder = detectWorkingHardwareEncoder(ffmpegBin);

  const preset = RESOLUTION_PRESETS[opts.resolution];
  const isPortrait = opts.orientation === 'portrait';
  const targetW = isPortrait ? preset.height : preset.width;
  const targetH = isPortrait ? preset.width : preset.height;
  const viewW = isPortrait ? preset.logicalH : preset.logicalW;
  const viewH = isPortrait ? preset.logicalW : preset.logicalH;

  const parsedInput = path.parse(absInput);
  const absOutput = opts.output
    ? path.resolve(opts.output)
    : path.join(parsedInput.dir, `${parsedInput.name}.mp4`);
  fs.mkdirSync(path.dirname(absOutput), { recursive: true });

  const htmlSource = fs.readFileSync(absInput, 'utf8');
  const server = await startLocalStaticServer(parsedInput.dir);
  const pageUrl = `${server.urlBase}/${encodeURIComponent(parsedInput.base)}`;

  console.log(`[Animate It] Studio-Hybrid Local Renderer`);
  console.log(`[Input]      ${absInput}`);
  console.log(`[Browser]    ${chromePath}`);
  console.log(`[Encoder]    ${hwEncoder ? `${hwEncoder} (GPU hardware)` : 'libx264 (CPU high clarity)'}`);

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      executablePath: chromePath,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-web-security',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        '--disable-dev-shm-usage',
        '--run-all-compositor-stages-before-draw',
        `--window-size=${viewW},${viewH}`,
      ],
      defaultViewport: { width: viewW, height: viewH, deviceScaleFactor: preset.dsf },
    });

    const page = await browser.newPage();
    await page.setViewport({ width: viewW, height: viewH, deviceScaleFactor: preset.dsf });
    await page.evaluateOnNewDocument(TIME_SHIM);

    await page.goto(pageUrl, { waitUntil: 'networkidle0', timeout: 30000 }).catch(async () => {
      await page.goto(pageUrl, { waitUntil: 'load', timeout: 30000 });
    });
    if (opts.waitMs > 0) await new Promise((r) => setTimeout(r, opts.waitMs));

    let durationSec;
    if (opts.duration === 'auto') {
      const detected = await detectRuntimeDuration(page, htmlSource, opts.fallbackDuration);
      durationSec = detected.seconds;
      console.log(`[Duration]   Auto-detected ${durationSec}s (${detected.reason})`);

      // Reload cleanly so frame 0 begins from a pristine virtual clock state
      await page.goto(pageUrl, { waitUntil: 'networkidle0', timeout: 30000 }).catch(async () => {
        await page.goto(pageUrl, { waitUntil: 'load', timeout: 30000 });
      });
      if (opts.waitMs > 0) await new Promise((r) => setTimeout(r, opts.waitMs));
    } else {
      durationSec = opts.duration;
      console.log(`[Duration]   ${durationSec}s (user-specified)`);
    }

    const totalFrames = Math.max(1, Math.round(opts.fps * durationSec));
    const frameIntervalMs = 1000 / opts.fps;
    console.log(`[Output]     ${targetW}x${targetH} @ ${opts.fps}fps (${totalFrames} frames) -> ${absOutput}`);

    // Build maximum-clarity FFmpeg args
    let encodeArgs;
    if (hwEncoder === 'h264_nvenc') {
      encodeArgs = [
        '-vcodec', 'h264_nvenc',
        '-rc', 'vbr',
        '-cq', '14',
        '-b:v', '0',
        '-maxrate', '80M',
        '-bufsize', '100M',
        '-spatial-aq', '1',
        '-temporal-aq', '1',
        '-preset', 'p5',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
      ];
    } else if (hwEncoder) {
      encodeArgs = [
        '-vcodec', hwEncoder,
        '-rc', 'vbr',
        '-cq', '14',
        '-b:v', '0',
        '-preset', 'quality',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
      ];
    } else {
      encodeArgs = [
        '-vcodec', 'libx264',
        '-preset', 'slow',
        '-crf', '15',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
      ];
    }

    const filterArgs = preset.scaleOutput
      ? ['-vf', `scale=${targetW}:${targetH}:flags=lanczos`]
      : [];

    const ffmpegArgs = [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(opts.fps),
      '-i', 'pipe:0',
      ...filterArgs,
      ...encodeArgs,
      absOutput,
    ];

    const ffmpegProc = spawn(ffmpegBin, ffmpegArgs, { stdio: ['pipe', 'pipe', 'pipe'] });
    const ffmpegLogs = [];
    ffmpegProc.stderr.on('data', (chunk) => {
      if (ffmpegLogs.length < 30) ffmpegLogs.push(chunk.toString());
    });

    const ffmpegDone = new Promise((resolve, reject) => {
      ffmpegProc.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg exited with code ${code}:\n${ffmpegLogs.join('')}`));
      });
      ffmpegProc.on('error', reject);
    });

    const startWall = Date.now();
    for (let i = 0; i < totalFrames; i++) {
      const targetMs = i * frameIntervalMs;
      await page.evaluate(async (t) => {
        if (typeof window.__renderFrame === 'function') {
          await window.__renderFrame(t);
        }
      }, targetMs);

      const frameBuf = await page.screenshot({ type: 'png' });
      await writeFrameWithBackpressure(ffmpegProc.stdin, frameBuf);

      if (i % Math.max(1, Math.floor(opts.fps)) === 0 || i === totalFrames - 1) {
        const pct = Math.round(((i + 1) / totalFrames) * 100);
        const elapsed = ((Date.now() - startWall) / 1000).toFixed(1);
        console.log(`[Progress]   ${i + 1}/${totalFrames} frames (${pct}%) — ${elapsed}s elapsed`);
      }
    }

    ffmpegProc.stdin.end();
    await ffmpegDone;

    const stats = fs.statSync(absOutput);
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
    console.log(`[Done]       Saved MP4 (${sizeMb} MB): ${absOutput}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

run().catch((err) => {
  console.error(`\n[Error] ${err?.message || err}`);
  process.exit(1);
});