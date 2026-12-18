// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: __ICON_COLOR__; icon-glyph: __ICON_GLYPH__;

/*
 * NEET PG Planner widgets for Scriptable (iPhone / iPad) – __TITLE__
 *
 * Six analytics views share this code. Each file starts on a different view:
 *   PG Today · PG Scores · PG Revisions · PG MCQs · PG Hours · PG Consistency
 * You can also type a view name in the widget's "Parameter" field to switch it
 * (today, scores, revisions, mcq, hours, consistency).
 *
 * Setup (once): paste this file into Scriptable, tap ▶, enter the planner passcode.
 * The passcode is kept in the iOS Keychain and shared by all six scripts.
 */

const VIEW_DEFAULT = "__VIEW__";
const BASE = "https://medico-planner-nine.vercel.app";
const KEY = "pgplanner.passcode";
const CACHE = "pgplanner-widget-v2.json";
const REFRESH_MIN = 20;

// ---------- colours (same as the app; light / dark) ----------
const dyn = (l, d, a = 1) => Color.dynamic(new Color(l, a), new Color(d, a));
const C = {
  ink: dyn("#1a2238", "#eef1f7"),
  ink2: dyn("#4a5268", "#b0b7c8"),
  ink3: dyn("#868da0", "#7c849a"),
  faint: dyn("#1a2238", "#eef1f7", 0.08),
  track: dyn("#1a2238", "#eef1f7", 0.12),
  card: dyn("#ffffff", "#171c2e"),
  good: dyn("#1e7b34", "#4cc46f"),
  bad: dyn("#c23b3b", "#ff6b6b"),
  warn: dyn("#a85d12", "#f0a03a"),
};
const KIND = {
  r1: ["#2f6fe4", "#5b8ff0"],
  r2: ["#8a4fd6", "#a679ea"],
  r3: ["#b86a0c", "#f0a03a"],
  r4: ["#d63f6c", "#ec6a90"],
  gt: ["#11907f", "#2bb5a2"],
  buffer: ["#6b7587", "#8d97ab"],
};
const kc = (k, a = 1) => dyn(...(KIND[k] || KIND.r1), a);
const font = (size, w = "regular") =>
  ({
    bold: Font.boldSystemFont(size),
    heavy: Font.heavySystemFont(size),
    semibold: Font.semiboldSystemFont(size),
    medium: Font.mediumSystemFont(size),
    regular: Font.systemFont(size),
  })[w];

// ---------- data ----------
function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function cachePath() {
  const fm = FileManager.local();
  return [fm, fm.joinPath(fm.documentsDirectory(), CACHE)];
}

function readCache() {
  try {
    const [fm, path] = cachePath();
    return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : null;
  } catch (e) {
    return null;
  }
}

function writeCache(obj) {
  try {
    const [fm, path] = cachePath();
    fm.writeString(path, JSON.stringify(obj));
  } catch (e) {}
}

async function askPasscode(message) {
  const a = new Alert();
  a.title = "PG Planner";
  a.message = message || "Enter the planner passcode. It is kept in this device's Keychain.";
  a.addSecureTextField("Passcode", "");
  a.addAction("Save");
  a.addCancelAction("Cancel");
  const i = await a.presentAlert();
  if (i === -1) return false;
  const code = a.textFieldValue(0).trim();
  if (!code) return false;
  Keychain.set(KEY, code);
  return true;
}

/** {data, fetchedAt, stale} or {error}. Several widgets refreshing together share one fresh copy. */
async function getData() {
  if (!Keychain.contains(KEY)) return { error: "nopass" };
  const cached = readCache();
  if (cached && cached.data && cached.data.today === localDate() && Date.now() - cached.fetchedAt < 2 * 60 * 1000) return cached;
  const req = new Request(`${BASE}/api/widget?date=${localDate()}`);
  req.headers = { "X-Passcode": Keychain.get(KEY), Accept: "application/json" };
  req.timeoutInterval = 15;
  try {
    const json = await req.loadJSON();
    const status = req.response ? req.response.statusCode : 0;
    if (status === 401) return { error: "badpass" };
    if (status !== 200 || !json || !json.day) throw new Error(`HTTP ${status}`);
    const out = { data: json, fetchedAt: Date.now() };
    writeCache(out);
    return out;
  } catch (e) {
    // A copy from an earlier day would show the wrong plan, so only today's is reused.
    if (cached && cached.data && cached.data.today === localDate()) return { ...cached, stale: true };
    return { error: "offline" };
  }
}

// ---------- building blocks ----------
function txt(stack, str, size, weight, color, opts = {}) {
  const t = stack.addText(String(str));
  t.font = font(size, weight);
  t.textColor = color;
  t.lineLimit = opts.lines ?? 1;
  if (opts.scale) t.minimumScaleFactor = opts.scale;
  if (opts.right) t.rightAlignText();
  if (opts.center) t.centerAlignText();
  return t;
}

function row(parent, spacing = 0) {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.spacing = spacing;
  return s;
}

function col(parent, spacing = 0) {
  const s = parent.addStack();
  s.layoutVertically();
  s.spacing = spacing;
  return s;
}

function box(parent, w, h, color, radius = 0) {
  const s = parent.addStack();
  s.size = new Size(w, h);
  if (color) s.backgroundColor = color;
  if (radius) s.cornerRadius = radius;
  return s;
}

function symbol(parent, name, color, size = 13) {
  const sym = SFSymbol.named(name);
  if (!sym) return null;
  sym.applyFont(Font.semiboldSystemFont(size));
  const img = parent.addImage(sym.image);
  img.imageSize = new Size(size + 2, size + 2);
  img.tintColor = color;
  return img;
}

/** Widget title line: symbol, name and an optional figure on the right. */
function header(w, sym, title, color, right) {
  const r = row(w, 5);
  r.centerAlignContent();
  symbol(r, sym, color, 12);
  txt(r, title, 13, "semibold", color);
  r.addSpacer();
  if (right) txt(r, right, 12, "medium", C.ink3);
  return r;
}

