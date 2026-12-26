import { RootProvider } from "fumadocs-ui/provider/react-router";
import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, useParams } from "react-router";
import Search from "@/components/search";
import { i18nUI } from "@/lib/layout";
import type { Route } from "./+types/root";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/brand/favicon.svg", type: "image/svg+xml" },
  { rel: "apple-touch-icon", href: "/brand/apple-touch-icon.png" },
  { rel: "stylesheet", href: "/button/button.css" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const lang = params.lang === "ru" ? "ru" : "en";
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="flex min-h-screen flex-col">
        <RootProvider i18n={i18nUI.provider(lang)} search={{ SearchDialog: Search }} theme={{ attribute: ["class", "data-theme"] }}>
          {children}
        </RootProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto w-full max-w-xl p-8">
      <title>{missing ? "Page not found · 21ID" : "Error · 21ID"}</title>
      <h1 className="text-2xl font-bold">{missing ? "Page not found" : "Something went wrong"}</h1>
      <p className="mt-3"><a className="underline" href="/en">21ID documentation</a></p>
    </main>
  );
}
