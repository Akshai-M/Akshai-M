// Draws every card in light and dark into profile/cards/, then writes README.md
// and profile/preview.html (the same layout at GitHub's README width, light and dark).
// Cards are SVG with CSS keyframes only: no JavaScript, no outside files.
import { createHash } from 'node:crypto';
import * as SI from 'simple-icons';
import config from '../config.json' with { type: 'json' };
import { FONT_400, FONT_700 } from './fonts.mjs';

const cfg = config;
const CYCLE = 12; // seconds per build, hold, clear loop

// ---------- fonts and icons ----------
const FONTS = { 400: FONT_400, 700: FONT_700 };

const ICONS = new Map();
for (const v of Object.values(SI)) if (v && v.slug) ICONS.set(v.slug, v);

function icon(slug) {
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
let D = null;
let SAMPLE = true;
// Called before drawing: real GitHub data, or sample data when none is given
export function configure(raw, sample) {
  SAMPLE = sample;
  D = sample ? sampleData() : { totals: raw.totals, languages: raw.languages };
}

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

// Builds one card's SVG string, with JetBrains Mono embedded as base64.
export function svgFor(w, h, th, label, build) {
  const title = `<title>${T(label)}</title>`;
  const body = build(th);
  const fontCss = [400, 700].map(
    (weight) => `@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${FONTS[weight]}) format('woff2')}`,
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `${title}<style>${fontCss.join('')}${CSS(th)}</style>${body}</svg>\n`
  );
}

// ---------- cards ----------
function headerCard(th) {
  const H = 330;
  let s = frame(th, 1280, H);

  // name: 35 x 7 squares. Random contribution graph underneath, the name lights up on top
  const P = 20, C = 16, COLS = 35, ROWS = 7, X0 = 290, Y0 = 84;
  // every other square in the grid: one colour, so the name is the only other colour
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      s += R(X0 + c * P, Y0 + r * P, C, C, { fill: ramp(th, 0), rx: 3 });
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

  s += TX(X0, 262, cfg.role, { size: 17, bold: true });
  return s;
}

// live lines from GitHub first, then the hand-written lines from config.json
function aboutLines() {
  return [
    { message: `${fmt(D.totals.prs)} pull requests opened`, when: 'all time' },
    { message: `${fmt(D.totals.issues)} issues opened`, when: 'all time' },
    { message: `${fmt(D.totals.commits)} commits`, when: 'last year' },
    ...cfg.about,
  ];
}
const ABOUT_PITCH = 44, ABOUT_Y0 = 98;
const aboutHeight = () => ABOUT_Y0 + (aboutLines().length - 1) * ABOUT_PITCH + 58;

function aboutCard(th) {
  const H = aboutHeight();
  let s = frame(th, 1280, H) + head(th, 'about', 'git log --graph');
  const lines = aboutLines();
  const y0 = ABOUT_Y0, pitch = ABOUT_PITCH, gx = 56;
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

// Our own trophy design: one tile per stat, with a pixel-letter tier (S, A, B, C) from a log scale
function trophiesCard(th) {
  const t = D.totals;
  const items = [
    ['commits', 'last year', t.commits],
    ['pull requests', 'all time', t.prs],
    ['issues', 'all time', t.issues],
    ['stars', 'received', t.stars],
    ['repos', 'owned', t.repos],
    ['followers', 'people', t.followers],
    ['following', 'people', t.following],
    ['contributions', 'last year', t.contributionsLastYear],
  ];
  const max = Math.max(1, ...items.map(([, , v]) => v));
  const tierOf = (v) => {
    const score = v > 0 ? Math.log10(v + 1) / Math.log10(max + 1) : 0;
    if (score >= 0.92) return { letter: 'S', fill: th.sq[4] };
    if (score >= 0.8) return { letter: 'A', fill: th.sq[3] };
    if (score >= 0.6) return { letter: 'B', fill: th.sq[2] };
    return { letter: 'C', fill: th.sq[1] };
  };
  const W = 280, TH = 120, GAP = 16, X0 = 56, Y0 = 84;
  let s = frame(th, 1280, Y0 + 2 * TH + GAP + 24) + head(th, 'trophies', 'tier by log scale');
  if (SAMPLE) s += TX(1240, 52, 'Sample data', { size: 12, cls: 's', anchor: 'end' });
  items.forEach(([label, sub, v], i) => {
    const x = X0 + (i % 4) * (W + GAP);
    const y = Y0 + Math.floor(i / 4) * (TH + GAP);
    const tier = tierOf(v);
    let inner = R(x, y, W, TH, { rx: 12, fill: th.tile, stroke: th.border, sw: 2 });
    inner += TX(x + 20, y + 30, label, { size: 13, cls: 's' });
    inner += TX(x + 20, y + 74, fmt(v), { size: 30, bold: true });
    inner += TX(x + 20, y + 98, sub, { size: 12, cls: 's' });
    // tier letter drawn in pixels, top right
    const px = x + W - 20 - 5 * 6, py = y + 18;
    for (const [r, c] of glyphCells(tier.letter, 5)) inner += R(px + c * 6, py + r * 6, 5, 5, { rx: 1, fill: tier.fill });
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

// ---------- README / preview markup ----------
export function blocks(mode, base) {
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
  const out = [
    center(pic('header', `${cfg.name}, drawn as a pixel grid`)),
    center(pic('trophies', 'Trophies: commits, pull requests, issues, stars, repos, followers, following and contributions')),
    center(pic('about', 'About: a git log of recent work')),
    center(pic('stack', `Stack: ${cfg.stack.map((t) => t.name).join(', ')}`)),
    center(pic('stats', 'GitHub stats: commits, pull requests, issues, stars and repos', '49%') + ' ' +
      pic('languages', 'Languages: share of code by language', '49%')),
  ];
  return out.join('\n\n');
}

// ---------- card list ----------
const LIST = [
  ['header', 1280, 330, `${cfg.name} header`, headerCard],
  ['trophies', 1280, 364, 'Trophies', trophiesCard],
  ['about', 1280, null, 'About: git log', aboutCard], // height depends on the data; see renderCard
  ['stack', 1280, 364, 'Stack', stackCard],
  ['stats', 630, 420, 'Stats', statsCard],
  ['languages', 630, 420, 'Languages', languagesCard],
];

export { THEMES, LIST };

// One card as an SVG string, or null when the name or theme is unknown
export function renderCard(name, themeName) {
  const entry = LIST.find((e) => e[0] === name);
  const th = THEMES[themeName];
  if (!entry || !th) return null;
  const [, w, h, label, build] = entry;
  return svgFor(w, h ?? aboutHeight(), th, label, build);
}