function card(url = "/") {
  const w = new ListWidget();
  w.backgroundColor = C.card;
  w.setPadding(14, 16, 14, 16);
  w.url = BASE + url;
  return w;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtShort = (iso) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const pct = (v) => (v == null ? "–" : `${Math.round(v * 100)}%`);
const num = (v) => (v == null ? "–" : Math.round(v).toLocaleString("en-IN"));
const hrs = (v) => `${Number.isInteger(v) ? v : v.toFixed(1)} h`;

function whenText(inDays, weekday) {
  if (inDays === 0) return "today";
  if (inDays === 1) return "tomorrow";
  if (inDays < 7) return weekday;
  return `in ${inDays} days`;
}

/** Big number with a small unit beside it, sharing a baseline. */
function heroNumber(parent, value, unit, color, size = 28) {
  const r = row(parent, 3);
  r.bottomAlignContent();
  txt(r, value, size, "bold", color, { scale: 0.6 });
  if (unit) {
    const u = col(r);
    txt(u, unit, 13, "semibold", C.ink3);
    u.addSpacer(3);
  }
  return r;
}

/** A thin horizontal bar: fraction of `width` filled. */
function bar(parent, fraction, width, height, color) {
  const track = box(parent, width, height, C.track, height / 2);
  track.layoutHorizontally();
  const f = Math.max(0, Math.min(1, fraction || 0));
  if (f > 0) box(track, Math.max(height, Math.round(width * f)), height, color, height / 2);
  track.addSpacer();
  return track;
}

/** Column chart from stacks. values may hold null (an empty slot). */
function columns(parent, values, { width, height, max, color, gap = 3, maxBar = 16, emptyColor = C.faint }) {
  const n = Math.max(values.length, 1);
  const bw = Math.max(2, Math.min(maxBar, (width - gap * (n - 1)) / n));
  const r = row(parent, gap);
  r.bottomAlignContent();
  r.size = new Size(width, height);
  values.forEach((v, i) => {
    if (v == null) {
      box(r, bw, 3, emptyColor, 1.5);
    } else {
      const h = Math.max(3, Math.round((Math.max(0, v) / (max || 1)) * height));
      box(r, bw, Math.min(h, height), typeof color === "function" ? color(i, v) : color, Math.min(4, bw / 2));
    }
  });
  if (bw * n + gap * (n - 1) < width - 1) r.addSpacer();
  return r;
}

/** Ring image for Lock Screen widgets (white, the system tints it). */
function ringImage(fraction, size = 58, line = 6) {
  const dc = new DrawContext();
  dc.size = new Size(size, size);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const c = size / 2;
  const r = c - line / 2 - 1;
  const arc = (from, to, color) => {
    const p = new Path();
    const steps = Math.max(2, Math.ceil((to - from) * 60));
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * (from + ((to - from) * i) / steps);
      const pt = new Point(c + r * Math.cos(a), c + r * Math.sin(a));
      if (i === 0) p.move(pt);
      else p.addLine(pt);
    }
    dc.addPath(p);
    dc.setStrokeColor(color);
    dc.setLineWidth(line);
    dc.strokePath();
  };
  arc(0, 1, new Color("#ffffff", 0.25));
  if (fraction > 0) arc(0, Math.min(1, fraction), Color.white());
  return dc.getImage();
}

function lockCircular(fraction, big, small) {
  const w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  const z = w.addStack();
  z.size = new Size(58, 58);
  z.backgroundImage = ringImage(fraction);
  z.centerAlignContent();
  const v = col(z);
  v.centerAlignContent();
  txt(v, big, 15, "bold", Color.white(), { center: true, scale: 0.5 });
  txt(v, small, 9, "medium", Color.white(), { center: true });
  return w;
}

function lockRect(lines) {
  const w = new ListWidget();
  lines.forEach((l, i) => txt(w, l, i === 0 ? 13 : 12, i === 0 ? "bold" : "regular", Color.white(), { scale: 0.75 }));
  return w;
}

function lockInline(line) {
  const w = new ListWidget();
  txt(w, line, 12, "regular", Color.white());
  return w;
}

function staleNote(w, res) {
  if (!res.stale) return;
  const t = new Date(res.fetchedAt);
  txt(w, `Offline, as of ${t.getHours()}:${String(t.getMinutes()).padStart(2, "0")}`, 10, "medium", C.ink3);
}

const notStarted = (d) => d.phase === "before";

// ======================================================================
// TODAY – what to study now
// ======================================================================
function todayHeader(d) {
  if (d.phase === "before") return "Starts 16 Jan";
  if (d.phase === "after") return "Plan complete";
  return `Day ${d.day.dayNo} of 125`;
}

function statusLine(day) {
  if (day.status === "Yes") return { text: "✓ Done", color: C.good };
  if (day.gt) return { text: "Grand test day", color: kc("gt") };
  if (day.blocks.length) return { text: `${day.blocksDone} of ${day.blocks.length} blocks`, color: C.ink2 };
  if (day.status === "Partial") return { text: "◐ Partly done", color: C.warn };
  return { text: `${day.plannedHours} h planned`, color: C.ink2 };
}

function blockBar(parent, day, width, height = 6) {
  const r = row(parent, 3);
  const n = Math.max(1, day.blocks.length || 1);
  const seg = (width - 3 * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const filled = day.status === "Yes" || (day.blocks.length ? i < day.blocksDone : day.status === "Partial" && i === 0);
    box(r, seg, height, filled ? kc(day.kind) : kc(day.kind, 0.2), height / 2);
  }
  return r;
}

function weekStrip(parent, week, today, width, tileH = 28) {
  const r = row(parent, 4);
  const w = (width - 4 * 6) / 7;
  for (const d of week) {
    const c = col(r, 3);
    c.size = new Size(w, 0);
    const wd = row(c);
    wd.addSpacer();
    txt(wd, d.weekday.slice(0, 1), 11, d.date === today ? "bold" : "medium", d.date === today ? C.ink : C.ink3);
    wd.addSpacer();
    const tile = box(c, w, tileH, null, 7);
    tile.centerAlignContent();
    const done = d.status === "Yes";
    tile.backgroundColor = done ? kc(d.kind) : d.missed ? new Color("#d64545", 0.22) : kc(d.kind, 0.16);
    if (d.date === today) {
      tile.borderWidth = 2;
      tile.borderColor = C.ink;
    }
    const short = d.kind === "gt" ? "GT" : d.kind === "buffer" ? "Buf" : d.label.split(" ")[0];
    const mark = done ? "✓" : d.status === "Partial" ? "◐" : short;
    txt(tile, mark, done ? 13 : 10, "bold", done ? Color.white() : d.missed ? C.bad : kc(d.kind), { scale: 0.6 });
  }
  return r;
}

