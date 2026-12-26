// A made-up student and unsigned launch data. A real server rejects it: the signature is not valid.
export const student = {
  sub: "sandbox-7f3a2c91",
  nickname: "testanna",
  given_name: "Anna",
  family_name: "Test",
  campus: "TAS",
  wave: "24_10",
  parallel: "Core program",
  email: "testanna@example.org",
  phone_number: "+998 90 000 00 00",
  telegram_id: "100000001",
};

const CLAIMS: Record<string, (keyof typeof student)[]> = {
  openid: ["sub"],
  profile: ["nickname", "given_name", "family_name"],
  "s21:campus": ["campus", "wave", "parallel"],
  email: ["email"],
  phone: ["phone_number"],
  telegram: ["telegram_id"],
};

export const claimsFor = (scopes: string[]) =>
  Object.fromEntries(scopes.flatMap((s) => CLAIMS[s] ?? []).map((key) => [key, student[key]]));

const encode = (value: object) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

export function fakeLaunchData(lang: string, now = Math.floor(Date.now() / 1000)): string {
  const header = { alg: "EdDSA", kid: "playground", typ: "21id-launch+jwt" };
  const claims = {
    iss: "https://app.21id.uz", aud: "playground-app", sub: student.sub, nickname: student.nickname,
    campus: student.campus, wave: student.wave, iat: now, exp: now + 300, jti: crypto.randomUUID(),
    sandbox: true, lang, scopes: ["openid", "profile"],
  };
  return `${encode(header)}.${encode(claims)}.not-a-real-signature`;
}
