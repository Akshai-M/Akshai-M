// Writes every card in light and dark into profile/cards/, then README.md and profile/preview.html.
// The drawing lives in profile/lib/cards.mjs, which the live Netlify function uses too.
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configure, renderCard, blocks, LIST, THEMES } from './lib/cards.mjs';
import config from './config.json' with { type: 'json' };

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CARDS = join(here, 'cards');
mkdirSync(CARDS, { recursive: true });

const DATA_FILE = join(here, 'data', 'github.json');
const SAMPLE = !existsSync(DATA_FILE);
configure(SAMPLE ? null : JSON.parse(readFileSync(DATA_FILE, 'utf8')), SAMPLE);

for (const themeName of Object.keys(THEMES)) {
  for (const [name] of LIST) {
    writeFileSync(join(CARDS, `${name}-${themeName}.svg`), renderCard(name, themeName));
  }
}

// README uses the live URL when one is set in config.json, otherwise the files in the repo
const base = config.cardBase || 'profile/cards';
writeFileSync(join(root, 'README.md'), `${blocks('readme', base)}\n`);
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

console.log(`Rendered ${LIST.length} cards x 2 themes (${SAMPLE ? 'sample data' : 'real GitHub data'}) into profile/cards/, wrote README.md and profile/preview.html.`);
