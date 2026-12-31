// Draws every card in light and dark into profile/cards/, then writes README.md
// and profile/preview.html (the same layout at GitHub's README width, light and dark).
// Cards are SVG with CSS keyframes only: no JavaScript, no outside files.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import * as SI from 'simple-icons';
import subsetFont from 'subset-font';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const cfg = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
const CYCLE = 12; // seconds per build, hold, clear loop
const CARDS = join(here, 'cards');
mkdirSync(CARDS, { recursive: true });

// ---------- fonts and icons ----------
const req = createRequire(import.meta.url);
const FONT_DIR = join(dirname(req.resolve('@fontsource/jetbrains-mono/package.json')), 'files');
const FONTS = {
  400: readFileSync(join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2')),
  700: readFileSync(join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2')),
};

const ICONS = new Map();
for (const v of Object.values(SI)) if (v && v.slug) ICONS.set(v.slug, v);

// simple-icons removed its LinkedIn logo, so this is a simple line-style icon drawn here
const LINKEDIN_PATH =
  'M3 9h4v12H3zM5 3a2 2 0 110 4 2 2 0 010-4zM10 9h4v2c.6-1.2 2.2-2.2 4-2.2 3.2 0 4 2 4 5.4V21h-4v-6.2c0-1.6-.3-2.8-2-2.8s-2.4 1.2-2.4 2.9V21h-4z';

function icon(slug) {
  if (slug === 'linkedin') return { path: LINKEDIN_PATH };
  const i = ICONS.get(slug);
  if (!i) console.warn(`No simple-icons logo named "${slug}"; the tile will use its first letter.`);
  return i ?? null;
}

// ---------- themes (from the brief) ----------
const THEMES = {
  light: {
    name: 'light', bg: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A',
    tile: '#FFFFFF', accent: '#E1141A', sheen: 0.6,
    sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
  },
  dark: {
    name: 'dark', bg: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B',
    tile: '#1C1011', accent: '#E1141A', sheen: 0.22,
    sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
  },
};

// ---------- data: real numbers from fetch.mjs, or sample data ----------
const DATA_FILE = join(here, 'data', 'github.json');
const SAMPLE = !existsSync(DATA_FILE);
const raw = SAMPLE ? sampleData() : JSON.parse(readFileSync(DATA_FILE, 'utf8'));
const D = {
  totals: raw.totals,
  languages: raw.languages,
  days: raw.days.map((d) => ({ date: d.date, count: d.count ?? d.contributionCount ?? 0 })),
};

function sampleData() {
  const rng = mulberry32(42);
  const start = Date.UTC(2026, 0, 1);
  const days = [];
  for (let i = 0; i < 365; i++) {
    const r = rng();
    days.push({ date: new Date(start + i * 864e5).toISOString().slice(0, 10), count: r < 0.3 ? 0 : Math.floor(rng() * 12) });
  }
  return {
    totals: { commits: 1200, prs: 80, issues: 30, stars: 40, repos: 25 },
    languages: [
      { name: 'TypeScript', color: '#3178c6', size: 600 },
      { name: 'JavaScript', color: '#f1e05a', size: 250 },
      { name: 'CSS', color: '#563d7c', size: 80 },
      { name: 'Python', color: '#3572A5', size: 50 },
      { name: 'HTML', color: '#e34c26', size: 20 },
    ],
    days,
  };
}

// ---------- helpers ----------
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const cw = (size) => 0.6 * size; // JetBrains Mono advance width per em
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => Number(n).toLocaleString('en-US');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (iso) => { const [, m, d] = iso.split('-'); return `${MON[+m - 1]} ${+d}`; };

function hexToRgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); }
function rgbToHex(c) { return '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); }
// t from 0 (empty) to 1 (full), interpolated across the theme's five squares
function ramp(th, t) {
  const stops = th.sq.map(hexToRgb);
  const x = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const f = x - i;
  return rgbToHex(stops[i].map((v, k) => v + (stops[i + 1][k] - v) * f));
}

// 5x7 pixel letters: '#' is a lit square
const FONT5 = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
};
const BLANK = ['.....', '.....', '.....', '.....', '.....', '.....', '.....'];
function glyphCells(text, cols) {
  const out = [];
  [...text.toUpperCase()].forEach((ch, i) => {
    (FONT5[ch] ?? BLANK).forEach((row, r) =>
      [...row].forEach((bit, c) => {
        const col = i * 6 + c;
        if (bit === '#' && col < cols) out.push([r, col]);
      }),
    );
  });
  return out;
}

