# AGENTS.md

## Local development

Always run the dev server with `npm run dev` — never add `--host` or any other manual flags. Just `npm run dev`.

## Local app URL

For local dev, open the Power Apps player **Local Play** URL, not `localhost` directly. Code apps run as an iframe inside the Power Apps player, so the player wraps the local vite server. The URL has the form:

`https://apps.powerapps.com/play/e/<environmentId>/a/local?_localAppUrl=http://localhost:<port>/`

Open it in the same browser profile as the Power Platform tenant.
