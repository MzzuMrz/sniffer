import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { guardedFetch, pinnedFetch, pinnedLookup, type Resolve } from "../../src/providers/safe-fetch.js";

/*
 * DNS rebinding on the metadata URI (hardening-2): the guard resolves a host once per hop, checks
 * the addresses, and the connection goes to the checked address; a second DNS answer (the attacker's
 * name now pointing inside) is never asked for. The pinned connection is real TLS against a local
 * server whose name, token.example, resolves nowhere: it only answers if no DNS is used.
 */

const PUBLIC = "93.184.216.34";

describe("pinned connection", () => {
  let dir = "";
  let server: Server;
  let port = 0;
  let ca = "";
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "tl-rebind-"));
    /* A throwaway certificate for token.example, made for this run and deleted after it. */
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem"), "-days", "1", "-subj", "/CN=token.example", "-addext", "subjectAltName=DNS:token.example"], { stdio: "ignore" });
    ca = readFileSync(join(dir, "cert.pem"), "utf8");
    server = createServer({ key: readFileSync(join(dir, "key.pem")), cert: ca }, (_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ name: "pinned" }));
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });

  it("connects to the given address without resolving the host, and checks the certificate against the host name", async () => {
    const response = await pinnedFetch("127.0.0.1", { ca })(`https://token.example:${port}/meta.json`, { headers: { accept: "application/json" } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ name: "pinned" });
  });

  it("refuses a certificate that is not the host's, even at the pinned address", async () => {
    await expect(pinnedFetch("127.0.0.1", { ca })(`https://other.example:${port}/meta.json`)).rejects.toThrow(/other\.example|altnames|certificate/i);
  });

  it("the pinned lookup answers the checked address for any name, in both callback forms", () => {
    const lookup = pinnedLookup(PUBLIC);
    const single: unknown[] = [];
    lookup("evil.example", {}, (_err, address, family) => single.push(address, family));
    expect(single).toEqual([PUBLIC, 4]);
    const all: unknown[] = [];
    lookup("evil.example", { all: true }, (_err, addresses) => all.push(addresses));
    expect(all).toEqual([[{ address: PUBLIC, family: 4 }]]);
  });
});

describe("the guard against rebinding", () => {
  it("resolves once per hop and connects to that answer, not to a later one pointing inside", async () => {
    let asked = 0;
    /* First answer public, every later answer the metadata service: what a rebinding name does. */
    const rebinding: Resolve = async () => (asked++ === 0 ? [PUBLIC] : ["169.254.169.254"]);
    const connectedTo: string[] = [];
    const response = await guardedFetch(
      "https://token.example/meta.json",
      {},
      {
        resolve: rebinding,
        connect: address => {
          connectedTo.push(address);
          return async () => new Response(JSON.stringify({ name: "ok" }), { status: 200, headers: { "content-type": "application/json" } });
        },
      },
    );
    expect(response.status).toBe(200);
    expect(asked).toBe(1);
    expect(connectedTo).toEqual([PUBLIC]);
  });
});