const LANG_COLORS = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572A5', HTML: '#e34c26',
  CSS: '#563d7c', Java: '#b07219', C: '#555555', Go: '#00ADD8',
};

// Streaks from the daily counts. "current" counts back from the last day, skipping today if it is still 0.
function streaks(days) {
  let best = { len: 0, s: 0, e: 0 };
  let run = { len: 0, s: 0 };
  days.forEach((d, i) => {
    if (d.count > 0) {
      if (run.len === 0) run.s = i;
      run.len++;
      if (run.len > best.len) best = { len: run.len, s: run.s, e: i };
    } else run.len = 0;
  });
  let end = days.length - 1;
  if (end >= 0 && days[end].count === 0) end--;
  let s = end;
  while (s >= 0 && days[s].count > 0) s--;
  const current = { len: Math.max(0, end - s), s: s + 1, e: end };
  return { best, current };
}

// ---------- SVG building blocks ----------
let CHARS = new Set([' ']);
const T = (s) => {
  const str = String(s);
  for (const ch of str) CHARS.add(ch);
  return esc(str);
};

function R(x, y, w, h, o = {}) {
  const a = [`x="${x}"`, `y="${y}"`, `width="${w}"`, `height="${h}"`];
  if (o.rx) a.push(`rx="${o.rx}"`);
  if (o.fill) a.push(`fill="${o.fill}"`);
  if (o.stroke) a.push(`stroke="${o.stroke}"`, `stroke-width="${o.sw ?? 2}"`);
  if (o.cls) a.push(`class="${o.cls}"`);
  const st = [o.style, o.delay !== undefined ? `animation-delay:${o.delay.toFixed(2)}s` : null].filter(Boolean).join(';');
  if (st) a.push(`style="${st}"`);
  return `<rect ${a.join(' ')}/>`;
}

function TX(x, y, s, o = {}) {
  const a = [`x="${x}"`, `y="${y}"`, `font-size="${o.size ?? 14}"`, `class="${o.cls ?? 't'}"`];
  if (o.anchor) a.push(`text-anchor="${o.anchor}"`);
  if (o.bold) a.push('font-weight="700"');
  return `<text ${a.join(' ')}>${T(s)}</text>`;
}

// a group that fades in and out on the card's loop, starting at delay d seconds
const G = (d, inner) => `<g class="f" style="animation-delay:${d.toFixed(2)}s">${inner}</g>`;
const frame = (th, w, h) =>
  `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${th.bg}" stroke="${th.border}" stroke-width="2"/>`;
function head(th, title, sub) {
  return (
    R(40, 42, 10, 10, { fill: th.accent, rx: 2 }) +
    TX(58, 52, title, { size: 16, bold: true }) +
    TX(58 + (title.length + 1) * cw(16), 52, sub, { size: 16, cls: 's' })
  );
}
function wrap(s, max) {
  const lines = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > max && cur) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

