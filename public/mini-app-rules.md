# Rules for building a 21ID mini-app

You are writing a mini-app: a web page opened inside 21ID (app.21id.uz), usually hosted at `<slug>.21app.uz`.
Full docs: https://docs.21id.uz/llms.txt

## Project
- Bun 1.4.5+. Create with `21id init`; run with `21id dev`; publish with `21id deploy`.
- `21id.json` (settings), `public/` (static files), `src/server.ts` (`export default { fetch(request) }`).
- The SDK is vendored in `vendor/21id-app` and imported as `@21id/app`. It is not on npm: do not add it from a registry.
- Other packages only by exact URL: `https://esm.sh/name@x.y.z`.

## Browser (`@21id/app/client`)
- `const app = await connect({ scope })`; `null` means the page is leaving to sign in. Call your API with `app.fetch("/api/…")`.
- `theme()`, `launch()`, `close()`, `openLink(httpsUrl)`. Follow the theme; respect `safeArea`.

## Server (`@21id/app/server`)
- First line of `fetch`: `const r = await handleSession(request); if (r) return r;`
- On every other `/api/*` route: `const me = await session(request); if (!me) return 401`.
- `db.query(sql, params)`, `db.batch`, `db.migrate`, `kv.get/set/delete/list`, `secrets.require(name)`, `log.info`.
- `api21(method, me, params)` and `school21(method, me, params)`. School 21 allows 1 request a second per app: cache in `kv` and handle `school21_limited` with `retryAfter`.

## Must
- Identify students by `me.user.sub`, never by values sent from the page or by nickname.
- Bind SQL values with `?`. Show user text with `textContent`.
- Never log launch data or session tokens. No secrets in `public/` or in git.
- Require the `x-21id-schedule` header on scheduled routes.
- Request the fewest permissions and keep working when one is declined.
- Never ask for a password or a sign-in code; never imitate the 21ID sign-in page.
- Work at 375 px width, light and dark, and show errors instead of a blank page.

## Limits
Server: 128 MB, 10 s per request, 1 MB request, 5 MB response, 60 requests a minute per session. Database 50 MB, KV 10 MB.

## Before review
`21id dev` without errors, `21id deploy`, open it from the portal, then submit in the portal.
