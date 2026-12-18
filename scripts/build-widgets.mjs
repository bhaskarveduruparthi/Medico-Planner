// Builds one Scriptable file per widget view from widgets/scriptable/src/planner-widgets.js.
// Usage: node scripts/build-widgets.mjs
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = fs.readFileSync(path.join(root, 'widgets/scriptable/src/planner-widgets.js'), 'utf8');
const views = [
  ['today', 'PG Today', 'deep-blue', 'calendar-alt'],
  ['scores', 'PG Scores', 'teal', 'chart-bar'],
  ['revisions', 'PG Revisions', 'purple', 'book'],
  ['mcq', 'PG MCQs', 'light-blue', 'check-circle'],
  ['hours', 'PG Hours', 'orange', 'clock'],
  ['consistency', 'PG Consistency', 'pink', 'fire'],
];
for (const [view, title, color, glyph] of views) {
  const out = src.replace('__VIEW__', view).replace('__TITLE__', title).replace('__ICON_COLOR__', color).replace('__ICON_GLYPH__', glyph);
  fs.writeFileSync(path.join(root, 'widgets/scriptable', `${title}.js`), out);
  console.log('wrote', `${title}.js`);
}
