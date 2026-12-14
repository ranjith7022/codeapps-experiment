# AGENTS.md

## Local development

Always run the dev server with `npm run dev` — never add `--host` or any other manual flags. Just `npm run dev`.

## Local app URL

For local dev, open the Power Apps player **Local Play** URL, not `localhost` directly. Code apps run as an iframe inside the Power Apps player, so the player wraps the local vite server. The URL must include **both** `_localAppUrl` and `_localConnectionUrl` (the latter points at the vite plugin's power.config.json endpoint). The URL has the form:

`https://apps.powerapps.com/play/e/<environmentId>/a/local?_localAppUrl=http://localhost:<port>/&_localConnectionUrl=http://localhost:<port>/__vite_powerapps_plugin__/power.config.json`

Use the `environmentId` from your local `power.config.json` and the port printed by Vite (default 5173).

Open it in the same browser profile as the Power Platform tenant.