const Today = {
  title: "Today",
  small(d) {
    const day = d.day;
    const w = card();
    header(w, "sun.max.fill", todayHeader(d), C.ink3);
    w.addSpacer(4);
    if (notStarted(d)) {
      heroNumber(w, d.daysToStart, d.daysToStart === 1 ? "day" : "days", kc("r1"));
      txt(w, "until the plan starts", 13, "regular", C.ink2);
      w.addSpacer();
      txt(w, `Day 1: ${day.subjects}`, 13, "semibold", C.ink, { lines: 2, scale: 0.8 });
      return w;
    }
    txt(w, day.label, 28, "bold", kc(day.kind), { scale: 0.5 });
    txt(w, day.subjects, 13, "regular", C.ink2, { lines: 2, scale: 0.85 });
    w.addSpacer();
    const st = statusLine(day);
    txt(w, st.text, 13, "semibold", st.color);
    w.addSpacer(5);
    blockBar(w, day, 123);
    return w;
  },
  medium(d) {
    const day = d.day;
    const w = card();
    const r = row(w, 14);
    const left = col(r);
    left.size = new Size(170, 0);
    header(left, "sun.max.fill", todayHeader(d), C.ink3);
    left.addSpacer(4);
    if (notStarted(d)) {
      heroNumber(left, d.daysToStart, d.daysToStart === 1 ? "day" : "days", kc("r1"));
      txt(left, "until the plan starts", 13, "regular", C.ink2);
      left.addSpacer();
      txt(left, `Day 1: ${day.subjects}`, 13, "semibold", C.ink, { lines: 2, scale: 0.8 });
    } else {
      txt(left, day.label, 28, "bold", kc(day.kind), { scale: 0.5 });
      txt(left, day.subjects, 13, "regular", C.ink2, { scale: 0.8 });
      left.addSpacer();
      const st = statusLine(day);
      txt(left, st.text, 13, "semibold", st.color);
      left.addSpacer(5);
      blockBar(left, day, 170);
    }
    const right = col(r, 6);
    const facts = [[String(d.daysLeft), "days to 20 May", C.ink]];
    if (d.nextGt) facts.push([d.nextGt.no, whenText(d.nextGt.inDays, d.nextGt.weekday), kc("gt")]);
    if (d.phase === "during" && d.backlog > 0) facts.push([String(d.backlog), d.backlog === 1 ? "day behind" : "days behind", C.bad]);
    else facts.push([pct(d.mcqAccuracy), "MCQ accuracy", C.ink]);
    for (const [v, label, color] of facts) {
      const f = col(right);
      txt(f, v, 16, "bold", color, { scale: 0.7 });
      txt(f, label, 11, "medium", C.ink3);
    }
    right.addSpacer();
    return w;
  },
  large(d) {
    const day = d.day;
    const w = card();
    header(w, "sun.max.fill", todayHeader(d), C.ink3, `${d.daysLeft} days to 20 May`);
    w.addSpacer(6);
    if (notStarted(d)) {
      heroNumber(w, d.daysToStart, d.daysToStart === 1 ? "day to go" : "days to go", kc("r1"));
      txt(w, `Day 1, Sat 16 Jan: ${day.subjects}`, 13, "regular", C.ink2, { lines: 2 });
    } else {
      const t = row(w, 8);
      t.bottomAlignContent();
      txt(t, day.label, 28, "bold", kc(day.kind), { scale: 0.5 });
      const st = statusLine(day);
      txt(t, st.text, 13, "semibold", st.color);
      t.addSpacer();
      txt(w, `${day.subjects}, ${day.revName}`, 13, "regular", C.ink2, { scale: 0.8 });
    }
    w.addSpacer(8);
    const list = col(w, 5);
    if (day.blocks.length) {
      day.blocks.slice(0, 4).forEach((b, i) => {
        const r = row(list, 8);
        r.centerAlignContent();
        const done = day.status === "Yes" || i < day.blocksDone;
        txt(r, done ? "●" : "○", 12, "bold", done ? kc(day.kind) : C.ink3);
        txt(r, b.topics, 13, done ? "regular" : "medium", done ? C.ink3 : C.ink, { scale: 0.8 });
        r.addSpacer();
        txt(r, b.subject, 11, "medium", C.ink3);
      });
    } else {
      txt(list, day.gt ? "Full-length test, then same-day analysis." : "Clear the backlog first, then weak areas.", 13, "regular", C.ink2, { lines: 2 });
    }
    w.addSpacer();
    weekStrip(w, d.week, d.today, 297);
    w.addSpacer(10);
    const b = row(w, 12);
    b.bottomAlignContent();
    const g = col(b);
    txt(g, "Next test", 11, "medium", C.ink3);
    txt(g, d.nextGt ? d.nextGt.no : "None left", 15, "bold", kc("gt"));
    txt(g, d.nextGt ? whenText(d.nextGt.inDays, d.nextGt.weekday) : " ", 11, "medium", C.ink2);
    b.addSpacer();
    const s = col(b);
    txt(s, "Behind", 11, "medium", C.ink3);
    txt(s, String(d.phase === "during" ? d.backlog : 0), 15, "bold", d.backlog > 0 && d.phase === "during" ? C.bad : C.ink);
    txt(s, "days", 11, "medium", C.ink2);
    b.addSpacer();
    const m = col(b);
    txt(m, "MCQ accuracy", 11, "medium", C.ink3);
    txt(m, pct(d.mcqAccuracy), 15, "bold", C.ink);
    txt(m, `${d.revisions.done}/76 revised`, 11, "medium", C.ink2);
    return w;
  },
  circular(d) {
    if (notStarted(d)) return lockCircular(0, String(d.daysToStart), "days");
    const day = d.day;
    const f = day.status === "Yes" ? 1 : day.blocks.length ? day.blocksDone / day.blocks.length : day.status === "Partial" ? 0.5 : 0;
    const label = day.kind === "gt" ? "GT" : day.kind === "buffer" ? "Buf" : day.label.split(" ")[0];
    return lockCircular(f, label, `D${day.dayNo}`);
  },
  rect(d) {
    if (notStarted(d)) return lockRect(["PG plan", `Starts in ${plural(d.daysToStart, "day")}`, `Day 1: ${d.day.subjects}`]);
    const day = d.day;
    const st = statusLine(day).text.replace("✓ ", "Done, ");
    return lockRect([`Day ${day.dayNo}: ${day.label}`, st, d.nextGt ? `${d.nextGt.no} ${whenText(d.nextGt.inDays, d.nextGt.weekday)}` : `${d.daysLeft} days to 20 May`]);
  },
  inline(d) {
    if (notStarted(d)) return lockInline(`PG plan starts in ${plural(d.daysToStart, "day")}`);
    const day = d.day;
    return lockInline(day.blocks.length ? `${day.label}: ${day.blocksDone}/${day.blocks.length} blocks, ${d.daysLeft}d left` : `${day.label}, ${d.daysLeft} days left`);
  },
};

