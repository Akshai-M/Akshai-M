// Reads public GitHub data and writes profile/data/github.json.
// Without GITHUB_TOKEN it prints a message and exits cleanly (the cards then use sample data).
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchGithub } from './lib/github.mjs';
import config from './config.json' with { type: 'json' };

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'data', 'github.json');
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN set. Skipping fetch; cards will use sample data.');
  process.exit(0);
}

const data = await fetchGithub(token, config.username);
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(data, null, 2));
console.log(`Wrote ${out}: ${data.languages.length} languages, ${data.totals.repos} repos.`);
