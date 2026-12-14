# Power Apps Template - starter

An opinionated **Vite + TypeScript + React** starter template for building Power Apps code apps.

Designed for common app scenarios, easy extensibility, and minimal setup.

---

## Highlights
- **Modern tooling** - Vite, TypeScript, and React
- **Out-of-box styling** - Tailwind, shadcn/ui components, and theming out of the box
- **Batteries included** - Curated libraries pre-wired for common scenarios
- **Standard patterns** - Industry standard patterns and practices
- **Agent friendly** - Optimized for use with coding agents
---

## Pre-installed libraries
- [Tailwind CSS](https://tailwindcss.com/) - utility-first CSS framework
- [shadcn/ui](https://ui.shadcn.com/) - pre-installed UI components
- [React Router](https://reactrouter.com/) - pages, routing
- [Zustand](https://zustand.docs.pmnd.rs/) - state management
- [Tanstack Query](https://tanstack.com/query/latest) - data fetching, state management
- [Tanstack Table](https://tanstack.com/table/latest) - interactive tables, datagrids
- [Lucide](https://lucide.dev/) - icons

## Power Apps configuration

For a fresh checkout, copy `power.config.template.json` to `power.config.json` and fill in
`appId` and `environmentId` before running `npm run dev`. Git ignores the local file.
When changing connections or other shared settings, update the template too and leave both IDs blank.

GitHub Actions builds and publishes on pushes to `master` or a manual run from that branch.
It generates `power.config.json` from the template using the repository secrets `PA_APP_ID`
and `PA_ENVIRONMENT_ID`. The publish step uses `PA_CLIENT_ID`, `PA_CLIENT_SECRET` and
`PA_TENANT_ID`. The service principal needs access to the environment and edit access to the app.
