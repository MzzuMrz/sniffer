/* Signing in from a phone: the page reopens inside the wallet app, where the wallet can sign. */
import { describe, expect, it } from "vitest";
import { walletDeepLinks } from "../src/lib/wallet.js";

describe("wallet deep links", () => {
  it("open this page, escaped, inside Phantom and Solflare, with the site as referrer", () => {
    const page = "https://abc.trycloudflare.com/?case=k3j9x2m1q8zt&mint=9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
    const links = walletDeepLinks(page);
    expect(links.phantom).toBe(`https://phantom.app/ul/browse/${encodeURIComponent(page)}?ref=${encodeURIComponent("https://abc.trycloudflare.com")}`);
    expect(links.solflare).toBe(`https://solflare.com/ul/v1/browse/${encodeURIComponent(page)}?ref=${encodeURIComponent("https://abc.trycloudflare.com")}`);
    expect(decodeURIComponent(new URL(links.phantom).pathname.replace("/ul/browse/", ""))).toBe(page);
  });
});
