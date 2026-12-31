// Live card endpoint. netlify.toml sends /cards/<name>-<light|dark>.svg here.
// Data comes from GitHub (public repos only) and is cached for an hour per warm instance.
import { configure, renderCard } from '../../profile/lib/cards.mjs';
import { fetchGithub } from '../../profile/lib/github.mjs';
import config from '../../profile/config.json' with { type: 'json' };

const TTL_MS = 60 * 60 * 1000;
let cache = null; // { at, raw, sample }

async function load() {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;
  const token = process.env.GITHUB_TOKEN;
  if (!token) return { at: Date.now(), raw: null, sample: true };
  try {
    cache = { at: Date.now(), raw: await fetchGithub(token, config.username), sample: false };
    return cache;
  } catch (err) {
    console.error(err.message);
    if (cache) return cache; // GitHub unavailable: keep showing the last good data
    throw err;
  }
}

export default async (req) => {
  const file = new URL(req.url).pathname.split('/').pop();
  const m = /^([a-z]+)-(light|dark)\.svg$/.exec(file);
  if (!m) return new Response('Not found', { status: 404 });
  try {
    const data = await load();
    configure(data.raw, data.sample);
    const svg = renderCard(m[1], m[2]);
    if (!svg) return new Response('Not found', { status: 404 });
    return new Response(svg, {
      headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
    });
  } catch (err) {
    return new Response('Card unavailable', { status: 503 });
  }
};