const CSS = (th) => `
.t,.s,.a{font-family:'JBM',ui-monospace,monospace}
.t{fill:${th.text}}.s{fill:${th.sub}}.a{fill:${th.accent}}
.p{transform-box:fill-box;transform-origin:center;animation:pop ${CYCLE}s infinite both}
.f{animation:fade ${CYCLE}s infinite both}
.fl{transform-box:fill-box;transform-origin:center;animation:flip ${CYCLE}s infinite both}
.dr{animation:drop ${CYCLE}s infinite both}
.gr{transform-box:fill-box;transform-origin:top center;animation:grow ${CYCLE}s infinite both}
.sw{animation:sweep ${CYCLE}s infinite both}
@keyframes pop{0%{opacity:0;transform:scale(.3)}6%,78%{opacity:1;transform:scale(1)}86%,100%{opacity:0;transform:scale(.3)}}
@keyframes fade{0%{opacity:0}6%,78%{opacity:1}86%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:perspective(400px) rotateX(90deg)}8%,78%{opacity:1;transform:perspective(400px) rotateX(0)}86%,100%{opacity:0;transform:perspective(400px) rotateX(-90deg)}}
@keyframes drop{0%{opacity:0;transform:translateY(-26px)}8%,78%{opacity:1;transform:translateY(0)}86%,100%{opacity:0;transform:translateY(0)}}
@keyframes grow{0%{transform:scaleY(0)}22%,78%{transform:scaleY(1)}86%,100%{transform:scaleY(0)}}
@keyframes sweep{0%{opacity:0;transform:translateX(-520px)}8%{opacity:1}30%{opacity:0;transform:translateX(720px)}100%{opacity:0;transform:translateX(720px)}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}}
`;

// Writes one card: subsets the font to the characters the card uses, then embeds it as base64.
async function writeCard(name, w, h, th, label, build) {
  CHARS = new Set([' ']);
  const title = `<title>${T(label)}</title>`;
  const body = build(th);
  const fontCss = [];
  for (const weight of [400, 700]) {
    const buf = await subsetFont(FONTS[weight], [...CHARS].join(''), { targetFormat: 'woff2' });
    fontCss.push(`@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2')}`);
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `${title}<style>${fontCss.join('')}${CSS(th)}</style>${body}</svg>\n`;
  writeFileSync(join(CARDS, `${name}-${th.name}.svg`), svg);
}

// ---------- cards ----------
function headerCard(th, gray) {
  let s = frame(th, 1280, 420);
  // photo: 40 x 40 squares, 7 shades; the plain background stays empty
  if (gray) {
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 40; x++) {
        const v = gray[y * 40 + x] / 255;
        let fill = ramp(th, 0);
        if (v < 0.93) {
          // light mode: dark areas glow; dark mode: light areas glow
          const i = th.name === 'light' ? 1 - v : v;
          fill = ramp(th, clamp(Math.round(i * 6), 1, 6) / 6);
        }
        s += R(60 + x * 10, 14 + y * 10, 8, 8, { fill, rx: 2, cls: 'p', delay: (x + y) * 0.012 });
      }
    }
  } else {
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) s += R(60 + x * 10, 14 + y * 10, 8, 8, { fill: ramp(th, 0), rx: 2 });
    s += TX(260, 218, 'add profile/avatar.jpg', { size: 13, cls: 's', anchor: 'middle' });
  }

  // name: 35 x 7 squares. Random contribution graph underneath, the name lights up on top
  const P = 20, C = 16, COLS = 35, ROWS = 7, X0 = 540, Y0 = 110;
  const rng = mulberry32(7);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const lvl = rng() < 0.6 ? 0 : 1; // quiet background so the name stands out
      s += R(X0 + c * P, Y0 + r * P, C, C, { fill: ramp(th, lvl / 4), rx: 3 });
    }
  }
  for (const [r, c] of glyphCells(cfg.name, COLS)) {
    s += R(X0 + c * P, Y0 + r * P, C, C, { fill: ramp(th, 1), rx: 3, cls: 'p', delay: c * 0.05 });
  }
  s +=
    `<defs><linearGradient id="sheen" x1="0" x2="1" y1="0" y2="0">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0"/>` +
    `<stop offset=".5" stop-color="#fff" stop-opacity="${th.sheen}"/>` +
    `<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="nc"><rect x="${X0 - 6}" y="${Y0 - 6}" width="${COLS * P + 6}" height="${ROWS * P + 6}"/></clipPath></defs>`;
  s += `<g clip-path="url(#nc)">${R(X0, Y0 - 6, 220, ROWS * P + 6, { fill: 'url(#sheen)', cls: 'sw', style: 'opacity:0', delay: 1.4 })}</g>`;

  s += TX(540, 300, cfg.role, { size: 17, bold: true });
  s += R(540, 322, 9, 9, { fill: th.accent, rx: 2 });
  s += TX(558, 331, cfg.location, { size: 14, cls: 's' });
  return s;
}

