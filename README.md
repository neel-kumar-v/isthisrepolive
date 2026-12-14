# Is this repo live?

A small dashboard that answers one question: **is this GitHub project still
maintained?**

Give it `owner/repo` and it pulls repository metadata, recent activity and
statistics from the GitHub REST API, then renders a liveliness score alongside
charts and lists of the underlying data.

## Features

- Liveliness score (0–100) with a status label and a signed points breakdown,
  adapted from the [Civic Tech Field Guide](https://github.com/Civic-Tech-Field-Guide/liveliness)
  algorithm.
- Activity, issue/pull request, star growth, commit heatmap and language charts.
- Repo metadata header with topics, license, size, default branch and archive
  state.
- Stat grid, warnings, and tabs for commits, pull requests, issues, releases and
  contributors.
- Optional personal access token, stored in `localStorage` under
  `liveliness:token`, to raise the API limit from 60 to 5,000 requests per hour.
- Reports are cached in `localStorage` for 10 minutes (`liveliness:report:*`),
  so revisiting a repo you just looked up costs zero API requests.
- Demo mode (`?demo=1`) with built-in sample data.
- Deep links: `?repo=owner/repo` reloads a report on mount.
- Light/dark theme following `prefers-color-scheme`, overridable and remembered
  under `liveliness:theme`.

## Getting started

```bash
npm install
npm run dev
```

Other scripts:

```bash
npm run build    # type-check and production build
npm run preview  # serve the production build
npm test         # run the scoring tests
```

## Deploy on Vercel

No environment variables or server code needed. Everything runs in the
browser.

1. Push this repo to GitHub.
2. In the Vercel dashboard, **Add New → Project**, import the repo.
   Framework preset **Vite** is auto-detected (`vercel.json` pins the
   build command `npm run build` and output `dist`, plus an SPA fallback
   rewrite). Leave the root directory as the repo root.
3. Deploy. Every push to the production branch redeploys; pull requests
   get preview URLs.

Or from the CLI: `npx vercel --prod`.

## Project layout

```
src/
  App.tsx                     # routing, fetching, theme, token state
  components/dashboard/       # dashboard UI
  components/charts/          # Bklit chart primitives (vendored source)
  components/ui/              # shadcn-style primitives
  lib/github.ts               # GitHub REST client and report assembly
  lib/liveliness.ts           # scoring formula
  lib/demo.ts                 # demo report
  lib/format.ts               # number/date/size formatting helpers
  lib/types.ts                # shared data contract
```

## Getting a GitHub token (optional, recommended)

A token raises the limit from 60 to 5,000 requests/hour and unlocks the
star-growth chart (GitHub requires auth for stargazer timestamps). For public
repository data you need **no scopes at all**:

1. Open <https://github.com/settings/tokens> (sign in to GitHub first).
2. Click **Generate new token → Generate new token (classic)**.
3. Name it anything (e.g. `liveliness`), leave every scope checkbox unchecked,
   and click **Generate token**.
4. Copy the `ghp_…` token immediately — GitHub only shows it once.
5. On the site, open **GitHub token (optional)** under the search bar and
   paste it. It is stored only in your browser's `localStorage` and sent only
   to `api.github.com`. Revoke it anytime on the same settings page.

## Notes

- Rate limits are per IP for unauthenticated requests. Add a token to search
  more and to read private repositories you can access.
- Caching: assembled reports are kept in `localStorage` for 10 minutes
  (separate keys for token/no-token), so repeat views are free. Data can be
  up to 10 minutes stale; hard-refresh the page or search again later for
  fresh data. Beyond quota savings there is no unauthenticated way to get
  more: stargazer timestamps 401 without auth, GraphQL always needs auth,
  and scraping github.com HTML is blocked for browsers by CORS.
- Everything is fetched client-side; no server or database is involved, and no
  token is ever sent anywhere except the GitHub API.
- Data source: [GitHub REST API](https://docs.github.com/rest).
