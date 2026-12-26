import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth";
import type { Lang } from "@/lib/i18n";
import { SignInButton } from "./sign-in-button";
import { useSession } from "./use-session";

export function HeaderAuth({ lang }: { lang: Lang }) {
  const session = useSession();
  const out = lang === "ru" ? "Выйти" : "Sign out";
  return (
    <div className="header-auth">
      {session ? (
        <>
          <span className="who" title={session.name}>{session.name}</span>
          <button type="button" className="out" onClick={signOut} aria-label={out} title={out}><LogOut /></button>
        </>
      ) : (
        <SignInButton lang={lang} />
      )}
    </div>
  );
}
