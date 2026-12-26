# 21ID documentation

Static [Fumadocs](https://fumadocs.dev) site for docs.21id.uz (React Router, prerendered; no Node server in production).

```bash
bun install
bun run dev                                    # local server
bun run build && node scripts/preview.mjs      # production files with the real headers on :8114
bun run test && bun run typecheck && bun run check
docker compose up -d --build                   # behind Traefik
```

- Pages: `content/docs/<section>/<page>.mdx` and `<page>.ru.mdx`.
- API reference: run `node scripts/sync-openapi.mjs` after an API change, then commit `openapi/`.
- Brand kit in `brand/` is vendored; refresh with `node ../brand/vendor.mjs brand`.
- `public/sandbox.*` runs playground code; keep it without same-origin access and network.
