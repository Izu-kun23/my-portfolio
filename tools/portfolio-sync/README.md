# Portfolio sync

When a project listed in `config.json` gets a push, this updates its entry on the portfolio:

- **Pictures:** retakes the case study screenshots from the live site and places the new design on the laptop and phone in the cover photo.
- **Captions:** rewritten only if they no longer describe the new picture.
- **Features:** Claude reads what changed and lists anything the case study does not mention, under "More features". Text you wrote in `src/data/work.ts` is never edited.

It looks for pushes about every 15 minutes, waits until the new version is live, checks that the portfolio builds, then commits to `main`, which Vercel deploys. GitHub can start scheduled runs late.

## Setup

In this repository, under **Settings > Secrets and variables > Actions**, add:

| Secret | What it is |
| --- | --- |
| `ANTHROPIC_API_KEY` | A key from https://platform.claude.com. Without it, only pictures update. |
| `PORTFOLIO_SYNC_TOKEN` | A GitHub fine-grained token for the project repositories, with read-only **Contents** and **Deployments**. Needed for private repositories. |

Then open **Actions > Portfolio sync > Run workflow** for the first run.

## Add a project

Add an entry to `projects` in `config.json`. `id` must match the id in `src/data/work.ts`, and `site` is the public address.

Each shot replaces one existing picture. `path` is the page. Optional: `anchor` scrolls to that text, `click` presses that button, `waitFor` waits for that text. If a page is missing, redirects to a sign-in, or no longer has that text, the old picture stays and the run shows a warning.

`cover.screens[].corners` are the screen's corners in the cover photo, in pixels: top-left, top-right, bottom-right, bottom-left. `mockup` is an untouched copy of that photo.

Pushing a change to this folder on a branch takes the Calaya pictures and attaches them to the workflow run without publishing.

## Undo

Revert the "Sync portfolio" commit. To drop one feature, delete it from `src/data/work.auto.json`.

## Update instantly

A project can start the sync itself by sending a `project-pushed` `repository_dispatch` event to this repository from its own workflow. The sync still waits for the deployment, so an event sent before that is picked up by the next scheduled run.

## Good to know

- Source code of the listed projects is sent to the Claude API to find features. Environment files, tests and configuration folders are left out.
- This repository is public, so the repository names in `config.json` and the workflow logs are too.
- GitHub pauses scheduled workflows in public repositories after 60 days without activity. Re-enable it in the Actions tab.
