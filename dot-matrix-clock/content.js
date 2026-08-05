// content.js
// Renders a small, persistent dot-matrix LED clock overlay pinned to a corner
// of the viewport. Runs independently on every page so it keeps ticking every
// second without depending on the (non-persistent) MV3 service worker.

(function () {
  const existingOverlay = document.getElementById("dot-matrix-clock-overlay");
  if (existingOverlay) {
    existingOverlay.remove();
  }

  // Page injection disabled: time is shown only on the extension icon badge.
  return;

  const STORAGE_KEY = "dotClockSettings";

  const DEFAULT_SETTINGS = {
    enabled: true,
    timeZone: "system", // "system" resolves to the browser's local timezone
    hour12: false,
    showSeconds: true,
    accent: "amber", // amber | green | cyan | red
    corner: "top-right", // top-right | top-left | bottom-right | bottom-left
  };

  const ACCENTS = {
    amber: { on: "255,176,0", glow: "255,176,0" },
    green: { on: "57,255,110", glow: "57,255,110" },
    cyan: { on: "0,229,255", glow: "0,229,255" },
    red: { on: "255,59,48", glow: "255,59,48" },
  };

  let settings = { ...DEFAULT_SETTINGS };
  let container, canvas, ctx;
  let tickHandle = null;

  function resolveTimeZone(tz) {
    if (!tz || tz === "system") {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone;
      } catch (e) {
        return "UTC";
      }
    }
    return tz;
  }

  function formatTimeString(date, s) {
    const tz = resolveTimeZone(s.timeZone);
    let parts;
    try {
      parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour12: s.hour12,
        hour: "2-digit",
        minute: "2-digit",
        second: s.showSeconds ? "2-digit" : undefined,
      }).formatToParts(date);
    } catch (e) {
      parts = new Intl.DateTimeFormat("en-US", {
        hour12: s.hour12,
        hour: "2-digit",
        minute: "2-digit",
        second: s.showSeconds ? "2-digit" : undefined,
      }).formatToParts(date);
    }

    let hour = "", minute = "", second = "", dayPeriod = "";
    for (const p of parts) {
      if (p.type === "hour") hour = p.value.padStart(2, "0");
      else if (p.type === "minute") minute = p.value.padStart(2, "0");
      else if (p.type === "second") second = p.value.padStart(2, "0");
      else if (p.type === "dayPeriod") dayPeriod = p.value.replace(/\./g, "").toUpperCase();
    }
    // 24h hour can legitimately be "24" in some locales; normalize to 00
    if (hour === "24") hour = "00";

    let str = `${hour}:${minute}`;
    if (s.showSeconds) str += `:${second}`;
    if (s.hour12 && dayPeriod) str += ` ${dayPeriod.charAt(0)}`; // compact A/P
    return str;
  }

  function buildOverlay() {
    if (container) return;
    container = document.createElement("div");
    container.id = "dot-matrix-clock-overlay";
    canvas = document.createElement("canvas");
    container.appendChild(canvas);
    (document.documentElement || document.body).appendChild(container);
    ctx = canvas.getContext("2d");
  }

  function applyCorner() {
    if (!container) return;
    container.classList.remove("dmc-tl", "dmc-tr", "dmc-bl", "dmc-br");
    const map = {
      "top-left": "dmc-tl",
      "top-right": "dmc-tr",
      "bottom-left": "dmc-bl",
      "bottom-right": "dmc-br",
    };
    container.classList.add(map[settings.corner] || "dmc-tr");
  }

  function render() {
    if (!settings.enabled) {
      if (container) container.style.display = "none";
      return;
    }
    buildOverlay();
    container.style.display = "block";
    applyCorner();

    const timeStr = formatTimeString(new Date(), settings);
    drawDotMatrix(timeStr);
  }

  function drawDotMatrix(text) {
    const accent = ACCENTS[settings.accent] || ACCENTS.amber;
    const dpr = window.devicePixelRatio || 1;

    const cell = 4.4; // px per dot cell (logical px)
    const dotR = cell * 0.34;
    const gapCols = 1; // blank columns between characters
    const padX = 6;
    const padY = 5;

    const chars = text.split("");
    const cols = chars.length * DOT_FONT_COLS + (chars.length - 1) * gapCols;
    const rows = DOT_FONT_ROWS;

    const width = Math.ceil(cols * cell + padX * 2);
    const height = Math.ceil(rows * cell + padY * 2);

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    let colCursor = 0;
    for (const ch of chars) {
      const glyph = DOT_FONT[ch] || DOT_FONT[" "];
      for (let row = 0; row < DOT_FONT_ROWS; row++) {
        for (let col = 0; col < DOT_FONT_COLS; col++) {
          const on = glyph[row][col] === "#";
          const cx = padX + (colCursor + col + 0.5) * cell;
          const cy = padY + (row + 0.5) * cell;

          if (on) {
            ctx.save();
            ctx.shadowColor = `rgba(${accent.glow}, 0.9)`;
            ctx.shadowBlur = cell * 1.15;
            ctx.fillStyle = `rgba(${accent.on}, 0.95)`;
            ctx.beginPath();
            ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.fillStyle = "rgba(255,255,255,0.06)";
            ctx.beginPath();
            ctx.arc(cx, cy, dotR * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      colCursor += DOT_FONT_COLS + gapCols;
    }
  }

  function scheduleTicks() {
    if (tickHandle) clearInterval(tickHandle);
    // Always tick every second internally so the seconds digit (when shown)
    // and minute rollovers stay accurate; render() is cheap.
    tickHandle = setInterval(render, 1000);
  }

  function loadSettingsAndStart() {
    chrome.storage.local.get(STORAGE_KEY, (data) => {
      settings = { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEY] || {}) };
      render();
      scheduleTicks();
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[STORAGE_KEY]) return;
    settings = { ...DEFAULT_SETTINGS, ...changes[STORAGE_KEY].newValue };
    render();
  });

  // Avoid double-inject on SPA navigations re-running content scripts, etc.
  if (!window.__dotMatrixClockInjected) {
    window.__dotMatrixClockInjected = true;
    loadSettingsAndStart();
  }
})();