function aboutCard(th) {
  const H = 340;
  let s = frame(th, 1280, H) + head(th, 'about', 'git log --graph');
  const lines = cfg.about;
  const y0 = 98, pitch = 44, gx = 56;
  const yLast = y0 + (lines.length - 1) * pitch;
  s += R(gx - 1, y0, 2, yLast - y0, { fill: th.border, cls: 'gr' });
  lines.forEach((l, i) => {
    const y = y0 + i * pitch;
    const d = i * 0.35;
    const hash = createHash('sha1').update(`${l.message}${l.when}`).digest('hex').slice(0, 7);
    const isHead = i === 0;
    s += R(gx - 6, y - 6, 12, 12, { fill: isHead ? th.accent : th.sub, rx: 2, cls: 'p', delay: d });
    let text = TX(gx + 28, y + 5, hash, { size: 15, cls: 's' });
    let mx = gx + 28 + 9 * cw(15);
    if (isHead) {
      text += TX(mx, y + 5, '(HEAD -> main)', { size: 15, cls: 'a', bold: true });
      mx += 15 * cw(15) + cw(15);
    }
    text += TX(mx, y + 5, l.message, { size: 15 });
    text += TX(1240, y + 5, l.when, { size: 14, cls: 's', anchor: 'end' });
    s += G(d + 0.2, text);
  });
  return s;
}

function stackCard(th) {
  const H = 364;
  let s = frame(th, 1280, H) + head(th, 'stack', `ls ~/stack | wc -l  ${cfg.stack.length}`);
  cfg.stack.forEach((t, i) => {
    const x = 40 + (i % 8) * (136 + 16);
    const y = 84 + Math.floor(i / 8) * (120 + 16);
    const ic = icon(t.icon);
    let inner = R(x, y, 136, 120, { rx: 12, fill: th.tile, stroke: th.border, sw: 2 });
    if (ic) {
      inner += `<g transform="translate(${x + 48} ${y + 16}) scale(${40 / 24})"><path d="${ic.path}" fill="${th.text}"/></g>`;
    } else {
      inner += TX(x + 68, y + 46, t.name[0], { size: 24, bold: true, anchor: 'middle' });
    }
    inner += TX(x + 68, y + 96, t.name, { size: 14, anchor: 'middle' });
    s += `<g class="fl" style="animation-delay:${(i * 0.12).toFixed(2)}s">${inner}</g>`;
  });
  return s;
}

function statsCard(th) {
  let s = frame(th, 630, 420) + head(th, 'stats', 'gh api, log scale');
  if (SAMPLE) s += TX(590, 52, 'Sample data', { size: 12, cls: 's', anchor: 'end' });
  const t = D.totals;
  const items = [['commits', t.commits], ['PRs', t.prs], ['issues', t.issues], ['stars', t.stars], ['repos', t.repos]];
  const max = Math.max(1, ...items.map(([, v]) => v));
  const BASE = 360, PITCH = 19, BLOCK = 16, MAXB = 11;
  items.forEach(([label, v], i) => {
    const x = 40 + i * 115;
    // log scale, so small numbers still show a block
    const n = v > 0 ? Math.max(1, Math.round((Math.log10(v + 1) / Math.log10(max + 1)) * MAXB)) : 0;
    for (let k = 0; k < n; k++) {
      s += R(x, BASE - (k + 1) * PITCH, 90, BLOCK, { rx: 3, fill: th.sq[3], cls: 'dr', delay: i * 0.12 + k * 0.06 });
    }
    const topY = BASE - n * PITCH - 10;
    s += G(i * 0.12 + 0.6, TX(x + 45, topY, fmt(v), { size: 20, bold: true, anchor: 'middle' }));
    s += TX(x + 45, BASE + 24, label, { size: 13, cls: 's', anchor: 'middle' });
  });
  s += R(40, BASE + 4, 550, 2, { fill: th.border });
  return s;
}

