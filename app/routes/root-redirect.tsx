// nginx answers "/" with a redirect by language; this file is the fallback for other static servers.
export default function Root() {
  return (
    <main className="mx-auto p-8">
      <meta httpEquiv="refresh" content="0; url=/en" />
      <a className="underline" href="/en">21ID documentation</a> · <a className="underline" href="/ru">Документация 21ID</a>
    </main>
  );
}
