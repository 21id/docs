import { useEffect, useState, useSyncExternalStore } from "react";
import { getSession, signIn, subscribe } from "@/lib/auth";
import { loadConfig, type Config } from "@/lib/config";

export const useSession = () => useSyncExternalStore(subscribe, getSession, () => null);

export function useConfig() {
  const [config, setConfig] = useState<Config | null>(null);
  useEffect(() => void loadConfig().then(setConfig, () => {}), []);
  return config;
}

const failures = {
  en: { popup_blocked: "Allow pop-ups, then try again.", other: "Sign-in failed. Try again." },
  ru: { popup_blocked: "Разрешите всплывающие окна и повторите.", other: "Не удалось войти. Повторите." },
};

/** Click handler of a sign-in button and what went wrong last time. */
export function useSignIn(lang: "en" | "ru", fresh = false) {
  const config = useConfig();
  const [error, setError] = useState("");
  const start = () => {
    if (!config) return;
    setError("");
    signIn(config, { fresh }).catch((failure: Error) => {
      // A newer click replaced this attempt.
      if (failure.message === "cancelled") return;
      setError(failure.message === "popup_blocked" ? failures[lang].popup_blocked : failures[lang].other);
    });
  };
  return { ready: config !== null, error, start };
}