// ======================================================================
// SCORES – grand tests
// ======================================================================
function deltaLine(parent, s, size = 13) {
  if (s.delta == null) return txt(parent, s.count ? "First score in" : "No score yet", size, "medium", C.ink3);
  const up = s.delta >= 0;
  return txt(parent, `${up ? "▲" : "▼"} ${Math.abs(s.delta)} vs last test`, size, "semibold", up ? C.good : C.bad);
}

/** All 26 test slots: entered scores as bars, the rest as stubs. */
function scoreSlots(d) {
  const by = Object.fromEntries(d.allScores.map((s) => [s.no, s.score]));
  return Array.from({ length: 26 }, (_, i) => by[`GT-${String(i + 1).padStart(2, "0")}`] ?? null);
}

const Scores = {
  title: "Scores",
  url: "/tests",
  small(d) {
    const s = d.scoreStats;
    const w = card("/tests");
    header(w, "chart.bar.fill", "Grand tests", kc("gt"));
    w.addSpacer(4);
    if (!s.count) {
      heroNumber(w, "–", `/ ${d.maxScore}`, C.ink3);
      txt(w, d.nextGt ? `First test ${whenText(d.nextGt.inDays, d.nextGt.weekday)}` : "No tests yet", 13, "regular", C.ink2, { lines: 2 });
      w.addSpacer();
      columns(w, Array(8).fill(null), { width: 123, height: 28, max: d.maxScore, color: kc("gt") });
      return w;
    }
    heroNumber(w, s.latest, `/ ${d.maxScore}`, kc("gt"));
    deltaLine(w, s);
    w.addSpacer();
    const last = d.allScores.slice(-8).map((x) => x.score);
    columns(w, last, { width: 123, height: 30, max: d.maxScore, color: (i) => (i === last.length - 1 ? kc("gt") : kc("gt", 0.35)) });
    w.addSpacer(4);
    txt(w, `Avg ${num(s.average)}, best ${num(s.best)}`, 11, "medium", C.ink3);
    return w;
  },
  medium(d) {
    const s = d.scoreStats;
    const w = card("/tests");
    header(w, "chart.bar.fill", "Grand tests", kc("gt"), `${s.count} of 26 entered`);
    w.addSpacer(6);
    const r = row(w, 14);
    const left = col(r, 2);
    left.size = new Size(104, 0);
    heroNumber(left, s.count ? s.latest : "–", `/ ${d.maxScore}`, s.count ? kc("gt") : C.ink3, 26);
    deltaLine(left, s, 12);
    left.addSpacer();
    txt(left, `Average ${num(s.average)}`, 12, "medium", C.ink2);
    txt(left, `Best ${num(s.best)}`, 12, "medium", C.ink2);
    const right = col(r, 4);
    const slots = scoreSlots(d);
    const lastIdx = slots.reduce((a, v, i) => (v != null ? i : a), -1);
    columns(right, slots, { width: 178, height: 74, max: d.maxScore, gap: 2, color: (i) => (i === lastIdx ? kc("gt") : kc("gt", 0.4)) });
    const lab = row(right);
    lab.size = new Size(178, 0);
    txt(lab, "GT-01", 10, "medium", C.ink3);
    lab.addSpacer();
    txt(lab, "GT-26", 10, "medium", C.ink3);
    return w;
  },
  large(d) {
    const s = d.scoreStats;
    const w = card("/tests");
    header(w, "chart.bar.fill", "Grand tests", kc("gt"), `${s.count} of 26 entered`);
    w.addSpacer(10);
    const stats = row(w);
    [
      ["Latest", s.count ? `${s.latest}` : "–", kc("gt")],
      ["Average", num(s.average), C.ink],
      ["Best", num(s.best), C.ink],
      ["Accuracy", pct(s.avgAccuracy), C.ink],
    ].forEach(([k, v, c], i) => {
      if (i) stats.addSpacer();
      const x = col(stats);
      txt(x, k, 11, "medium", C.ink3);
      txt(x, v, 20, "bold", c, { scale: 0.7 });
    });
    w.addSpacer(4);
    deltaLine(w, s, 12);
    w.addSpacer(10);
    const slots = scoreSlots(d);
    const lastIdx = slots.reduce((a, v, i) => (v != null ? i : a), -1);
    columns(w, slots, { width: 297, height: 150, max: d.maxScore, gap: 3, color: (i) => (i === lastIdx ? kc("gt") : kc("gt", 0.4)) });
    w.addSpacer(4);
    const lab = row(w);
    lab.size = new Size(297, 0);
    txt(lab, "GT-01", 10, "medium", C.ink3);
    lab.addSpacer();
    txt(lab, `out of ${d.maxScore}`, 10, "medium", C.ink3);
    lab.addSpacer();
    txt(lab, "GT-26", 10, "medium", C.ink3);
    w.addSpacer();
    const next = row(w, 8);
    next.centerAlignContent();
    symbol(next, "calendar", kc("gt"), 12);
    txt(next, d.nextGt ? `Next: ${d.nextGt.no} on ${d.nextGt.weekday} ${fmtShort(d.nextGt.date)}${d.nextGt.inDays <= 1 ? `, ${whenText(d.nextGt.inDays)}` : `, in ${d.nextGt.inDays} days`}` : "All 26 tests done", 13, "semibold", C.ink, { scale: 0.8 });
    return w;
  },
  circular(d) {
    const s = d.scoreStats;
    return lockCircular(s.count ? s.latest / d.maxScore : 0, s.count ? String(s.latest) : "–", "GT score");
  },
  rect(d) {
    const s = d.scoreStats;
    if (!s.count) return lockRect(["Grand tests", "No score yet", d.nextGt ? `${d.nextGt.no} ${whenText(d.nextGt.inDays, d.nextGt.weekday)}` : ""]);
    const last = d.allScores[d.allScores.length - 1];
    return lockRect([`${last.no}: ${s.latest}/${d.maxScore}`, s.delta == null ? `Avg ${num(s.average)}` : `${s.delta >= 0 ? "▲" : "▼"}${Math.abs(s.delta)}, avg ${num(s.average)}`, `Best ${num(s.best)}`]);
  },
  inline(d) {
    const s = d.scoreStats;
    return lockInline(s.count ? `GT ${s.latest} (${s.delta == null ? "first" : (s.delta >= 0 ? "▲" : "▼") + Math.abs(s.delta)}), avg ${num(s.average)}` : "No grand test score yet");
  },
};

