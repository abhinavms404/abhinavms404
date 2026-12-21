import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(HERE, 'config.json'), 'utf8'));
const login = config.github?.username;
const token = process.env.GITHUB_TOKEN;

if (!login) {
  console.error('profile/config.json is missing github.username');
  process.exit(1);
}

if (!token) {
  console.log('No GITHUB_TOKEN set — skipping fetch. render.mjs will use sample data.');
  process.exit(0);
}

const query = `
  query ($login: String!) {
    user(login: $login) {
      login
      name
      bio
      location
      followers { totalCount }
      contributionsCollection {
        totalCommitContributions
        totalIssueContributions
        totalPullRequestContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays { date contributionCount }
          }
        }
      }
      repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) {
        totalCount
        nodes {
          name
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node { name color }
            }
          }
        }
      }
    }
  }
`;

let res;
try {
  res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'profile-cards',
    },
    body: JSON.stringify({ query, variables: { login } }),
  });
} catch (err) {
  console.error('GitHub GraphQL request failed:', err.message);
  process.exit(1);
}

if (!res.ok) {
  console.error(`GitHub GraphQL HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}

const json = await res.json();
if (json.errors?.length) {
  console.error('GitHub GraphQL errors:', json.errors.map((e) => e.message).join('; '));
  process.exit(1);
}

const user = json.data?.user;
if (!user) {
  console.error(`GitHub user not found: ${login}`);
  process.exit(1);
}

const stars = user.repositories.nodes.reduce((sum, repo) => sum + (repo.stargazerCount || 0), 0);

const langMap = new Map();
for (const repo of user.repositories.nodes) {
  for (const edge of repo.languages?.edges || []) {
    const name = edge.node?.name;
    if (!name) continue;
    const prev = langMap.get(name) || { name, color: edge.node.color || null, size: 0 };
    prev.size += edge.size || 0;
    langMap.set(name, prev);
  }
}

const languages = [...langMap.values()].sort((a, b) => b.size - a.size);

const weeks = user.contributionsCollection.contributionCalendar.weeks.map((week, index) =>
  week.contributionDays.map((day) => ({
    date: day.date,
    count: day.contributionCount,
    week: index,
  }))
);

const data = {
  fetchedAt: new Date().toISOString(),
  login: user.login,
  name: user.name,
  bio: user.bio,
  location: user.location,
  stats: {
    commits: user.contributionsCollection.totalCommitContributions,
    prs: user.contributionsCollection.totalPullRequestContributions,
    issues: user.contributionsCollection.totalIssueContributions,
    stars,
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
  },
  calendar: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    weeks,
  },
  languages,
};

await mkdir(path.join(HERE, 'data'), { recursive: true });
await writeFile(path.join(HERE, 'data', 'github.json'), JSON.stringify(data, null, 2) + '\n');

console.log(
  `Fetched ${user.login}: ${data.stats.commits} commits, ${data.stats.prs} PRs, ${data.stats.issues} issues, ` +
    `${data.stats.stars} stars, ${data.stats.repos} repos, ${data.calendar.total} contributions, ` +
    `${languages.length} languages.`
);