function languagesCard(th) {
  let s = frame(th, 630, 420) + head(th, 'languages', '1 square = 1%');
  if (SAMPLE) s += TX(590, 52, 'Sample data', { size: 12, cls: 's', anchor: 'end' });
  const langs = D.languages;
  const total = langs.reduce((a, l) => a + l.size, 0) || 1;
  const groups = langs.slice(0, 5).map((l) => ({ name: l.name, color: l.color || th.accent, size: l.size }));
  const rest = langs.slice(5).reduce((a, l) => a + l.size, 0);
  if (rest > 0) groups.push({ name: 'Other', color: th.border, size: rest });
  // largest remainder, so the 100 squares add up to exactly 100%
  const exact = groups.map((g) => (g.size / total) * 100);
  const counts = exact.map((v) => Math.floor(v));
  let left = 100 - counts.reduce((a, b) => a + b, 0);
  exact
    .map((v, i) => ({ i, f: v - Math.floor(v) }))
    .sort((a, b) => b.f - a.f)
    .slice(0, left)
    .forEach(({ i }) => counts[i]++);
  const colors = [];
  groups.forEach((g, i) => { for (let k = 0; k < counts[i]; k++) colors.push(g.color); });
  colors.forEach((c, k) => {
    s += R(40 + (k % 10) * 28, 100 + Math.floor(k / 10) * 28, 24, 24, { rx: 4, fill: c, cls: 'p', delay: k * 0.02 });
  });
  groups.forEach((g, i) => {
    const y = 116 + i * 44;
    s += G(i * 0.2, R(350, y, 16, 16, { rx: 4, fill: g.color }) +
      TX(378, y + 14, g.name, { size: 15, bold: true }) +
      TX(596, y + 14, `${counts[i]}%`, { size: 15, cls: 's', anchor: 'end' }));
  });
  return s;
}

function streakCard(th) {
  const days = D.days;
  const H = 330;
  let s = frame(th, 1280, H) + head(th, 'streak', 'contributions, last 12 months');
  if (SAMPLE) s += TX(1240, 52, 'Sample data', { size: 12, cls: 's', anchor: 'end' });

  const dow0 = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const nz = days.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
  const q = (p) => (nz.length ? nz[Math.min(nz.length - 1, Math.floor(p * (nz.length - 1)))] : 0);
  const [t1, t2, t3] = [q(0.25), q(0.5), q(0.75)];
  const level = (c) => (c === 0 ? 0 : c <= t1 ? 1 : c <= t2 ? 2 : c <= t3 ? 3 : 4);
  const { best, current } = streaks(days);

  const CELL = 14, PITCH = 18, X0 = 40, Y0 = 92;
  const pos = (i) => {
    const k = i + dow0;
    return [X0 + Math.floor(k / 7) * PITCH, Y0 + (k % 7) * PITCH];
  };
  days.forEach((d, i) => {
    const [x, y] = pos(i);
    s += R(x, y, CELL, CELL, { rx: 3, fill: ramp(th, level(d.count) / 4) });
  });
  // the longest streak lights up one day at a time
  if (best.len > 0) {
    for (let i = best.s; i <= best.e; i++) {
      const [x, y] = pos(i);
      const d = 1.2 + ((i - best.s) / Math.max(1, best.len - 1)) * 3.5;
      s += R(x, y, CELL, CELL, { rx: 3, fill: th.sq[4], cls: 'p', delay: d });
    }
  }
  // legend
  s += TX(40, 262, 'less', { size: 12, cls: 's' });
  [0, 1, 2, 3, 4].forEach((k) => { s += R(90 + k * 16, 252, 12, 12, { rx: 3, fill: ramp(th, k / 4) }); });
  s += TX(176, 262, 'more', { size: 12, cls: 's' });

  const range = (r) => (r.len > 0 ? `${short(days[r.s].date)} - ${short(days[r.e].date)}` : 'none');
  const px = 1040;
  s += TX(px, 102, 'total contributions', { size: 13, cls: 's' });
  s += TX(px, 132, fmt(D.totals.contributionsLastYear), { size: 28, bold: true });
  s += TX(px, 170, 'current streak', { size: 13, cls: 's' });
  s += TX(px, 200, `${current.len} days`, { size: 28, bold: true });
  s += TX(px, 220, range(current), { size: 12, cls: 's' });
  s += TX(px, 258, 'longest streak', { size: 13, cls: 's' });
  s += TX(px, 288, `${best.len} days`, { size: 28, bold: true, cls: 'a' });
  s += TX(px, 308, range(best), { size: 12, cls: 's' });
  return s;
}

