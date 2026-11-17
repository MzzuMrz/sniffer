import type { FastifyRequest } from "fastify";
import { describe, expect, it } from "vitest";
import { shareLink, siteOf } from "./site.js";

const request = (host: string | undefined) => ({ headers: host === undefined ? {} : { host } }) as unknown as FastifyRequest;
const config = (domain: string, uri: string, cookieSecure = false) => ({ auth: { domain, uri, nonceTtlMs: 1, sessionMaxAgeS: 1 }, cookieSecure });

describe("the site a request was made on", () => {
  it("AUTH_DOMAIN=auto: the host asked on, https behind a secure cookie (a tunnel's URL changes on every start)", () => {
    expect(siteOf(request("abc-def.trycloudflare.com"), config("auto", "http://localhost:5180", true))).toEqual({
      domain: "abc-def.trycloudflare.com",
      uri: "https://abc-def.trycloudflare.com",
    });
  });

  it("a configured domain wins over whatever host the request names", () => {
    expect(siteOf(request("evil.example"), config("threadline.app", "https://threadline.app"))).toEqual({ domain: "threadline.app", uri: "https://threadline.app" });
  });

  it("a shared link opens the case's findings with ?case= (no route the static site lacks), the id escaped", () => {
    expect(shareLink({ domain: "x", uri: "https://threadline.app/" }, "k3j9x2m1q8zt")).toBe("https://threadline.app/?case=k3j9x2m1q8zt&view=findings");
    expect(shareLink({ domain: "x", uri: "https://threadline.app" }, "a b&c")).toBe("https://threadline.app/?case=a%20b%26c&view=findings");
  });
});
