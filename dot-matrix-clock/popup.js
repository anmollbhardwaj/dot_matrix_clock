// popup.js
const STORAGE_KEY = "dotClockSettings";

const DEFAULT_SETTINGS = {
  enabled: true,
  timeZone: "system",
  hour12: false,
  showSeconds: true,
  accent: "amber",
  corner: "top-right",
};

const ACCENTS = {
  amber: { on: "255,176,0", glow: "255,176,0" },
  green: { on: "57,255,110", glow: "57,255,110" },
  cyan: { on: "0,229,255", glow: "0,229,255" },
  red: { on: "255,59,48", glow: "255,59,48" },
};

let settings = { ...DEFAULT_SETTINGS };

// ---------- Timezone list ----------
function getTimeZoneList() {
  try {
    if (typeof Intl.supportedValuesOf === "function") {
      return Intl.supportedValuesOf("timeZone");
    }
  } catch (e) {
    /* fall through */
  }
  return [
    "UTC", "America/New_York", "America/Chicago", "America/Denver",
    "America/Los_Angeles", "America/Sao_Paulo", "Europe/London",
    "Europe/Paris", "Europe/Berlin", "Europe/Moscow", "Africa/Cairo",
    "Africa/Johannesburg", "Asia/Dubai", "Asia/Kolkata", "Asia/Karachi",
    "Asia/Dhaka", "Asia/Bangkok", "Asia/Shanghai", "Asia/Tokyo",
    "Asia/Seoul", "Asia/Singapore", "Australia/Sydney",
    "Pacific/Auckland",
  ];
}
const ALL_TIMEZONES = getTimeZoneList();

function systemTz() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch (e) {
    return "UTC";
  }
}

// ---------- DOM refs ----------
const enabledToggle = document.getElementById("enabledToggle");
const tzSearch = document.getElementById("tzSearch");
const tzList = document.getElementById("tzList");
const tzCurrent = document.getElementById("tzCurrent");
const formatGroup = document.getElementById("formatGroup");
const secondsGroup = document.getElementById("secondsGroup");
const accentGroup = document.getElementById("accentGroup");
const cornerGroup = document.getElementById("cornerGroup");
const previewCanvas = document.getElementById("previewCanvas");
const previewCtx = previewCanvas.getContext("2d");

// ---------- Save / load ----------
function save() {
  chrome.storage.local.set({ [STORAGE_KEY]: settings });
}

function load(cb) {
  chrome.storage.local.get(STORAGE_KEY, (data) => {
    settings = { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEY] || {}) };
    cb();
  });
}

// ---------- UI sync ----------
function syncUI() {
  enabledToggle.checked = settings.enabled;

  [...formatGroup.children].forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.val === (settings.hour12 ? "12" : "24"));
  });
  [...secondsGroup.children].forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.val === (settings.showSeconds ? "show" : "hide"));
  });
  [...accentGroup.children].forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.accent === settings.accent);
  });
  [...cornerGroup.children].forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.corner === settings.corner);
  });

  const displayTz = settings.timeZone === "system" ? `System (${systemTz()})` : settings.timeZone;
  tzCurrent.textContent = `Current: ${displayTz}`;
  tzSearch.value = "";
}

// ---------- Timezone search dropdown ----------
function renderTzList(filter) {
  const f = filter.trim().toLowerCase();
  tzList.innerHTML = "";

  const items = [];
  items.push({ value: "system", label: `System default (${systemTz()})` });
  for (const tz of ALL_TIMEZONES) {
    if (!f || tz.toLowerCase().includes(f)) items.push({ value: tz, label: tz.replace(/_/g, " ") });
  }

  const limited = items.slice(0, 60);
  if (limited.length === 0) {
    tzList.classList.remove("open");
    return;
  }

  for (const item of limited) {
    const div = document.createElement("div");
    div.className = "tz-item";
    if (item.value === settings.timeZone) div.classList.add("active");
    div.textContent = item.label;
    div.addEventListener("click", () => {
      settings.timeZone = item.value;
      save();
      syncUI();
      tzList.classList.remove("open");
    });
    tzList.appendChild(div);
  }
  tzList.classList.add("open");
}

tzSearch.addEventListener("focus", () => renderTzList(tzSearch.value));
tzSearch.addEventListener("input", () => renderTzList(tzSearch.value));
document.addEventListener("click", (e) => {
  if (!e.target.closest(".field")) tzList.classList.remove("open");
});

// ---------- Controls ----------
enabledToggle.addEventListener("change", () => {
  settings.enabled = enabledToggle.checked;
  save();
});

formatGroup.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  settings.hour12 = btn.dataset.val === "12";
  save();
  syncUI();
});

secondsGroup.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  settings.showSeconds = btn.dataset.val === "show";
  save();
  syncUI();
});

accentGroup.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  settings.accent = btn.dataset.accent;
  save();
  syncUI();
});

cornerGroup.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  settings.corner = btn.dataset.corner;
  save();
  syncUI();
});

// ---------- Live preview (dot-matrix render, reuses DOT_FONT from dotfont.js) ----------
function formatTimeString(date, s) {
  const tz = s.timeZone === "system" ? systemTz() : s.timeZone;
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
  if (hour === "24") hour = "00";
  let str = `${hour}:${minute}`;
  if (s.showSeconds) str += `:${second}`;
  if (s.hour12 && dayPeriod) str += ` ${dayPeriod.charAt(0)}`;
  return str;
}

function drawPreview() {
  const text = formatTimeString(new Date(), settings);
  const accent = ACCENTS[settings.accent] || ACCENTS.amber;
  const dpr = window.devicePixelRatio || 1;

  const cell = 5;
  const dotR = cell * 0.34;
  const gapCols = 1;
  const padX = 6;
  const padY = 5;

  const chars = text.split("");
  const cols = chars.length * DOT_FONT_COLS + (chars.length - 1) * gapCols;
  const rows = DOT_FONT_ROWS;

  const width = Math.ceil(cols * cell + padX * 2);
  const height = Math.ceil(rows * cell + padY * 2);

  previewCanvas.width = Math.round(width * dpr);
  previewCanvas.height = Math.round(height * dpr);
  previewCanvas.style.width = width + "px";
  previewCanvas.style.height = height + "px";

  previewCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  previewCtx.clearRect(0, 0, width, height);

  let colCursor = 0;
  for (const ch of chars) {
    const glyph = DOT_FONT[ch] || DOT_FONT[" "];
    for (let row = 0; row < DOT_FONT_ROWS; row++) {
      for (let col = 0; col < DOT_FONT_COLS; col++) {
        const on = glyph[row][col] === "#";
        const cx = padX + (colCursor + col + 0.5) * cell;
        const cy = padY + (row + 0.5) * cell;
        if (on) {
          previewCtx.save();
          previewCtx.shadowColor = `rgba(${accent.glow}, 0.9)`;
          previewCtx.shadowBlur = cell * 1.15;
          previewCtx.fillStyle = `rgba(${accent.on}, 0.95)`;
          previewCtx.beginPath();
          previewCtx.arc(cx, cy, dotR, 0, Math.PI * 2);
          previewCtx.fill();
          previewCtx.restore();
        } else {
          previewCtx.fillStyle = "rgba(255,255,255,0.08)";
          previewCtx.beginPath();
          previewCtx.arc(cx, cy, dotR * 0.85, 0, Math.PI * 2);
          previewCtx.fill();
        }
      }
    }
    colCursor += DOT_FONT_COLS + gapCols;
  }
}

// ---------- Init ----------
load(() => {
  syncUI();
  drawPreview();
  setInterval(drawPreview, 1000);
});
