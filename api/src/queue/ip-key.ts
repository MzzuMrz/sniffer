import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { serverKeys } from "../db/schema.js";

/*
 * The client IP as the free week counts it (ADR 0035). An IPv4 address counts as itself; an IPv6
 * address by its /64, because a single home or server connection is given a whole /64 and could
 * otherwise rotate through billions of addresses. An IPv4 address carried in IPv6 (::ffff:a.b.c.d)
 * is the IPv4 address. The result is HMAC-SHA256 with a key the server made for itself, so the
 * table never holds an IP: without the key, the 2^32 IPv4 addresses cannot be tried one by one.
 */

const KEY_NAME = "ip_hmac";

/** The part of an IP that identifies one connection: the IPv4 address, or the IPv6 /64. Null: not an IP. */
export function connectionOf(ip: string): string | null {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped?.[1] !== undefined) return mapped[1];
  const version = isIP(ip);
  if (version === 4) return ip;
  if (version !== 6) return null;
  return `${expand(ip).slice(0, 4).join(":")}::/64`;
}

/** The eight groups of an IPv6 address, lowercase and without leading zeros. */
function expand(ip: string): string[] {
  const bare = ip.split("%")[0] ?? ip;
  const [head = "", tail] = bare.split("::");
  const left = head === "" ? [] : head.split(":");
  const right = tail === undefined || tail === "" ? [] : tail.split(":");
  const middle = tail === undefined ? [] : Array.from({ length: 8 - left.length - right.length }, () => "0");
  return [...left, ...middle, ...right].map(group => (Number.parseInt(group, 16) || 0).toString(16));
}

export class IpKeys {
  private key: Promise<Buffer> | undefined;

  constructor(private readonly db: Db) {}

  /** The HMAC of a client IP's connection; an unparseable IP is keyed as given. */
  async keyOf(ip: string): Promise<string> {
    const key = await this.secret();
    return createHmac("sha256", key).update(connectionOf(ip) ?? ip).digest("hex").slice(0, 32);
  }

  /** Made once by whichever replica asks first; every replica reads the same one. */
  private secret(): Promise<Buffer> {
    this.key ??= (async () => {
      await this.db.insert(serverKeys).values({ name: KEY_NAME, value: randomBytes(32).toString("hex") }).onConflictDoNothing();
      const [row] = await this.db.select({ value: serverKeys.value }).from(serverKeys).where(eq(serverKeys.name, KEY_NAME));
      if (row === undefined) throw new Error("the IP key could not be made");
      return Buffer.from(row.value, "hex");
    })().catch((error: unknown) => {
      this.key = undefined;
      throw error;
    });
    return this.key;
  }
}