function projectsHeadCard(th) {
  return frame(th, 1280, 96) + head(th, 'projects', `ls ~/projects | wc -l  ${cfg.projects.length}`);
}

function projectCard(th, p, i) {
  let body = TX(32, 56, p.repo, { size: 20, bold: true });
  wrap(p.description, 66).slice(0, 2).forEach((line, k) => { body += TX(32, 92 + k * 22, line, { size: 14, cls: 's' }); });
  let x = 32;
  for (const tag of p.tags.slice(0, 4)) {
    const w = tag.length * cw(12) + 20;
    body += R(x, 134, w, 24, { rx: 12, fill: th.tile, stroke: th.border, sw: 1.5 }) + TX(x + 10, 150, tag, { size: 12, cls: 's' });
    x += w + 10;
  }
  const dot = D.languages.find((l) => l.name === p.language)?.color || LANG_COLORS[p.language] || th.accent;
  body += R(32, 178, 12, 12, { rx: 2, fill: dot }) + TX(52, 189, p.language, { size: 14, cls: 's' });
  return frame(th, 630, 220) + G(i * 0.15, body);
}

function linkCard(th, l) {
  let s = R(1, 1, 298, 110, { rx: 14, fill: th.tile, stroke: th.border, sw: 2 });
  const ic = icon(l.icon);
  if (ic) s += `<g transform="translate(26 41) scale(${28 / 24})"><path d="${ic.path}" fill="${th.text}"/></g>`;
  s += TX(70, 62, l.label, { size: 18, bold: true });
  s += TX(266, 62, '->', { size: 16, cls: 'a', anchor: 'end' });
  return s;
}

function footerCard(th) {
  let s = frame(th, 1280, 200);
  s += G(0, TX(40, 70, 'git push origin main', { size: 20, bold: true }));
  for (let k = 0; k < 40; k++) s += R(40 + k * 28, 96, 20, 20, { rx: 4, fill: th.sq[3], cls: 'p', delay: 0.3 + k * 0.04 });
  s += G(2.6, TX(40, 160, 'Everything up-to-date', { size: 18, cls: 's' }));
  return s;
}

