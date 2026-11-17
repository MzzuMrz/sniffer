/* Links to Solscan's public explorer: a transaction, a token or an account opens there, in a new tab.
   Only links: no data of Solscan's API is read or shown, and its pages cannot be embedded (they send
   X-Frame-Options: SAMEORIGIN). Anything that is not a base58 address or signature gets no link. */

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
const isAddress = value => typeof value === "string" && BASE58.test(value) && value.length >= 32 && value.length <= 44;
const isSignature = value => typeof value === "string" && BASE58.test(value) && value.length >= 64 && value.length <= 90;

export const solscanTx = signature => (isSignature(signature) ? `https://solscan.io/tx/${signature}` : null);
export const solscanToken = mint => (isAddress(mint) ? `https://solscan.io/token/${mint}` : null);
export const solscanAccount = address => (isAddress(address) ? `https://solscan.io/account/${address}` : null);
