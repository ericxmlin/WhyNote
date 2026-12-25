# WhyBook 1.1 deployment and rollback

[Open the notebook](https://ericxmlin.github.io/WhyNote/) · [Publishing workflow](../.github/workflows/pages.yml) · [Run history](https://github.com/ericxmlin/WhyNote/actions/workflows/pages.yml)

## What runs where

| Component | Purpose | Configuration |
| --- | --- | --- |
| GitHub Pages | Static web client, course catalog, nine worked examples, IndexedDB guest notebook and scoped offline cache | The public build needs no secrets. |
| Personal AI | Recognition, explanations and diagnosis billed to the owner's provider account | Run the [private gateway](PersonalAI.md) on your infrastructure. A private web build accepts a temporary token. No user account is needed. |
| Managed AI | A separately funded API for a configured institution | [Server guide](AI.md). Sign-in and a verified session are required. |
| Account services | Email authentication, private storage and database sync | [Supabase setup](Supabase.md). Use an isolated project, then run migration 001 followed by 002. |

The repository is public. Keep real configuration in ignored local files or a secret manager. Never put provider credentials or a service-role key in the frontend. Public Pages builds run without an AI endpoint or Supabase credentials. For a private deployment, use a separate origin under your control. A project path on a shared host does not isolate browser storage from other applications on that host.

## Publish and check

1. The Pages source in **Settings → Pages** is **Deploy from a branch**, **gh-pages**, **/(root)**. Keep this as the only production source. The workflow builds from **main** using Node 24 and the npm lockfile. It checks types, runs the tests, verifies a clean public build, and checks its PWA in a fresh browser. A failure before publishing leaves the previous Pages commit intact.
2. The publishing job has only contents and Pages write access. It records the previous commit in the job summary, copies the verified static files into a checkout of the publishing branch and pushes a fast-forward commit. It explicitly requests a Pages build because [pushes from the default automation token do not trigger one](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
3. Wait for both **Publish WhyBook** and **pages build and deployment**. An upload or a successful build alone does not confirm that the public site is serving the intended files. Check the public URL, the linked asset names, and the service worker. The first visit needs a network connection. Reload after the updated worker activates. Do not clear site data to refresh a cache.
4. To reproduce the subpath checks in a fresh clone, install Node 24 and run these commands.

```sh
npm ci
npm run typecheck
npm test
npm run test:db
npm run build:pages
npx playwright install chromium
npm run test:pages
npm run test:personal
```

The last two commands start local test servers automatically. They use synthetic data. For the public smoke test, build the exact published revision and run the following command. This checks the running website in a disposable browser profile, without student data or API calls.

```sh
WHYBOOK_PAGES_URL=https://ericxmlin.github.io/WhyNote/ npm run test:pages
```

For a root domain, use `npm run build` and serve only `dist/`. Capacitor uses that root build. The Pages build uses `dist-pages/` and scopes the manifest, navigation fallback and service worker to `/WhyNote/`. Use the exact callback URL of your private web deployment in Supabase and `VITE_AUTH_REDIRECT_URL`. The offline build is a separate local-only HTML file.

## Restore a previous Pages release

The last three-question demo was [b48f99b](https://github.com/ericxmlin/WhyNote/commit/b48f99b7a3b12314459b67a3a2e26f8bd486ec65). The first full notebook build was [2e7a047](https://github.com/ericxmlin/WhyNote/commit/2e7a047031768a42fcda93f8dcbee12fa6b030fe).

For a routine rollback, prefer the most recent known-good **full notebook** commit. The original three-question demo has no service worker and cannot show full notebook records. Use the original demo only in an emergency. It keeps its previous progress in a different storage key.

1. Wait for any running publication to finish or cancel it. Keep new pushes to main on hold until the failing change is corrected.
2. Use a new empty directory. The commands below restore the first full version in a new commit without rewriting history. Replace the revision with a different known-good Pages SHA if necessary.

```sh
git clone --branch gh-pages --single-branch https://github.com/ericxmlin/WhyNote.git whybook-rollback
cd whybook-rollback
git restore --source=2e7a047031768a42fcda93f8dcbee12fa6b030fe --staged --worktree -- .
git diff --cached --stat
git commit -m "Restore the previous working WhyBook site"
git push origin HEAD:gh-pages
```

3. Verify the Pages deployment and reload the site. If restoring the pre-PWA demo, unregister only the worker with scope `https://ericxmlin.github.io/WhyNote/` in browser developer tools and close the old app tabs. Never clear IndexedDB. This procedure changes static files only. It does not revert any database migration, delete questions or revoke credentials.
4. Fix or revert the problematic source commit on main before the next publication. To retry a temporary failure, select **Run workflow** for the intended main revision.

A previous build may not display newer fields. Keep a safe backup before a rollback, and avoid editing newer records in an older client.
