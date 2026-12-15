const normalized = value => String(value ?? "").normalize("NFC")
  .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/gu, " ").trim();
const meaningful = value => /[\p{L}\p{N}\p{S}]/u.test(value.replace(/^\$+/, ""));
const paper = value => /^[\x20-\x7e\xa0-\xff]+$/.test(value) && meaningful(value);
const slug = value => value.normalize("NFKD").replace(/\p{M}/gu, "")
  .replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/, "");
const limit = value => [...value].slice(0, 64).join("");

export function tokenIdentity(overview, mint) {
  const name = overview?.identity?.name ?? overview?.name ?? "";
  const symbol = overview?.identity?.symbol ?? String(overview?.symbol ?? "").replace(/^\$/, "");
  const cleanName = limit(normalized(name)), cleanSymbol = limit(normalized(symbol));
  const mintLabel = mint ? `${mint.slice(0, 6)}…${mint.slice(-6)}` : "";
  const paperLabel = [cleanName, cleanSymbol].find(paper) || (mintLabel ? `Token ${mintLabel}` : "Token identity unavailable");
  const asciiSymbol = slug(cleanSymbol);
  const asciiMint = mint ? slug(`${mint.slice(0, 6)}-${mint.slice(-6)}`) : "";
  return {
    name, symbol, paperLabel, mintLabel,
    webLabel: [cleanName, cleanSymbol].find(meaningful) || paperLabel,
    webSymbol: meaningful(cleanSymbol) ? `$${cleanSymbol}` : "",
    fileLabel: asciiSymbol || asciiMint || "token",
    originalOnPaper: name !== paperLabel || Boolean(symbol),
    source: overview?.identity,
  };
}

export function printableMetadata(value) {
  return [...String(value ?? "")].map(char => /[\x20-\x7e\xa0-\xff]/.test(char)
    ? char : `[U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]`).join("");
}
