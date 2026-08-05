// background.js (MV3 service worker)
// The primary dot-matrix display lives in content.js (runs per-tab, ticks every
// second). This worker's job is just to: seed default settings on install,
// and keep a lightweight plain-text badge on the toolbar icon in sync as a
// secondary/fallback indicator (badges can't render custom fonts, so this is
// intentionally simple — the real dot-matrix visual is the corner overlay).

const STORAGE_KEY = "dotClockSettings";

const DEFAULT_SETTINGS = {
  enabled: true,
  timeZone: "system",
  hour12: false,
  showSeconds: true,
  accent: "amber",
  corner: "top-right",
};

const BADGE_COLORS = {
  amber: "#FFB000",
  green: "#39FF6E",
  cyan: "#00E5FF",
  red: "#FF3B30",
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(STORAGE_KEY, (data) => {
    if (!data[STORAGE_KEY]) {
      chrome.storage.local.set({ [STORAGE_KEY]: DEFAULT_SETTINGS });
    }
  });
  chrome.alarms.create("dotClockBadgeTick", { periodInMinutes: 1 });
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create("dotClockBadgeTick", { periodInMinutes: 1 });
  updateBadge();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "dotClockBadgeTick") updateBadge();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[STORAGE_KEY]) updateBadge();
});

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

function updateBadge() {
  chrome.storage.local.get(STORAGE_KEY, (data) => {
    const s = { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEY] || {}) };

    if (!s.enabled) {
      chrome.action.setBadgeText({ text: "" });
      return;
    }

    const tz = resolveTimeZone(s.timeZone);
    let text = "";
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hour12: s.hour12,
        hour: "2-digit",
        minute: "2-digit",
      }).formatToParts(new Date());
      let hour = "", minute = "";
      for (const p of parts) {
        if (p.type === "hour") hour = p.value.padStart(2, "0");
        else if (p.type === "minute") minute = p.value.padStart(2, "0");
      }
      if (hour === "24") hour = "00";
      // Badge text has very limited width; keep it compact (HH:MM).
      text = `${hour}:${minute}`;
    } catch (e) {
      text = "";
    }

    chrome.action.setBadgeText({ text });
    chrome.action.setBadgeBackgroundColor({ color: "#0a0a0a" });
    chrome.action.setBadgeTextColor
      ? chrome.action.setBadgeTextColor({ color: BADGE_COLORS[s.accent] || BADGE_COLORS.amber })
      : null;
  });
}