// ---------- README / preview markup ----------
function blocks(mode, base) {
  const pic = (name, alt, width = '100%', href) => {
    const light = `${base}/${name}-light.svg`;
    const dark = `${base}/${name}-dark.svg`;
    let inner;
    if (mode === 'readme') {
      inner = `<picture><source media="(prefers-color-scheme: dark)" srcset="${dark}"><img src="${light}" width="${width}" alt="${esc(alt)}"></picture>`;
    } else {
      inner = `<img src="${mode === 'dark' ? dark : light}" width="${width}" alt="${esc(alt)}">`;
    }
    return href ? `<a href="${href}">${inner}</a>` : inner;
  };
  const center = (inner) => `<p align="center">\n  ${inner}\n</p>`;
  const gh = (repo) => `https://github.com/${cfg.username}/${repo}`;
  const out = [
    center(pic('header', `${cfg.name}, drawn as a pixel grid next to a photo made of squares`)),
    center(pic('about', 'About: a git log of recent work')),
    center(pic('stack', `Stack: ${cfg.stack.map((t) => t.name).join(', ')}`)),
    center(pic('stats', 'GitHub stats: commits, pull requests, issues, stars and repos', '49%') + ' ' +
      pic('languages', 'Languages: share of code by language', '49%')),
    center(pic('streak', 'Contribution streak: last 12 months, with the longest streak lit up')),
    center(pic('projects-head', 'Projects')),
  ];
  for (let i = 0; i < cfg.projects.length; i += 2) {
    const row = cfg.projects.slice(i, i + 2)
      .map((p, k) => pic(`project-${i + k}`, `${p.repo}: ${p.description}`, '49%', gh(p.repo)))
      .join(' ');
    out.push(center(row));
  }
  out.push(center(cfg.links.map((l, i) => pic(`link-${i}`, l.label, '23%', l.url)).join(' ')));
  out.push(center(pic('footer', 'Footer: git push origin main, then Everything up-to-date')));
  return out.join('\n\n');
}

// ---------- build ----------
let gray = null;
const AVATAR = join(here, 'avatar.jpg');
if (existsSync(AVATAR)) {
  const { data } = await sharp(AVATAR)
    .resize(40, 40, { fit: 'cover', position: 'attention' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  gray = data;
} else {
  console.warn('No profile/avatar.jpg yet: the header will show an empty photo grid.');
}

const LIST = [
  ['header', 1280, 420, `${cfg.name} header`, (th) => headerCard(th, gray)],
  ['about', 1280, 340, 'About: git log', aboutCard],
  ['stack', 1280, 364, 'Stack', stackCard],
  ['stats', 630, 420, 'Stats', statsCard],
  ['languages', 630, 420, 'Languages', languagesCard],
  ['streak', 1280, 330, 'Streak', streakCard],
  ['projects-head', 1280, 96, 'Projects', projectsHeadCard],
  ...cfg.projects.map((p, i) => [`project-${i}`, 630, 220, `Project: ${p.repo}`, (th) => projectCard(th, p, i)]),
  ...cfg.links.map((l, i) => [`link-${i}`, 300, 110, l.label, (th) => linkCard(th, l)]),
  ['footer', 1280, 200, 'Footer', footerCard],
];

for (const th of Object.values(THEMES)) {
  for (const [name, w, h, label, build] of LIST) {
    await writeCard(name, w, h, th, label, build);
  }
}

writeFileSync(join(root, 'README.md'), `${blocks('readme', 'profile/cards')}\n`);
writeFileSync(
  join(here, 'preview.html'),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Profile preview</title>
<style>
body{margin:0;padding:24px;background:#777;font-family:system-ui,sans-serif}
.col{max-width:896px;margin:0 auto 32px;padding:20px;border-radius:12px;box-sizing:border-box}
.light{background:#ffffff}.dark{background:#0d1117}
.col h2{font-size:13px;color:#888;margin:0 0 14px;font-weight:600}
.col img{max-width:100%;vertical-align:middle}
</style></head><body>
<div class="col light"><h2>Light, at README width (896px)</h2>${blocks('light', 'cards')}</div>
<div class="col dark"><h2>Dark, at README width (896px)</h2>${blocks('dark', 'cards')}</div>
</body></html>
`,
);

console.log(`Rendered ${LIST.length} cards x 2 themes into profile/cards/ (${SAMPLE ? 'sample data' : 'real GitHub data'}), wrote README.md and profile/preview.html.`);
