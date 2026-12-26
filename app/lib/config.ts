export interface Config {
  docsUrl: string;
  issuer: string;
  appUrl: string;
  deployUrl: string;
  clientId: string;
  repoUrl: string;
}

let loading: Promise<Config> | undefined;

/** `/config.json` of this deployment; asked once per page load. */
export function loadConfig(): Promise<Config> {
  return (loading ??= fetch("/config.json")
    .then((response) => {
      if (!response.ok) throw new Error("config");
      return response.json() as Promise<Config>;
    })
    .catch((error) => {
      loading = undefined;
      throw error;
    }));
}
