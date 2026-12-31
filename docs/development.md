# Development

A static [Fumadocs](https://fumadocs.dev) site: React Router, prerendered, no Node server in production.

```bash
bun install
bun run dev                                    # local server
bun run build && node scripts/preview.mjs      # production files with the real headers on :8114
bun run test && bun run typecheck && bun run check
docker compose up -d --build                   # behind Traefik
```

- Pages: `content/docs/<section>/<page>.mdx` and `<page>.ru.mdx`.
- API reference: run `node scripts/sync-openapi.mjs` after an API change, then commit `openapi/`.
- Brand kit in `brand/` is a copy; refresh it with `node ../brand/vendor.mjs brand`.
- `public/sandbox.*` runs playground code. Never give it same-origin access or network.
