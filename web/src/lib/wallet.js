/* Sign-in with a browser wallet (ADR 0022): the wallet signs a message the API wrote; it never signs a
   transaction. Works with any injected Solana wallet that offers connect() and signMessage()
   (Phantom, Solflare, Backpack). */

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export const looksLikeMint = value => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);

/** Base58, as Solana writes addresses and signatures. */
export function base58(bytes) {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = "";
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = `1${out}`;
  }
  return out;
}

/**
 * Whether the wallet may take a free analysis, as the API says it (C28): true, false (no earlier
 * transaction), or null (not checked: the API could not read it, or does not say, as in demo mode).
 */
export function eligibleOf(me) {
  return typeof me?.eligible === "boolean" ? me.eligible : null;
}

/**
 * Links that open this page inside a wallet app's own browser, where the wallet can sign: on a phone,
 * a page opened from X or Telegram has no wallet, but the wallet app is usually installed.
 * @param {string} href  the page to open (with ?case= or ?mint= to pick up where the reader was)
 */
export function walletDeepLinks(href) {
  const url = encodeURIComponent(href);
  const ref = encodeURIComponent(new URL(href).origin);
  return {
    phantom: `https://phantom.app/ul/browse/${url}?ref=${ref}`,
    solflare: `https://solflare.com/ul/v1/browse/${url}?ref=${ref}`,
  };
}

/** A touch screen (a phone or a tablet): where a wallet lives in an app, not in the browser. */
export function coarsePointer() {
  try {
    return typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

/** The injected wallet, if the browser has one. */
export function browserWallet() {
  const candidates = [globalThis.phantom?.solana, globalThis.solflare, globalThis.backpack, globalThis.solana];
  return candidates.find(w => w && typeof w.connect === "function" && typeof w.signMessage === "function") || null;
}

/**
 * Connects the wallet, has it sign the API's message and sends it back.
 * @returns {Promise<{ ok: true, wallet: string, freeUsed: boolean, admin: boolean, eligible: boolean | null } | { ok: false, message: string }>}
 */
export async function signInWithWallet(api) {
  const wallet = browserWallet();
  if (!wallet) return { ok: false, message: "No Solana wallet in this browser. Install Phantom, Solflare or Backpack, then reload this page." };
  try {
    const connected = await wallet.connect();
    const key = connected?.publicKey ?? wallet.publicKey;
    const address = typeof key?.toBase58 === "function" ? key.toBase58() : String(key ?? "");
    const challenge = await api.authNonce(address);
    if (!challenge.ok) return { ok: false, message: challenge.error.message };
    const signed = await wallet.signMessage(new TextEncoder().encode(challenge.data.message), "utf8");
    const signature = base58(signed?.signature ?? signed);
    const res = await api.authVerify({ wallet: address, message: challenge.data.message, signature });
    return res.ok
      ? { ok: true, wallet: res.data.wallet, freeUsed: res.data.free_analysis_used, admin: res.data.admin === true, eligible: eligibleOf(res.data) }
      : { ok: false, message: res.error.message };
  } catch {
    return { ok: false, message: "The wallet did not sign. Nothing was sent; try again when you are ready." };
  }
}