// ======================================================================
// REVISIONS – 19 subjects × 4 revisions
// ======================================================================
const REV = ["", "Comprehensive", "Consolidation", "Intensive", "Final"];
const revTotal = (d) => d.revisionsByCycle.reduce((a, r) => a + r.done, 0);

const Revisions = {
  title: "Revisions",
  url: "/subjects",
  small(d) {
    const w = card("/subjects");
    header(w, "books.vertical.fill", "Revision", kc(`r${d.revisionNow}`));
    w.addSpacer(4);
    const done = revTotal(d);
    heroNumber(w, pct(done / 76), null, kc(`r${d.revisionNow}`));
    txt(w, `${done} of 76 done`, 13, "regular", C.ink2);
    w.addSpacer();
    const r = row(w, 9);
    r.bottomAlignContent();
    d.revisionsByCycle.forEach((c) => {
      const x = col(r, 3);
      const track = box(x, 22, 30, kc(`r${c.rev}`, 0.15), 5);
      track.layoutVertically();
      track.addSpacer();
      const h = Math.round((c.done / 19) * 30);
      if (h > 0) box(track, 22, h, kc(`r${c.rev}`), 5);
      txt(x, `R${c.rev}`, 10, c.rev === d.revisionNow ? "bold" : "medium", c.rev === d.revisionNow ? C.ink : C.ink3, { center: true });
    });
    return w;
  },
  medium(d) {
    const w = card("/subjects");
    const done = revTotal(d);
    header(w, "books.vertical.fill", "Revision", kc(`r${d.revisionNow}`), `${done} of 76 done`);
    w.addSpacer(8);
    const rows = col(w, 9);
    d.revisionsByCycle.forEach((c) => {
      const r = row(rows, 8);
      r.centerAlignContent();
      const now = c.rev === d.revisionNow;
      const name = col(r);
      name.size = new Size(118, 0);
      txt(name, `R${c.rev} ${REV[c.rev]}`, 12, now ? "bold" : "medium", now ? C.ink : C.ink2);
      bar(r, c.done / 19, 112, 7, kc(`r${c.rev}`));
      r.addSpacer();
      txt(r, `${c.done}/19`, 12, "semibold", now ? C.ink : C.ink3);
    });
    return w;
  },
  large(d) {
    const w = card("/subjects");
    const done = revTotal(d);
    header(w, "books.vertical.fill", "Revision", kc(`r${d.revisionNow}`), `${pct(done / 76)} of the syllabus`);
    w.addSpacer(10);
    const rows = col(w, 8);
    d.revisionsByCycle.forEach((c) => {
      const r = row(rows, 8);
      r.centerAlignContent();
      const now = c.rev === d.revisionNow;
      const name = col(r);
      name.size = new Size(118, 0);
      txt(name, `R${c.rev} ${REV[c.rev]}`, 12, now ? "bold" : "medium", now ? C.ink : C.ink2);
      bar(r, c.done / 19, 116, 7, kc(`r${c.rev}`));
      r.addSpacer();
      txt(r, `${c.done}/19`, 12, "semibold", now ? C.ink : C.ink3);
    });
    w.addSpacer(12);
    const k = `r${d.revisionNow}`;
    txt(w, `Subjects in R${d.revisionNow}`, 12, "semibold", C.ink3);
    w.addSpacer(6);
    const grid = col(w, 5);
    const perRow = 5;
    const tw = (297 - 5 * (perRow - 1)) / perRow;
    for (let i = 0; i < d.subjectsNow.length; i += perRow) {
      const r = row(grid, 5);
      d.subjectsNow.slice(i, i + perRow).forEach((s) => {
        const done = s.status === "Completed";
        const doing = s.status === "In Progress";
        const t = box(r, tw, 26, done ? kc(k) : doing ? kc(k, 0.28) : C.faint, 6);
        t.centerAlignContent();
        txt(t, done ? `✓ ${s.abbr}` : s.abbr, 11, "bold", done ? Color.white() : doing ? kc(k) : C.ink3, { scale: 0.6 });
      });
    }
    w.addSpacer();
    const legend = row(w, 10);
    [["✓ Done", C.ink2], ["Doing", kc(k)], ["Not started", C.ink3]].forEach(([l, c]) => txt(legend, l, 11, "medium", c));
    return w;
  },
  circular(d) {
    const done = revTotal(d);
    return lockCircular(done / 76, pct(done / 76), "revised");
  },
  rect(d) {
    const c = d.revisionsByCycle;
    return lockRect([`Revised ${revTotal(d)}/76`, `R1 ${c[0].done}/19, R2 ${c[1].done}/19`, `R3 ${c[2].done}/19, R4 ${c[3].done}/19`]);
  },
  inline(d) {
    const now = d.revisionsByCycle[d.revisionNow - 1];
    return lockInline(`R${d.revisionNow} ${now.done}/19, total ${revTotal(d)}/76`);
  },
};

// ======================================================================
// MCQ – accuracy and volume
// ======================================================================
const accColor = (v) => (v == null ? C.faint : v >= 0.7 ? kc("r1") : v >= 0.6 ? kc("r1", 0.6) : C.bad);
// Bars show accuracy above 40%, so changes of a few points are visible.
const accHeight = (v) => (v == null ? null : Math.max(0.04, (v - 0.4) / 0.6));

