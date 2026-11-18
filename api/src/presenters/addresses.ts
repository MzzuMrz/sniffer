import { BASE58_ADDRESS } from "../contract/index.js";
import { distinctShorts } from "../format/index.js";

/**
 * C01, the address book of a payload: every short form the payload shows (`5Lf1…a9F3`), with the
 * address it stands for, so the reader can copy the whole address or open it in an explorer.
 *
 * The addresses are every base58 address in the case's facts; their short forms are the ones that tell
 * them apart (distinctShorts). A form two addresses share is never listed: when addresses collide
 * (address poisoning) only their longer, distinct forms are, so a copied address is always the one the
 * reader clicked. Listed in the order the payload first shows them. Undefined when it shows none.
 */
export function addressBook(facts: unknown, payload: unknown): Record<string, string> | undefined {
  const known = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === "string") {
      if (BASE58_ADDRESS.test(value)) known.add(value);
    } else if (Array.isArray(value)) value.forEach(walk);
    else if (value !== null && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(facts);
  const form = distinctShorts(known);
  const text = JSON.stringify(payload);
  const found = [...known]
    .map(address => ({ address, short: form(address) }))
    .filter(({ address, short }) => short !== address && text.includes(short))
    .map(entry => ({ ...entry, at: text.indexOf(entry.short) }))
    .sort((a, b) => a.at - b.at || (a.short < b.short ? -1 : 1));
  return found.length === 0 ? undefined : Object.fromEntries(found.map(({ short, address }) => [short, address]));
}
