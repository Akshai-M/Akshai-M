// Reads public GitHub data through the GraphQL API and writes profile/data/github.json.
// Without GITHUB_TOKEN it prints a message and exits cleanly (the cards then use sample data).
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(join(here, 'config.json'), 'utf8'));
const out = join(here, 'data', 'github.json');
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN set. Skipping fetch; cards will use sample data.');
  process.exit(0);
}

const query = `
query($login: String!) {
  user(login: $login) {
    login
    followers { totalCount }
    following { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, orderBy: {field: STARGAZERS, direction: DESC}) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount color } }
      }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
  body: JSON.stringify({ query, variables: { login: config.username } }),
});
const json = await res.json();
if (!res.ok || json.errors || !json.data?.user) {
  console.error('GitHub API error:', JSON.stringify(json.errors ?? json).slice(0, 500));
  process.exit(1);
}

const u = json.data.user;
const repos = u.repositories.nodes;
const stars = repos.reduce((sum, r) => sum + r.stargazerCount, 0);

// language bytes summed over all owned repos; each language becomes a share of the total
const langBytes = new Map();
for (const r of repos) {
  for (const e of r.languages.edges) {
    const prev = langBytes.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 };
    prev.size += e.size;
    langBytes.set(e.node.name, prev);
  }
}
const languages = [...langBytes.values()].sort((a, b) => b.size - a.size);

const cc = u.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);

const data = {
  fetchedAt: new Date().toISOString(),
  login: u.login,
  totals: {
    commits: cc.totalCommitContributions,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    stars,
    repos: u.repositories.totalCount,
    followers: u.followers.totalCount,
    following: u.following.totalCount,
    contributionsLastYear: cc.contributionCalendar.totalContributions,
  },
  languages,
  days,
};

await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(data, null, 2));
console.log(`Wrote ${out}: ${days.length} days, ${repos.length} repos, ${languages.length} languages.`);