const Mcq = {
  title: "MCQs",
  small(d) {
    const w = card();
    header(w, "checkmark.circle.fill", "MCQs", kc("r1"));
    w.addSpacer(4);
    heroNumber(w, pct(d.mcqAccuracy), d.mcqAccuracy == null ? null : "right", d.mcqAccuracy == null ? C.ink3 : kc("r1"));
    txt(w, d.mcqTotal ? `${num(d.mcqTotal)} attempted` : notStarted(d) ? "Starts Sat 16 Jan" : "None logged yet", 13, "regular", C.ink2);
    w.addSpacer();
    const vals = d.weeks.map((x) => accHeight(x.accuracy));
    columns(w, vals.length ? vals : Array(8).fill(null), { width: 123, height: 28, max: 1, color: (i) => accColor(d.weeks[i]?.accuracy) });
    w.addSpacer(3);
    txt(w, "accuracy by week", 10, "medium", C.ink3);
    return w;
  },
  medium(d) {
    const w = card();
    const thisWeek = d.weeks[d.weeks.length - 1];
    header(w, "checkmark.circle.fill", "MCQs", kc("r1"), thisWeek ? `this week ${num(thisWeek.mcqs)}` : null);
    w.addSpacer(6);
    const r = row(w, 14);
    const left = col(r, 2);
    left.size = new Size(104, 0);
    heroNumber(left, pct(d.mcqAccuracy), d.mcqAccuracy == null ? null : "right", d.mcqAccuracy == null ? C.ink3 : kc("r1"), 26);
    txt(left, "overall accuracy", 12, "medium", C.ink3);
    left.addSpacer();
    txt(left, `${num(d.mcqTotal)} attempted`, 12, "semibold", C.ink2);
    const right = col(r, 4);
    const vals = d.weeks.map((x) => accHeight(x.accuracy));
    columns(right, vals.length ? vals : Array(8).fill(null), { width: 178, height: 72, max: 1, gap: 6, maxBar: 18, color: (i) => accColor(d.weeks[i]?.accuracy) });
    const lab = row(right);
    lab.size = new Size(178, 0);
    txt(lab, d.weeks[0] ? d.weeks[0].label : "", 10, "medium", C.ink3);
    lab.addSpacer();
    txt(lab, thisWeek ? pct(thisWeek.accuracy) + " this week" : "by week", 10, "semibold", C.ink3);
    return w;
  },
  large(d) {
    const w = card();
    const thisWeek = d.weeks[d.weeks.length - 1];
    header(w, "checkmark.circle.fill", "MCQs", kc("r1"), d.weeks.length ? `week ${d.weekIndex + 1} of 18` : "Starts 16 Jan");
    w.addSpacer(10);
    const stats = row(w);
    [
      ["Accuracy", pct(d.mcqAccuracy), kc("r1")],
      ["Attempted", num(d.mcqTotal), C.ink],
      ["This week", thisWeek ? num(thisWeek.mcqs) : "–", C.ink],
      ["Today", d.day.mcqTarget ? `${d.day.mcqAttempted ?? 0}/${d.day.mcqTarget}` : "–", C.ink],
    ].forEach(([k, v, c], i) => {
      if (i) stats.addSpacer();
      const x = col(stats);
      txt(x, k, 11, "medium", C.ink3);
      txt(x, v, 20, "bold", c, { scale: 0.6 });
    });
    w.addSpacer(12);
    txt(w, "Accuracy by week", 12, "semibold", C.ink3);
    w.addSpacer(4);
    const accs = d.weeks.map((x) => accHeight(x.accuracy));
    columns(w, accs.length ? accs : Array(8).fill(null), { width: 297, height: 90, max: 1, gap: 8, maxBar: 28, color: (i) => accColor(d.weeks[i]?.accuracy) });
    w.addSpacer(10);
    txt(w, "Questions per week", 12, "semibold", C.ink3);
    w.addSpacer(4);
    const vols = d.weeks.map((x) => x.mcqs);
    const mx = Math.max(1, ...vols);
    columns(w, vols.length ? vols : Array(8).fill(null), { width: 297, height: 64, max: mx, gap: 8, maxBar: 28, color: kc("r1", 0.45) });
    w.addSpacer(3);
    const lab = row(w);
    lab.size = new Size(297, 0);
    txt(lab, d.weeks[0] ? d.weeks[0].label : "", 10, "medium", C.ink3);
    lab.addSpacer();
    txt(lab, thisWeek ? thisWeek.label : "", 10, "medium", C.ink3);
    w.addSpacer();
    txt(w, "Bars show accuracy above 40%. Red is under 60%.", 10, "medium", C.ink3);
    return w;
  },
  circular(d) {
    return lockCircular(d.mcqAccuracy ?? 0, pct(d.mcqAccuracy), "MCQ");
  },
  rect(d) {
    const tw = d.weeks[d.weeks.length - 1];
    return lockRect([`MCQ accuracy ${pct(d.mcqAccuracy)}`, `${num(d.mcqTotal)} attempted`, tw ? `This week ${num(tw.mcqs)}, ${pct(tw.accuracy)}` : "Starts 16 Jan"]);
  },
  inline(d) {
    return lockInline(d.mcqTotal ? `MCQs ${pct(d.mcqAccuracy)} right, ${num(d.mcqTotal)} done` : "MCQs: none logged yet");
  },
};

// ======================================================================
// HOURS – planned vs studied
// ======================================================================
function pairedBars(parent, weeks, { width, height, gap = 6 }) {
  const n = Math.max(weeks.length, 1);
  const gw = Math.min(30, (width - gap * (n - 1)) / n);
  const bw = Math.max(2, (gw - 2) / 2);
  const max = Math.max(1, ...weeks.map((x) => Math.max(x.planned, x.hours)));
  const r = row(parent, gap);
  r.bottomAlignContent();
  r.size = new Size(width, height);
  weeks.forEach((x) => {
    const g = row(r, 2);
    g.bottomAlignContent();
    box(g, bw, Math.max(3, Math.round((x.planned / max) * height)), C.track, Math.min(3, bw / 2));
    box(g, bw, Math.max(3, Math.round((x.hours / max) * height)), x.hours >= x.planned * 0.9 ? kc("r1") : kc("r1", 0.6), Math.min(3, bw / 2));
  });
  r.addSpacer();
  return r;
}

