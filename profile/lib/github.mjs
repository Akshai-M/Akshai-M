// Reads public GitHub data through the GraphQL API. Shared by the daily fetch and the live function.
const QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    followers { totalCount }
    following { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    repositories(privacy: PUBLIC, ownerAffiliations: OWNER, isFork: false, first: 100, orderBy: {field: STARGAZERS, direction: DESC}) {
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
      contributionCalendar { totalContributions }
    }
  }
}`;

// Returns { totals, languages } in the shape the cards draw from.
export async function fetchGithub(token, login) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors || !json.data?.user) {
    throw new Error(`GitHub API error: ${JSON.stringify(json.errors ?? json).slice(0, 300)}`);
  }
  const u = json.data.user;
  const repos = u.repositories.nodes;
  const stars = repos.reduce((sum, r) => sum + r.stargazerCount, 0);

  // language bytes summed over all public owned repos; each language becomes a share of the total
  const langBytes = new Map();
  for (const r of repos) {
    for (const e of r.languages.edges) {
      const prev = langBytes.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 };
      prev.size += e.size;
      langBytes.set(e.node.name, prev);
    }
  }
  const cc = u.contributionsCollection;
  return {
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
    languages: [...langBytes.values()].sort((a, b) => b.size - a.size),
  };
}
