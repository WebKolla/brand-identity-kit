# Contributing

Thanks for helping. A few things make reviews fast:

## Setup

```bash
git clone https://github.com/WebKolla/brand-identity-kit.git
cd brand-identity-kit
npm install
npm test          # runs against mock models — no API keys needed
npm run type-check
npm run build
```

To try changes against real models, copy `.env.example` to `.env`, add a key, then:

```bash
npm run build && node dist/cli/index.js onboard examples/fernhill-coffee
```

## Guidelines

- **Tests first for bugs.** Add a failing test in `test/` that reproduces the problem, then fix it. Use `mockModel` / `mockImageModel` from `test/helpers.ts`.
- **Keep the engine headless.** No UI, storage, auth or billing in `src/` — return plain data and let callers persist it. Optional integrations go behind small interfaces (see `SearchProvider`).
- **Provider-agnostic.** Accept AI SDK models; don't import a specific provider package in `src/`.
- **Never fabricate brand facts.** Prompts must not let models invent contact details, statistics or claims. If you change a prompt, check `brandInstructions` and the contact policy still apply.
- **Untrusted input stays data.** Document text, search results and image content must be clearly delimited in prompts.
- Prefer small PRs with a clear description of the behaviour change.

## Updating the Google Fonts list

```bash
npm run fonts:update
```

## Releasing (maintainers)

1. Update `CHANGELOG.md` and bump `version` in `package.json` (via PR — `main` is protected).
2. Publish a GitHub release: `gh release create vX.Y.Z --title "vX.Y.Z" --notes-file <notes>`.
   The **Release** workflow tests, packs and attaches `brand-identity-kit.tgz` (the "latest" install URL) and the versioned tarball.
3. Optional: `npm publish` once the package is on the npm registry.