const Hours = {
  title: "Hours",
  small(d) {
    const w = card();
    header(w, "clock.fill", "Study hours", kc("r1"));
    w.addSpacer(4);
    heroNumber(w, `${Math.round(d.hoursLast7)}`, "h", kc("r1"));
    txt(w, notStarted(d) ? "Starts Sat 16 Jan" : `of ${Math.round(d.plannedLast7)} h, last 7 days`, 12, "regular", C.ink2);
    w.addSpacer();
    bar(w, d.plannedLast7 ? d.hoursLast7 / d.plannedLast7 : 0, 123, 7, kc("r1"));
    w.addSpacer(6);
    txt(w, `${num(d.hoursTotal)} of ${num(d.hoursPlanned)} h in all`, 11, "medium", C.ink3);
    return w;
  },
  medium(d) {
    const w = card();
    header(w, "clock.fill", "Study hours", kc("r1"), `${num(d.hoursTotal)} of ${num(d.hoursPlanned)} h`);
    w.addSpacer(6);
    const r = row(w, 14);
    const left = col(r, 2);
    left.size = new Size(104, 0);
    heroNumber(left, `${Math.round(d.hoursLast7)}`, "h", kc("r1"), 26);
    txt(left, "last 7 days", 12, "medium", C.ink3);
    left.addSpacer();
    txt(left, `planned ${Math.round(d.plannedLast7)} h`, 12, "semibold", C.ink2);
    const right = col(r, 4);
    if (d.weeks.length) pairedBars(right, d.weeks, { width: 178, height: 72 });
    else {
      const e = box(right, 178, 72, C.faint, 8);
      e.centerAlignContent();
      txt(e, "Weeks fill in from 16 Jan", 11, "medium", C.ink3);
    }
    const lab = row(right, 8);
    lab.size = new Size(178, 0);
    txt(lab, "▌planned", 10, "medium", C.ink3);
    txt(lab, "▌studied", 10, "semibold", kc("r1"));
    return w;
  },
  large(d) {
    const w = card();
    header(w, "clock.fill", "Study hours", kc("r1"), d.weeks.length ? `week ${d.weekIndex + 1} of 18` : "Starts 16 Jan");
    w.addSpacer(10);
    const days7 = Math.max(1, Math.min(7, d.weekIndex >= 0 ? 7 : 1));
    const stats = row(w);
    [
      ["Last 7 days", hrs(Math.round(d.hoursLast7 * 10) / 10), kc("r1")],
      ["Per day", hrs(Math.round((d.hoursLast7 / days7) * 10) / 10), C.ink],
      ["In all", `${num(d.hoursTotal)} h`, C.ink],
      ["Of plan", pct(d.hoursPlanned ? d.hoursTotal / d.hoursPlanned : 0), C.ink],
    ].forEach(([k, v, c], i) => {
      if (i) stats.addSpacer();
      const x = col(stats);
      txt(x, k, 11, "medium", C.ink3);
      txt(x, v, 20, "bold", c, { scale: 0.6 });
    });
    w.addSpacer(12);
    txt(w, "Planned and studied, by week", 12, "semibold", C.ink3);
    w.addSpacer(6);
    if (d.weeks.length) pairedBars(w, d.weeks, { width: 297, height: 170, gap: 8 });
    else {
      const e = box(w, 297, 170, C.faint, 10);
      e.centerAlignContent();
      txt(e, "Weeks fill in from Sat 16 Jan", 13, "medium", C.ink3);
    }
    w.addSpacer(4);
    const lab = row(w);
    lab.size = new Size(297, 0);
    txt(lab, d.weeks[0] ? d.weeks[0].label : "", 10, "medium", C.ink3);
    lab.addSpacer();
    txt(lab, d.weeks.length ? d.weeks[d.weeks.length - 1].label : "", 10, "medium", C.ink3);
    w.addSpacer();
    const leg = row(w, 12);
    txt(leg, "▌planned", 11, "medium", C.ink3);
    txt(leg, "▌studied", 11, "semibold", kc("r1"));
    return w;
  },
  circular(d) {
    const f = d.plannedLast7 ? d.hoursLast7 / d.plannedLast7 : 0;
    return lockCircular(f, `${Math.round(d.hoursLast7)}h`, "7 days");
  },
  rect(d) {
    return lockRect([`Study ${Math.round(d.hoursLast7)} h this week`, `of ${Math.round(d.plannedLast7)} h planned`, `${num(d.hoursTotal)} h in all`]);
  },
  inline(d) {
    return lockInline(`${Math.round(d.hoursLast7)} of ${Math.round(d.plannedLast7)} h in 7 days`);
  },
};

// ======================================================================
// CONSISTENCY – 125-day heat map and streaks
// ======================================================================
const STATUS_COLOR = {
  y: () => kc("r1"),
  p: () => kc("r1", 0.45),
  n: () => new Color("#d64545", 0.55),
  m: () => new Color("#d64545", 0.25),
  f: () => C.faint,
};

/** Weeks as columns (Sat to Fri), days as rows: the whole plan in one grid. */
function heatmap(parent, d, cell, gap) {
  const s = d.statuses;
  const todayIdx = d.phase === "during" ? d.day.dayNo - 1 : -1;
  const g = row(parent, gap);
  for (let c = 0; c * 7 < s.length; c++) {
    const colStack = col(g, gap);
    for (let r = 0; r < 7; r++) {
      const i = c * 7 + r;
      if (i >= s.length) {
        box(colStack, cell, cell, null);
        continue;
      }
      const b = box(colStack, cell, cell, STATUS_COLOR[s[i]](), Math.max(2, cell / 4));
      if (i === todayIdx) {
        b.borderWidth = 1.5;
        b.borderColor = C.ink;
      }
    }
  }
  return g;
}

const doneCount = (d) => [...d.statuses].filter((c) => c === "y").length;

