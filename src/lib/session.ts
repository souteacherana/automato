// Sessão simples por senha (APP_PASSWORD). Usa Web Crypto: funciona no proxy e nas rotas.
export const SESSION_COOKIE = "painel_sessao";

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function makeSession(secret: string, ttlDays = 30): Promise<string> {
  const exp = Date.now() + ttlDays * 86400e3;
  return `${exp}.${await hmac(secret, `sessao:${exp}`)}`;
}

export async function validSession(secret: string | undefined, value: string | undefined): Promise<boolean> {
  if (!secret || !value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = await hmac(secret, `sessao:${exp}`);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export async function samePassword(secret: string, a: string, b: string): Promise<boolean> {
  // compara HMACs para não vazar tempo/tamanho
  return (await hmac(secret, a)) === (await hmac(secret, b));
}
