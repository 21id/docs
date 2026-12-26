import { useSignIn } from "./use-session";

/** The official "Sign in with 21ID" button. */
export function SignInButton({ lang, className = "", fresh = false }: { lang: "en" | "ru"; className?: string; fresh?: boolean }) {
  const { ready, error, start } = useSignIn(lang, fresh);
  return (
    <>
      <button type="button" className={`id21-sign-in id21-sign-in-2 ${className}`} aria-label="Sign in with 21ID" disabled={!ready} onClick={start}>
        Sign in with 21ID
      </button>
      {error && <span className="failed" role="alert">{error}</span>}
    </>
  );
}