const Consistency = {
  title: "Consistency",
  url: "/plan",
  small(d) {
    const w = card("/plan");
    header(w, "flame.fill", "Streak", kc("r1"));
    w.addSpacer(4);
    heroNumber(w, d.streak.current, d.streak.current === 1 ? "day" : "days", d.streak.current ? kc("r1") : C.ink3);
    txt(w, `best ${d.streak.best}, ${doneCount(d)}/125 done`, 12, "regular", C.ink2, { scale: 0.85 });
    w.addSpacer();
    // The last 14 plan days up to today, two rows of seven.
    const end = d.phase === "before" ? 14 : Math.min(125, d.phase === "after" ? 125 : d.day.dayNo);
    const from = Math.max(0, end - 14);
    const last = d.statuses.slice(from, end).padEnd(14, "f");
    const grid = col(w, 3);
    for (let r = 0; r < 2; r++) {
      const line = row(grid, 3);
      for (let i = 0; i < 7; i++) {
        const idx = r * 7 + i;
        const b = box(line, 15, 15, STATUS_COLOR[last[idx]](), 4);
        if (d.phase === "during" && from + idx === d.day.dayNo - 1) {
          b.borderWidth = 1.5;
          b.borderColor = C.ink;
        }
      }
    }
    return w;
  },
  medium(d) {
    const w = card("/plan");
    header(w, "flame.fill", "Consistency", kc("r1"), `${doneCount(d)} of 125 days done`);
    w.addSpacer(8);
    const r = row(w, 12);
    const left = col(r, 2);
    left.size = new Size(78, 0);
    heroNumber(left, d.streak.current, null, d.streak.current ? kc("r1") : C.ink3, 26);
    txt(left, "day streak", 12, "medium", C.ink3);
    left.addSpacer();
    txt(left, `best ${d.streak.best}`, 12, "semibold", C.ink2);
    txt(left, `${d.phase === "during" ? d.backlog : 0} behind`, 12, "semibold", d.backlog && d.phase === "during" ? C.bad : C.ink2);
    heatmap(r, d, 9, 2);
    return w;
  },
  large(d) {
    const w = card("/plan");
    header(w, "flame.fill", "Consistency", kc("r1"), "16 Jan to 20 May");
    w.addSpacer(10);
    const stats = row(w);
    [
      ["Streak", `${d.streak.current}`, d.streak.current ? kc("r1") : C.ink3],
      ["Best", `${d.streak.best}`, C.ink],
      ["Done", `${doneCount(d)}/125`, C.ink],
      ["Behind", `${d.phase === "during" ? d.backlog : 0}`, d.backlog && d.phase === "during" ? C.bad : C.ink],
    ].forEach(([k, v, c], i) => {
      if (i) stats.addSpacer();
      const x = col(stats);
      txt(x, k, 11, "medium", C.ink3);
      txt(x, v, 20, "bold", c, { scale: 0.6 });
    });
    w.addSpacer(14);
    const months = row(w);
    // Week columns start on Saturdays from 16 Jan: Feb 6 is column 3, Mar 6 is 7, Apr 3 is 11, May 1 is 15.
    const cw = 14 + 2.5;
    [["Jan", 0], ["Feb", 3], ["Mar", 7], ["Apr", 11], ["May", 15]].forEach(([m, c], i, arr) => {
      const next = i + 1 < arr.length ? arr[i + 1][1] : 18;
      const s = col(months);
      s.size = new Size((next - c) * cw, 0);
      txt(s, m, 10, "medium", C.ink3);
    });
    w.addSpacer(3);
    heatmap(w, d, 14, 2.5);
    w.addSpacer(8);
    txt(w, "Each column is a week, Saturday at the top.", 11, "medium", C.ink3);
    w.addSpacer();
    const leg = row(w, 6);
    leg.centerAlignContent();
    [["y", "done"], ["p", "partly"], ["m", "missed"], ["f", "to come"]].forEach(([k, l]) => {
      box(leg, 10, 10, STATUS_COLOR[k](), 3);
      txt(leg, l, 11, "medium", C.ink3);
      leg.addSpacer(4);
    });
    return w;
  },
  circular(d) {
    return lockCircular(doneCount(d) / 125, `${d.streak.current}`, "streak");
  },
  rect(d) {
    return lockRect([`Streak ${plural(d.streak.current, "day")}`, `Best ${d.streak.best}, ${doneCount(d)}/125 done`, d.phase === "during" && d.backlog ? `${d.backlog} days behind` : "On track"]);
  },
  inline(d) {
    return lockInline(`Streak ${d.streak.current}, ${doneCount(d)}/125 days done`);
  },
};

// ======================================================================
const VIEWS = { today: Today, scores: Scores, revisions: Revisions, mcq: Mcq, hours: Hours, consistency: Consistency };
const ALIASES = { gt: "scores", tests: "scores", score: "scores", revision: "revisions", subjects: "revisions", mcqs: "mcq", accuracy: "mcq", hour: "hours", time: "hours", streak: "consistency", heatmap: "consistency", plan: "today" };

function pickView(param) {
  const p = (param || "").toString().trim().toLowerCase();
  return VIEWS[p] ? p : ALIASES[p] || VIEW_DEFAULT;
}

function messageWidget(family, title, body) {
  if (family.startsWith("accessory")) return family === "accessoryInline" ? lockInline(`PG Planner: ${title}`) : lockRect(["PG Planner", title]);
  const w = new ListWidget();
  w.backgroundColor = C.card;
  w.setPadding(14, 16, 14, 16);
  txt(w, "PG Planner", 13, "semibold", C.ink3);
  w.addSpacer(6);
  txt(w, title, 17, "bold", C.ink, { lines: 2, scale: 0.8 });
  w.addSpacer(4);
  txt(w, body, 13, "regular", C.ink2, { lines: 4, scale: 0.8 });
  w.addSpacer();
  return w;
}

function build(family, viewName, res) {
  if (res.error === "nopass") return messageWidget(family, "Sign in once", "Open Scriptable and tap ▶ on this script to enter the passcode.");
  if (res.error === "badpass") return messageWidget(family, "Passcode changed", "Open Scriptable and run this script to enter the new passcode.");
  if (res.error === "offline") return messageWidget(family, "No connection", "The widget fills in again once this device is online.");
  const v = VIEWS[viewName];
  const d = res.data;
  let w;
  switch (family) {
    case "accessoryCircular": w = v.circular(d); break;
    case "accessoryRectangular": w = v.rect(d); break;
    case "accessoryInline": w = v.inline(d); break;
    case "large":
    case "extraLarge": w = v.large(d); break;
    case "medium": w = v.medium(d); break;
    default: w = v.small(d);
  }
  if (!w.url) w.url = BASE + (v.url || "/");
  if (!family.startsWith("accessory")) staleNote(w, res);
  return w;
}

function nextRefresh() {
  const now = new Date();
  const soon = new Date(now.getTime() + REFRESH_MIN * 60 * 1000);
  const midnight = new Date(now);
  midnight.setHours(24, 1, 0, 0); // just after midnight, so the new day shows on time
  return soon < midnight ? soon : midnight;
}

async function main() {
  const viewName = pickView(args.widgetParameter);
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    const w = build(config.widgetFamily || "small", viewName, await getData());
    w.refreshAfterDate = nextRefresh();
    Script.setWidget(w);
    Script.complete();
    return;
  }

  // Inside the Scriptable app: sign in, then preview.
  if (!Keychain.contains(KEY)) {
    if (!(await askPasscode())) return Script.complete();
  }
  let res = await getData();
  if (res.error === "badpass") {
    if (!(await askPasscode("That passcode didn't work. Enter the planner passcode."))) return Script.complete();
    res = await getData();
  }
  const menu = new Alert();
  menu.title = `PG Planner: ${VIEWS[viewName].title}`;
  menu.message = res.error ? "Couldn't load the plan. Check the connection and try again." : "Signed in. Add it from the Home Screen. Preview a size:";
  ["Small", "Medium", "Large"].forEach((s) => menu.addAction(s));
  menu.addAction("Change passcode");
  menu.addCancelAction("Done");
  const pick = await menu.presentSheet();
  if (pick === 3) {
    await askPasscode();
  } else if (pick >= 0 && pick <= 2) {
    const fam = ["small", "medium", "large"][pick];
    const w = build(fam, viewName, res);
    if (fam === "small") await w.presentSmall();
    else if (fam === "medium") await w.presentMedium();
    else await w.presentLarge();
  }
  Script.complete();
}

await main();
