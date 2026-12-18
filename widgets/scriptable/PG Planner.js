// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;

/*
 * NEET PG Planner – Home Screen & Lock Screen widget for Scriptable (iPhone / iPad).
 *
 * Setup (once):
 *   1. Install "Scriptable" from the App Store.
 *   2. In Scriptable tap +, paste this whole file, name it "PG Planner".
 *   3. Tap ▶ once: enter the planner passcode (it is saved in the iOS Keychain, not in this file).
 *   4. Home Screen: hold → Edit → Add Widget → Scriptable → pick a size → tap the widget → Script: PG Planner.
 *      Lock Screen: customise the Lock Screen → add a Scriptable widget → Script: PG Planner.
 */

const BASE = "https://medico-planner-nine.vercel.app";
const KEY = "pgplanner.passcode";
const CACHE = "pgplanner-widget.json";
const REFRESH_MIN = 20;

// ---------- colours (same as the app; light / dark) ----------
const dyn = (l, d) => Color.dynamic(new Color(l), new Color(d));
const C = {
  ink: dyn("#1a2238", "#eef1f7"),
  ink2: dyn("#4a5268", "#b0b7c8"),
  ink3: dyn("#868da0", "#7c849a"),
  bg: dyn("#f3f5f9", "#0c1020"),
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
const kindColor = (k, a = 1) => {
  const [l, d] = KIND[k] || KIND.r1;
  return Color.dynamic(new Color(l, a), new Color(d, a));
};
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

function cacheFile() {
  const fm = FileManager.local();
  return [fm, fm.joinPath(fm.documentsDirectory(), CACHE)];
}

function readCache() {
  try {
    const [fm, path] = cacheFile();
    return fm.fileExists(path) ? JSON.parse(fm.readString(path)) : null;
  } catch (e) {
    return null;
  }
}

function writeCache(obj) {
  try {
    const [fm, path] = cacheFile();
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

/** Returns {data, error, fetchedAt}. Falls back to the last good copy when offline. */
async function getData() {
  if (!Keychain.contains(KEY)) return { error: "nopass" };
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
    const cached = readCache();
    // A cached copy from an earlier day would show the wrong plan, so only reuse today's.
    if (cached && cached.data && cached.data.today === localDate()) return { ...cached, stale: true };
    return { error: "offline" };
  }
}

// ---------- small helpers ----------
function addText(stack, str, size, weight, color, opts = {}) {
  const t = stack.addText(String(str));
  t.font = font(size, weight);
  t.textColor = color;
  t.lineLimit = opts.lines ?? 1;
  if (opts.scale) t.minimumScaleFactor = opts.scale;
  if (opts.right) t.rightAlignText();
  if (opts.center) t.centerAlignText();
  return t;
}

function hstack(parent, spacing = 0) {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.spacing = spacing;
  return s;
}

function vstack(parent, spacing = 0) {
  const s = parent.addStack();
  s.layoutVertically();
  s.spacing = spacing;
  return s;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function whenText(inDays, weekday) {
  if (inDays === 0) return "today";
  if (inDays === 1) return "tomorrow";
  if (inDays < 7) return weekday;
  return `in ${inDays} days`;
}

function fmtDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[m - 1]}`;
}

/** Hero text for the day: "MED", "GT-04", "Buffer". */
function hero(day) {
  return day.label;
}

/** One line under the hero that says where she stands today. */
function statusLine(day) {
  if (day.status === "Yes") return { text: "✓ Done", color: C.good };
  if (day.gt) return { text: "Grand test day", color: kindColor("gt") };
  if (day.blocks.length) return { text: `${day.blocksDone} of ${day.blocks.length} blocks`, color: C.ink2 };
  if (day.status === "Partial") return { text: "◐ Partly done", color: C.warn };
  return { text: `${day.plannedHours} h planned`, color: C.ink2 };
}

/** Segmented bar: one segment per study block, filled when ticked. */
function blockBar(parent, day, width, height = 6) {
  const row = hstack(parent, 3);
  const n = Math.max(1, day.blocks.length || 1);
  const seg = (width - 3 * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const s = row.addStack();
    s.size = new Size(seg, height);
    s.cornerRadius = height / 2;
    const filled = day.status === "Yes" || (day.blocks.length ? i < day.blocksDone : day.status === "Partial" ? i === 0 : false);
    s.backgroundColor = filled ? kindColor(day.kind) : kindColor(day.kind, 0.2);
  }
  return row;
}

/** Seven day tiles around today: colour = revision cycle, filled = done, red = missed. */
function weekStrip(parent, week, today, width, tileH = 30) {
  const row = hstack(parent, 4);
  const w = (width - 4 * 6) / 7;
  for (const d of week) {
    const col = vstack(row, 3);
    col.size = new Size(w, 0);
    const wd = hstack(col);
    wd.addSpacer();
    addText(wd, d.weekday.slice(0, 1), 11, d.date === today ? "bold" : "medium", d.date === today ? C.ink : C.ink3);
    wd.addSpacer();
    const tile = col.addStack();
    tile.size = new Size(w, tileH);
    tile.cornerRadius = 7;
    tile.centerAlignContent();
    const done = d.status === "Yes";
    tile.backgroundColor = done ? kindColor(d.kind) : d.missed ? new Color("#d64545", 0.22) : kindColor(d.kind, 0.16);
    if (d.date === today) {
      tile.borderWidth = 2;
      tile.borderColor = C.ink;
    }
    const short = d.kind === "gt" ? "GT" : d.kind === "buffer" ? "Buf" : d.label.split(" ")[0];
    const mark = done ? "✓" : d.status === "Partial" ? "◐" : short;
    addText(tile, mark, done ? 13 : 10, "bold", done ? Color.white() : d.missed ? C.bad : kindColor(d.kind), { scale: 0.6 });
  }
  return row;
}

/** Bars of the latest grand-test scores (last one highlighted). */
function scoreBars(parent, scores, maxScore, width, height) {
  const row = hstack(parent, 3);
  row.bottomAlignContent();
  const n = Math.max(scores.length, 1);
  const bw = Math.min(14, (width - 3 * (n - 1)) / n);
  scores.forEach((s, i) => {
    const b = row.addStack();
    b.size = new Size(bw, Math.max(3, Math.round((Math.max(0, s.score) / maxScore) * height)));
    b.cornerRadius = 3;
    b.backgroundColor = i === scores.length - 1 ? kindColor("gt") : kindColor("gt", 0.35);
  });
  return row;
}

function staleNote(parent, res) {
  if (!res.stale) return;
  const t = new Date(res.fetchedAt);
  addText(parent, `Offline, as of ${t.getHours()}:${String(t.getMinutes()).padStart(2, "0")}`, 10, "medium", C.ink3);
}

// ---------- message widgets (no passcode, offline) ----------
function messageWidget(family, title, body) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(14, 14, 14, 14);
  if (family.startsWith("accessory")) {
    addText(w, family === "accessoryCircular" ? "PG" : `PG Planner: ${title}`, 12, "semibold", Color.white(), { lines: 2 });
    return w;
  }
  addText(w, "PG Planner", 13, "semibold", C.ink3);
  w.addSpacer(6);
  addText(w, title, 17, "bold", C.ink, { lines: 2, scale: 0.8 });
  w.addSpacer(4);
  addText(w, body, 13, "regular", C.ink2, { lines: 4, scale: 0.8 });
  w.addSpacer();
  return w;
}

// ---------- Home Screen widgets ----------
function headerLine(d) {
  if (d.phase === "before") return `Starts Sat 16 Jan`;
  if (d.phase === "after") return `Plan complete`;
  return `Day ${d.day.dayNo} of 125`;
}

function smallWidget(res) {
  const d = res.data;
  const day = d.day;
  const w = new ListWidget();
  w.backgroundColor = C.card;
  w.setPadding(14, 14, 14, 14);
  w.url = `${BASE}/`;

  const top = hstack(w);
  addText(top, headerLine(d), 12, "semibold", C.ink3);
  top.addSpacer();

  w.addSpacer(4);
  if (d.phase === "before") {
    addText(w, plural(d.daysToStart, "day"), 28, "bold", kindColor("r1"), { scale: 0.6 });
    addText(w, "until the plan starts", 13, "regular", C.ink2);
    w.addSpacer();
    addText(w, `Day 1: ${day.subjects}`, 13, "semibold", C.ink, { lines: 2, scale: 0.8 });
    return w;
  }
  addText(w, hero(day), 28, "bold", kindColor(day.kind), { scale: 0.5 });
  addText(w, day.subjects, 13, "regular", C.ink2, { lines: 2, scale: 0.85 });
  w.addSpacer();
  const st = statusLine(day);
  addText(w, st.text, 13, "semibold", st.color);
  w.addSpacer(5);
  blockBar(w, day, 127);
  staleNote(w, res);
  return w;
}

function mediumWidget(res) {
  const d = res.data;
  const day = d.day;
  const w = new ListWidget();
  w.backgroundColor = C.card;
  w.setPadding(14, 16, 14, 16);
  w.url = `${BASE}/`;

  const row = hstack(w, 14);
  // Left: today
  const left = vstack(row, 0);
  left.size = new Size(170, 0);
  addText(left, headerLine(d), 12, "semibold", C.ink3);
  left.addSpacer(4);
  if (d.phase === "before") {
    addText(left, plural(d.daysToStart, "day"), 28, "bold", kindColor("r1"), { scale: 0.6 });
    addText(left, "until the plan starts", 13, "regular", C.ink2);
    left.addSpacer();
    addText(left, `Day 1: ${day.subjects}`, 13, "semibold", C.ink, { lines: 2, scale: 0.8 });
  } else {
    addText(left, hero(day), 28, "bold", kindColor(day.kind), { scale: 0.5 });
    addText(left, day.subjects, 13, "regular", C.ink2, { lines: 2, scale: 0.85 });
    left.addSpacer();
    const st = statusLine(day);
    addText(left, st.text, 13, "semibold", st.color);
    left.addSpacer(5);
    blockBar(left, day, 170);
  }

  // Right: the countdown, the next grand test and what needs attention
  const right = vstack(row, 8);
  right.addSpacer(2);
  const facts = [[String(d.daysLeft), "days to 20 May", C.ink]];
  if (d.nextGt) facts.push([d.nextGt.no, whenText(d.nextGt.inDays, d.nextGt.weekday), kindColor("gt")]);
  if (d.phase === "during" && d.backlog > 0) facts.push([String(d.backlog), d.backlog === 1 ? "day behind" : "days behind", C.bad]);
  else facts.push([d.mcqAccuracy == null ? "–" : `${Math.round(d.mcqAccuracy * 100)}%`, "MCQ accuracy", C.ink]);
  for (const [v, label, color] of facts) {
    const f = vstack(right, 0);
    addText(f, v, 17, "bold", color, { scale: 0.7 });
    addText(f, label, 11, "medium", C.ink3);
  }
  right.addSpacer();
  staleNote(w, res);
  return w;
}

function largeWidget(res) {
  const d = res.data;
  const day = d.day;
  const w = new ListWidget();
  w.backgroundColor = C.card;
  w.setPadding(16, 16, 14, 16);
  w.url = `${BASE}/`;
  const W = 297;

  const head = hstack(w);
  addText(head, headerLine(d), 13, "semibold", C.ink3);
  head.addSpacer();
  addText(head, `${d.daysLeft} days to 20 May`, 13, "semibold", C.ink3);
  w.addSpacer(6);

  if (d.phase === "before") {
    addText(w, `${plural(d.daysToStart, "day")} to go`, 28, "bold", kindColor("r1"), { scale: 0.6 });
    addText(w, `Day 1, Sat 16 Jan: ${day.subjects}`, 15, "regular", C.ink2, { lines: 2 });
  } else {
    const t = hstack(w, 8);
    t.bottomAlignContent();
    addText(t, hero(day), 28, "bold", kindColor(day.kind), { scale: 0.5 });
    const st = statusLine(day);
    addText(t, st.text, 13, "semibold", st.color);
    t.addSpacer();
    addText(w, `${day.subjects}, ${day.revName}`, 13, "regular", C.ink2, { lines: 1, scale: 0.8 });
  }
  w.addSpacer(8);

  // Today's blocks (or the grand-test / buffer note)
  const list = vstack(w, 5);
  if (day.blocks.length) {
    day.blocks.slice(0, 4).forEach((b, i) => {
      const r = hstack(list, 8);
      r.centerAlignContent();
      const done = day.status === "Yes" || i < day.blocksDone;
      addText(r, done ? "●" : "○", 12, "bold", done ? kindColor(day.kind) : C.ink3);
      addText(r, b.topics, 13, done ? "regular" : "medium", done ? C.ink3 : C.ink, { scale: 0.8 });
      r.addSpacer();
      addText(r, b.subject, 11, "medium", C.ink3);
    });
  } else {
    const note = day.gt ? "Full-length test, then same-day analysis and the error notebook." : "Clear the backlog first, then weak areas from the last grand test.";
    addText(list, note, 13, "regular", C.ink2, { lines: 2 });
  }
  w.addSpacer();

  // Week around today
  weekStrip(w, d.week, d.today, W, 28);
  w.addSpacer(10);

  // Bottom: next test, score trend, open errors
  const bottom = hstack(w, 12);
  bottom.bottomAlignContent();
  const gtCol = vstack(bottom, 0);
  addText(gtCol, "Next test", 11, "medium", C.ink3);
  addText(gtCol, d.nextGt ? d.nextGt.no : "None left", 15, "bold", kindColor("gt"));
  addText(gtCol, d.nextGt ? whenText(d.nextGt.inDays, d.nextGt.weekday) : " ", 11, "medium", C.ink2);
  bottom.addSpacer();
  const sc = vstack(bottom, 2);
  if (d.scores.length) {
    const last = d.scores[d.scores.length - 1];
    addText(sc, `Last score ${last.score}/${d.maxScore}`, 11, "medium", C.ink3);
    scoreBars(sc, d.scores, d.maxScore, 120, 26);
  } else {
    addText(sc, "Scores", 11, "medium", C.ink3);
    addText(sc, "After GT-01", 13, "semibold", C.ink2);
  }
  bottom.addSpacer();
  const mc = vstack(bottom, 0);
  addText(mc, "MCQ accuracy", 11, "medium", C.ink3);
  addText(mc, d.mcqAccuracy == null ? "–" : `${Math.round(d.mcqAccuracy * 100)}%`, 15, "bold", C.ink);
  addText(mc, `${d.revisions.done}/76 revised`, 11, "medium", C.ink2);
  staleNote(w, res);
  return w;
}

// ---------- Lock Screen widgets ----------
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

function dayFraction(day) {
  if (day.status === "Yes") return 1;
  if (day.blocks.length) return day.blocksDone / day.blocks.length;
  return day.status === "Partial" ? 0.5 : 0;
}

function circularWidget(res) {
  const d = res.data;
  const w = new ListWidget();
  w.addAccessoryWidgetBackground = true;
  w.url = `${BASE}/`;
  const z = w.addStack();
  z.size = new Size(58, 58);
  z.backgroundImage = ringImage(d.phase === "during" ? dayFraction(d.day) : 0);
  z.centerAlignContent();
  const v = vstack(z, 0);
  v.centerAlignContent();
  if (d.phase === "before") {
    addText(v, String(d.daysToStart), 16, "bold", Color.white(), { center: true, scale: 0.6 });
    addText(v, "days", 9, "medium", Color.white(), { center: true });
  } else {
    const label = d.day.kind === "gt" ? "GT" : d.day.kind === "buffer" ? "Buf" : d.day.label.split(" ")[0];
    addText(v, label, 13, "bold", Color.white(), { center: true, scale: 0.6 });
    addText(v, `D${d.day.dayNo}`, 9, "medium", Color.white(), { center: true });
  }
  return w;
}

function rectangularWidget(res) {
  const d = res.data;
  const day = d.day;
  const w = new ListWidget();
  w.url = `${BASE}/`;
  if (d.phase === "before") {
    addText(w, "PG plan", 13, "bold", Color.white());
    addText(w, `Starts in ${plural(d.daysToStart, "day")}`, 13, "regular", Color.white());
    addText(w, `Day 1: ${day.subjects}`, 12, "regular", Color.white(), { scale: 0.8 });
    return w;
  }
  addText(w, `Day ${day.dayNo}: ${day.label}`, 13, "bold", Color.white(), { scale: 0.8 });
  const st = statusLine(day);
  addText(w, st.text.replace("✓ ", "Done, "), 13, "regular", Color.white(), { scale: 0.8 });
  const third = d.nextGt ? `${d.nextGt.no} ${whenText(d.nextGt.inDays, d.nextGt.weekday)}` : `${d.daysLeft} days to 20 May`;
  addText(w, third, 12, "regular", Color.white(), { scale: 0.8 });
  return w;
}

function inlineWidget(res) {
  const d = res.data;
  const w = new ListWidget();
  w.url = `${BASE}/`;
  const t =
    d.phase === "before"
      ? `PG plan starts in ${plural(d.daysToStart, "day")}`
      : d.day.blocks.length
        ? `${d.day.label}: ${d.day.blocksDone}/${d.day.blocks.length} blocks, ${d.daysLeft}d left`
        : `${d.day.label}, ${d.daysLeft} days left`;
  addText(w, t, 12, "regular", Color.white());
  return w;
}

// ---------- build ----------
function build(family, res) {
  if (res.error === "nopass") return messageWidget(family, "Sign in once", "Open Scriptable and tap ▶ on PG Planner to enter the passcode.");
  if (res.error === "badpass") return messageWidget(family, "Passcode changed", "Open Scriptable and run PG Planner to enter the new passcode.");
  if (res.error === "offline") return messageWidget(family, "No connection", "The plan shows again once this device is online.");
  switch (family) {
    case "accessoryCircular":
      return circularWidget(res);
    case "accessoryRectangular":
      return rectangularWidget(res);
    case "accessoryInline":
      return inlineWidget(res);
    case "large":
    case "extraLarge":
      return largeWidget(res);
    case "medium":
      return mediumWidget(res);
    default:
      return smallWidget(res);
  }
}

function nextRefresh() {
  const now = new Date();
  const soon = new Date(now.getTime() + REFRESH_MIN * 60 * 1000);
  const midnight = new Date(now);
  midnight.setHours(24, 1, 0, 0); // just after midnight, so the new day appears on time
  return soon < midnight ? soon : midnight;
}

async function main() {
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    const family = config.widgetFamily || "small";
    const w = build(family, await getData());
    w.refreshAfterDate = nextRefresh();
    Script.setWidget(w);
    Script.complete();
    return;
  }

  // Run inside the Scriptable app: sign in, then preview.
  if (!Keychain.contains(KEY)) {
    if (!(await askPasscode())) return Script.complete();
  }
  let res = await getData();
  if (res.error === "badpass") {
    if (!(await askPasscode("That passcode didn't work. Enter the planner passcode."))) return Script.complete();
    res = await getData();
  }
  const menu = new Alert();
  menu.title = "PG Planner";
  menu.message = res.error ? "Couldn't load the plan. Check the connection and try again." : "Signed in. Add the widget from the Home Screen. Preview a size:";
  ["Small", "Medium", "Large"].forEach((s) => menu.addAction(s));
  menu.addAction("Change passcode");
  menu.addCancelAction("Done");
  const pick = await menu.presentSheet();
  if (pick === 3) {
    await askPasscode();
  } else if (pick >= 0 && pick <= 2) {
    const fam = ["small", "medium", "large"][pick];
    const w = build(fam, res);
    if (fam === "small") await w.presentSmall();
    else if (fam === "medium") await w.presentMedium();
    else await w.presentLarge();
  }
  Script.complete();
}

await main();
