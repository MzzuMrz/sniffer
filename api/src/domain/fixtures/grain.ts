import { z } from "zod";
import { socialKey, txKey } from "../evidence-key.js";
import { caseFactsSchema, transactionFactSchema, type CaseFacts } from "../facts.js";

/*
 * Case 0142 ($GRAIN) as raw facts: what the sources would return, not what the screen says.
 * Written from EVIDENCE and FIXTURE of web/js/data.js. Every transaction of EVIDENCE is here with
 * its time, amount and a full signature whose short form is the one data.js shows (2pXa…kW7c);
 * every wallet has a full address whose short form is the one data.js shows (D3a9…7e2c). They
 * are synthetic (base58 that decodes to the right length), generated once from a fixed seed.
 *
 * FIXTURE also states things EVIDENCE does not back with a transaction (the withdrawals of b7 and
 * c22, the sale of Hq7m on 03-15, the deployer's earlier launches, the handle history). They are
 * here as facts too, because the engine can only say what a fact supports. Where that makes the
 * engine's output differ from data.js, docs/backend/engine.md lists it.
 */

/**
 * The one known defect of data.js the facts keep: its mint decodes to 31 bytes, so it is not a
 * valid Solana address. It is the demo case's identity in the contract (POST /cases compares
 * against it), so it stays, declared here and nowhere else. Every other address is strict.
 */
export const GRAIN_MINT = "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump";

export const W = {
  deployer: "D3a9wPkQK9cb7ryHk3ZgUFDPsTqwhdfv9LmpfWEB7e2c",
  funder: "5Lf1zPi9HEy3ydBbc436WtnAFgHdLARCiUnBcTvJa9F3",
  hop: "8eZ1r96VHa2GNDF8MbzpCvJboJdzwdo2w4vfMcpg44dQ",
  subject: "9cTe4Top8vDHtcorBuEUktUTy69mxSjV9JoBPr4E4b7W",
  w2: "3a7FKYa3xgmdgQWwwfLEErELL5bFYDyjnKNACBZ291c2",
  w3: "E41xuFeu8wkoXTQEZMqxQqrgbwxd4ArVhwTdXqcGZb3d",
  w4: "Pz8wdS9Xbr5U9wPYQ6DSfvRwxCsZoBZMsvCmTC51kLs",
  inter: "Hq7mwX7NQhBX6Uikr4odVsBqFwYg6D14SabGGZFLc2Pv",
  b7: "B7f31Qn5XcdKHmShwA2dAjMGzFSAtjxiLpVpNxJT5c8R",
  c22: "22c8U462Wy8W63nD8Jk2snu5YoxySwfsHxQimDsb7f15",
  unknown: "Ua4rtiQ62ZErQfyveeRd6KQmx7t9K4i2ccwyZ41Tx61",
  sibling: "Kp2vhYi9UWQdorwT2DGB5rgBPzZ1HqyLNwYFbHy9sTx",
  d6: "6dQ2mnbAq7Fsq9Ub3MwbJSEzYqaqRtqP2mXUqwaia9e7",
  a48: "48aaor2yEaFoXhHeGJs9hBgaEcSv8Rn6ufDekJEVe1Hf",
  tenth: "N6xdG3Hm9259KM2Y2HiJcovtUmXoKofzMuWB81aRNXa",
  exchange7: "CbexzH3TZkREHgRa3Ljjncgou4KqzvGgzYiVATankbi",
  exchange3: "vLTywGbs6Kzd8uBQBySQ74j1ghWRi291aPYsCXyiHfx",
  bridge: "wVwxy6vj9NBbhXGYgzTh8rK3C42gKqtmgQDy3NWRuHE",
  cex: "9Xy8HWin6XafM5owxDcuoD95aBsPx37CfHP5cWjg9Zk",
  pool: "VQVyJwpKtRNhnUGMwPPhRRjjWNLu7CCrpfosENHP6T5",
  curve: "gi5UpessdJbqzrWENCL3cqg48wpNBuWYNFoL8hPkABr",
  migrator: "XVJuwUnAftKPbMdNojiGphpb2XkVN1MFMPRz3KPE92w",
  metadata: "6EEzw9jZYtohBrdq9DxQ8RKpBFMSV2SuAUH1GnWcfrBZ",
  moss: "5e5EfsSdhEK7xQvNNbGzvAUAAhMhvBoVGE8fG6BFpump",
  tallow: "NmU4X8121bepQM37VhU7bLxsG6UmP1FsLR9fJrfpump",
  brine: "bnbDbpAkicbVf6tuHjpB574eT3CqLrSx6KSdnY4pump",
  mossCurve: "J5viPAoRiNEqwDAaCDoVDDmZP4UEc4gfnWTA3C9rDUW",
  tallowCurve: "zQnp1QT6rwLpp6xCJnqpc5Po6AYQM57f9AFxPzHxkH7",
  brineCurve: "94WWMFVTAjTMi3rFfYfmotwRnNskKcyNtRp6pUM144L",
  sib1: "5R71GwtMSpVJj9J7cZZ2CaVFNeadS6QeH2suE2C7pump",
  sib2: "z6PPwAH1BPMm2eoZReTQUqfLCLxXVjZfLZHE2RDpump",
  sib1Curve: "7Y94TsH9unsQkM9oKdCdpzmaSrnALgspR5VB7AALjLJ3",
  sib2Curve: "N3CzcgDgWRstfLSc26gaBqYJxZyEStPyajSt2hoPHxn",
} as const;

export const SIG = {
  E01: "2pXaQu1zkrWVhCZ4AhTxDARVv4QDYFCXjk3ZHMRBJVMPmLXqNs5sfPwZw4tHBhsHLU9scVoFn1MNh85roK7hkW7c",
  E02: "5mHrML3pbuqT5XXGAb9xzQYLrrcepuQys8hxnLF6aqdt1eSWRYD1fsYHK5UuZbkY4ah9qf5ueuXFSPhzCRAru2Qe",
  E03: "3vBnAkjwBejAAvgVQ5B94uh8rKS5XZkZjfp6PGCDpbhdFiw87V4zwxcPyH65kHYADDvZhSfMDt243Qut6C5tr8Ka",
  E04: "4kTqWdMwwz4DsaCevrmM7ZC8Lpm6W9Zko68mHzAsEED3uJETSgeLiFCFiVuuQbnggYoR2kUbWvhjL6mvQiTD9hZa",
  E05: "6sLdkop4N8412rPewWpNhS2dzdLxMLXbs3jBTi4WCvpaL5DGHKFkeTffYKKBAWhAopcv6TwUfcAzqHqhudkp3Vn",
  E06: "2wQeHbk9E7WqPhgg4pfysdQPZdGUdgTjcTZVA7QbC1XEmzqNEs1rjUQik9ygP8PEnao8vUucMkCmcSsY8fA2h5Mt",
  E07: "7nRfdtZYS4JBxrESZ4qEHNxkP7ZTTyRgsz5fihrjhMa98PcjQChoFKAeyyTog7BTkavEMqk1Vubs8YDGGngc1Yb",
  buySubj: "PSYy2D9yBNvQs4ZM5YfS652kxk4RcHA7krrXGG58qAQovJVqK3byBtboATUdFN54gPDmU1C9DcyVtxLufvwr4Y6",
  buyW2: "JKehZHRuKQGtRzabZtwznN9k24TKJudbksxCo1WAq82CkDnRDGuJg9rnoWLtUnH8A9e1h49o7aAfbBM5bzfmZPH",
  buyW3: "cRSgHfo3VUL3BgzwyfqrJuJnX4Sbz4W9JFbjM2rKyMbnUE5YrcD7Y3BbBChW1KFM3YZUPZfQ1FkQgRyFFGLncsC",
  E09: "9cKs49RryUGqk4UHRuVfR21bwZ4s9x1s5XaXwS3QRrMUZEp14ja8kme9Tn6mrJURftERLN7mLYpPQ61jKQxe4Wu",
  E10: "8uJp3C4ByTWMExGoeK2yKQsexQ5BmZK7KnJWguFGrTW5pvby5oDjSLgmPPXfvq4AR2kjj6R8YTvWpemJkirz6Dx",
  E11: "4hYcu6EuuzTyVYxGzYxWEjwewtzP8HExSDgP7vNCPX3dExfT27bXxB8SuCvBJNHuVWVgytbh7sRHZvmnoP6Em9Lr",
  /* data.js shows 7be2…d4c0; a signature cannot end in 0 (not base58), so this one ends in 9. */
  E12: "7be2BmWk7vENfNQi7W5ZRAoNMXiJhFm8y8Yf8qGJmauezvwoZSQGF9StxuzjXRjNpQFAVumMnyErxYNP4mdd4c9",
  E13: "3qNw1HvMqyJGvK1pbJKd2ZosQYTcCo8eKqUNFDvu3wUZCaNvDrEM5AmJYcdW7KUgDkoKuaDugi31oqSLJ5Zcb8Hs",
  E14: "6dPzNH8B7Pd4sStuDweua5pPhCCtAEMCMrPA4iGzWe2Perv1E9Uo93bGZCucfeM2XwuD7ZdXWmUDg1tHi4Vv2Ck",
  E15: "5rTbsk2wPTb6R6B7bxBMZR9FD73ihpyUXbbJehFNZUeEBgFoKM5Rw7Lv1w9J6izYm2PArWXCpLWk8X3QMrFhn7Ga",
  E16: "2kVmBXChXZtoz8JBA41wCwFPF6d3xdhVUTcms48wky46bgyy4UzJRrh2RbVhwioo2vSwmg5jjWQ595yk4Aozq4Rd",
  wB7: "kY7qdvx9r32YDgWTjdNM9CjeCStYaWtJmxvbFQrPAZ3M4FJVe2UVTC6us6Yac1P2aoaJoX5sLg4UUXRaZp5AfoY",
  wC22: "xtT9w94U17WnkC8wCAhDUuPvrCdWRzZyKsHu1KjyFhet56eMp9qhoHCKerBr6U1MRmnSDVachLooBWgZbqVhSZa",
  interSell: "GWU2iYXNtuhsu9247diE7cw7K5LXmZMw9PCyfH6ZNSbQDc2D3breFAzmL1Tbcm9Enb5Y9BVELrxf422Lg4zxyW5",
  fundMoss: "d8nCcWjPZjTRAhMFYbuo9JLfC8rtFfim9TubCxWnH7k41of6uC8zBc21J64XKH2HAWjpCaszq9jWkq72HT7Cgh9",
  fundTallow: "vcfuEnS7ws1yxYS2A5XZq5W7aEbJU9pWYAcQGkWt5aGmzmSjcCZ9eQysF4xEvdYkTU5Ey2pFoeot9swv22xgQsx",
  createMoss: "YDUCDTUZLreWBnxtL2v5eXsRT85B3vV5YTpve25eHcsEmEms4QNTZGbzrrmtofQiFpoHmGCCYXXCM39a13YaySj",
  createTallow: "CbgvdyqsptPsM4zr5PuW6EfVgzDxVY8obxABXK8Hf5Jiw4PpHdwggWsSYGAJgCGBc4gBMLSTuVNts3Wndeus6yG",
  createBrine: "7xbbFZjYLNsiypFAUzvYN3MkdSwVjMXDB8rCTFXz7G9nn2497t5ryPAoasSdpMXjAsSJ1jXr155xAxuvLsiz7ki",
  sellMoss: "2hKiPPMZMvJMN8TCKezB5sV8MWTDs6qhBs6dM5Uyn2jbv76VpeLCQ2vLwawRBd9ARzCAhh12VGT6RwhgBTKCctXU",
  sellTallow: "SfXu5XBoQmzDVcyBvXocT3uTBTzwPWpD8yHxw4VNWj4GxBq3LQXUhCXbvzrCUsGWh6pPPiDynHHXjKThusmGBR5",
  sellBrine1: "2SwA9svEupKhQHjCi7voteYhVLojoyv7nPNAQMi5Xw9fKnVN2kmuxbqnjCP8uMcz1wkZ3PjkoJQwW77cMY19CMq",
  sellBrine2: "PKt62PRqsg2UG6Tgd5ksin4dpEyuEL1REK9u1gaD1R4JSeBXnFMNA3qUyDzjojL132caRsQHFbfRirD4p7A4HER",
  fundSib: "zvKGNwyiErFVpkYk9XW7t7Gd74CV7cBYYzSqBYpvwf11Pw3ErHDAN5bbVkFRGeqxvYRSfzHZiZZnvRo6QQqNrkz",
  createSib1: "A3p3fccPwzj4fU5qt25u2nbkEZGrdNv9DdXYrCyNh5KPKxsVVjbYgQWNmTqt5BSJZMfM8ePA2QRyyqBZL6AU3CY",
  createSib2: "2HjTmQ4ndRSG1uGSNsu5G9cyZcJ1JEzU1NNiz7giqcpK3p4CRm7QDCZMKuAfGsbU1mBPJMuExYuggi41fk2LyBG",
} as const;

/* ---- helpers: amounts and slots from readable values ------------------------------------------ */

const LAMPORTS = 1_000_000_000n;
/** SOL as lamports, from hundredths of SOL (1850 = 18.50 SOL). */
const sol = (hundredths: number): string => ((BigInt(hundredths) * LAMPORTS) / 100n).toString();
/** Token amount as raw units (6 decimals, supply 1e15), from tenths of a percent of supply (31 = 3.1%). */
const pct = (tenths: number): string => (BigInt(tenths) * 1_000_000_000_000n).toString();
/** Slots grow with time at 400 ms per slot from an arbitrary origin, so they order like time. */
const slotAt = (iso: string): number => 390_000_000 + Math.floor((Date.parse(iso) - Date.parse("2026-01-01T00:00:00Z")) / 400);

const READ = "2026-10-19T14:22:00Z";
const TX_SOURCE = "indexer";

type Move = { from: string; to: string; asset: "SOL" | string; raw: string };
const tx = (
  signature: string,
  at: string,
  kind: z.infer<typeof transactionFactSchema>["kind"],
  feePayer: string,
  moves: Move[],
) => ({
  signature,
  at,
  slot: slotAt(at),
  kind,
  fee_payer: feePayer,
  fee_lamports: 5000,
  moves,
  source: TX_SOURCE,
  read_at: READ,
});
const solMove = (from: string, to: string, hundredths: number): Move => ({ from, to, asset: "SOL", raw: sol(hundredths) });
const tokenMove = (from: string, to: string, tenths: number, mint: string = GRAIN_MINT): Move => ({
  from,
  to,
  asset: mint,
  raw: pct(tenths),
});
const label = (text: string, category: string, source = "service-labels") => ({
  label: text,
  category,
  label_source: source,
  read_at: READ,
});
const wallet = (address: string, extra: Record<string, unknown> = {}) => ({ address, labels: [], ...extra });

const ARCHIVE = "https://web.archive.org/web";
const capture = (stamp: string, url: string) => `${ARCHIVE}/${stamp}/${url}`;
/** Archive captures of a post page rather than the profile page, by capture time. */
const POST_PAGES: Record<string, string> = {
  "2026-03-12T17:15:00Z": "https://x.com/graincoinsol/status/1899543210000000003",
  "2026-03-13T23:40:00Z": "https://x.com/graincoinsol/status/1899963210000000004",
};

/* ---- the facts ---------------------------------------------------------------------------------- */

const raw = {
  case_id: "0142",
  cutoff: "2026-10-19T14:30:00Z",
  token: {
    mint: GRAIN_MINT,
    name: "Grain",
    symbol: "GRAIN",
    decimals: 6,
    supply_raw: "1000000000000000",
    token_program: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    launchpad: "pump.fun",
    created_at: "2026-03-12T17:05:20Z",
    create_signature: SIG.E04,
    creator: W.deployer,
    bonding_curve: W.curve,
    migrated_at: "2026-03-13T21:40:11Z",
    migrate_signature: SIG.E09,
    pool: W.pool,
    lp_burned: true,
    links: { website: "grainsol.example", x: "x.com/graincoinsol", telegram: "t.me/grainsol" },
    source: "metaplex",
    read_at: READ,
  },
  wallets: [
    wallet(W.deployer, {
      first_seen_at: "2026-01-04T09:12:44Z",
      tx_count: { value: 1284, source: "indexer", read_at: READ },
    }),
    wallet(W.funder, { first_seen_at: "2025-12-02T11:30:05Z" }),
    wallet(W.hop, { first_seen_at: "2026-03-10T22:15:31Z" }),
    wallet(W.subject, { first_seen_at: "2026-02-20T13:40:00Z" }),
    wallet(W.w2, { first_seen_at: "2026-01-30T08:02:51Z" }),
    wallet(W.w3, { first_seen_at: "2026-03-12T17:09:15Z" }),
    wallet(W.w4, { first_seen_at: "2026-10-18T22:03:09Z" }),
    wallet(W.inter, { first_seen_at: "2025-11-21T16:00:00Z" }),
    wallet(W.b7, { first_seen_at: "2026-03-12T18:31:02Z" }),
    wallet(W.c22, { first_seen_at: "2026-03-12T18:33:10Z" }),
    wallet(W.d6),
    wallet(W.a48),
    wallet(W.tenth),
    wallet(W.unknown),
    wallet(W.sibling, { first_seen_at: "2026-02-05T10:00:00Z" }),
    wallet(W.exchange7, { labels: [label("Exchange hot wallet 7", "exchange")] }),
    wallet(W.exchange3, { labels: [label("Exchange hot wallet 3", "exchange")] }),
    wallet(W.bridge, { labels: [label("Bridge deposit", "bridge")] }),
    wallet(W.cex, { labels: [label("CEX deposit", "exchange")] }),
    wallet(W.pool, { labels: [label("PumpSwap GRAIN/SOL pool", "pool", "pump-migrate-instruction")] }),
    wallet(W.curve, { labels: [label("pump.fun bonding curve (GRAIN)", "launchpad", "pump-program-pda")] }),
    wallet(W.migrator, { labels: [label("pump.fun migration authority", "program", "pump-migrate-instruction")] }),
    wallet(W.mossCurve, { labels: [label("pump.fun bonding curve (MOSS)", "launchpad", "pump-program-pda")] }),
    wallet(W.tallowCurve, { labels: [label("pump.fun bonding curve (TALLOW)", "launchpad", "pump-program-pda")] }),
    wallet(W.brineCurve, { labels: [label("pump.fun bonding curve (BRINE)", "launchpad", "pump-program-pda")] }),
    wallet(W.sib1Curve, { labels: [label("pump.fun bonding curve", "launchpad", "pump-program-pda")] }),
    wallet(W.sib2Curve, { labels: [label("pump.fun bonding curve", "launchpad", "pump-program-pda")] }),
  ],
  transactions: [
    /* The deployer's earlier launches, each funded by the funder first (MOSS, TALLOW) or not (BRINE). */
    tx(SIG.fundMoss, "2026-01-07T21:10:03Z", "transfer", W.funder, [solMove(W.funder, W.deployer, 1000)]),
    tx(SIG.createMoss, "2026-01-08T15:02:40Z", "create", W.deployer, [
      solMove(W.deployer, W.mossCurve, 150),
      tokenMove(W.mossCurve, W.deployer, 42, W.moss),
    ]),
    tx(SIG.sellMoss, "2026-01-08T21:01:12Z", "swap", W.deployer, [
      tokenMove(W.deployer, W.mossCurve, 42, W.moss),
      solMove(W.mossCurve, W.deployer, 610),
    ]),
    tx(SIG.fundTallow, "2026-02-01T19:44:20Z", "transfer", W.funder, [solMove(W.funder, W.deployer, 800)]),
    tx(SIG.createTallow, "2026-02-02T12:20:05Z", "create", W.deployer, [
      solMove(W.deployer, W.tallowCurve, 120),
      tokenMove(W.tallowCurve, W.deployer, 35, W.tallow),
    ]),
    tx(SIG.sellTallow, "2026-02-03T07:31:50Z", "swap", W.deployer, [
      tokenMove(W.deployer, W.tallowCurve, 35, W.tallow),
      solMove(W.tallowCurve, W.deployer, 205),
    ]),
    tx(SIG.fundSib, "2026-02-05T10:00:00Z", "transfer", W.exchange7, [solMove(W.exchange7, W.sibling, 900)]),
    tx(SIG.createSib1, "2026-02-09T16:20:00Z", "create", W.sibling, [
      solMove(W.sibling, W.sib1Curve, 100),
      tokenMove(W.sib1Curve, W.sibling, 30, W.sib1),
    ]),
    tx(SIG.createBrine, "2026-02-19T18:00:31Z", "create", W.deployer, [
      solMove(W.deployer, W.brineCurve, 200),
      tokenMove(W.brineCurve, W.deployer, 50, W.brine),
    ]),
    tx(SIG.createSib2, "2026-02-21T14:05:00Z", "create", W.sibling, [
      solMove(W.sibling, W.sib2Curve, 100),
      tokenMove(W.sib2Curve, W.sibling, 28, W.sib2),
    ]),
    tx(SIG.sellBrine1, "2026-02-26T10:15:00Z", "swap", W.deployer, [
      tokenMove(W.deployer, W.brineCurve, 15, W.brine),
      solMove(W.brineCurve, W.deployer, 900),
    ]),
    tx(SIG.sellBrine2, "2026-03-11T09:50:00Z", "swap", W.deployer, [
      tokenMove(W.deployer, W.brineCurve, 15, W.brine),
      solMove(W.brineCurve, W.deployer, 1400),
    ]),
    /* GRAIN: the funding chain. */
    tx(SIG.E01, "2026-03-10T22:15:31Z", "transfer", W.exchange7, [solMove(W.exchange7, W.hop, 12000)]),
    tx(SIG.E02, "2026-03-11T08:02:44Z", "transfer", W.hop, [solMove(W.hop, W.funder, 11990)]),
    tx(SIG.E03, "2026-03-12T16:47:20Z", "transfer", W.funder, [solMove(W.funder, W.deployer, 2400)]),
    /* Launch: create with the dev buy, then the funder pays three wallets that buy right away. */
    tx(SIG.E04, "2026-03-12T17:05:20Z", "create", W.deployer, [
      solMove(W.deployer, W.curve, 150),
      tokenMove(W.curve, W.deployer, 31),
    ]),
    tx(SIG.E05, "2026-03-12T17:06:10Z", "transfer", W.funder, [solMove(W.funder, W.subject, 1800)]),
    tx(SIG.buySubj, "2026-03-12T17:07:05Z", "swap", W.subject, [
      solMove(W.subject, W.curve, 1150),
      tokenMove(W.curve, W.subject, 41),
    ]),
    tx(SIG.E06, "2026-03-12T17:07:40Z", "transfer", W.funder, [solMove(W.funder, W.w2, 1600)]),
    tx(SIG.buyW2, "2026-03-12T17:08:20Z", "swap", W.w2, [solMove(W.w2, W.curve, 1520), tokenMove(W.curve, W.w2, 69)]),
    tx(SIG.E07, "2026-03-12T17:09:15Z", "transfer", W.funder, [solMove(W.funder, W.w3, 2200)]),
    tx(SIG.buyW3, "2026-03-12T17:10:05Z", "swap", W.w3, [solMove(W.w3, W.curve, 2100), tokenMove(W.curve, W.w3, 74)]),
    /* Two holders withdraw from the same exchange two minutes apart. */
    tx(SIG.wB7, "2026-03-12T18:31:02Z", "transfer", W.exchange3, [solMove(W.exchange3, W.b7, 3000)]),
    tx(SIG.wC22, "2026-03-12T18:33:10Z", "transfer", W.exchange3, [solMove(W.exchange3, W.c22, 1500)]),
    /* Migration, the deployer's sale, and supply moving inside the cluster. */
    tx(SIG.E09, "2026-03-13T21:40:11Z", "migrate", W.migrator, [
      solMove(W.curve, W.pool, 8500),
      tokenMove(W.curve, W.pool, 206),
    ]),
    tx(SIG.E10, "2026-03-13T21:55:02Z", "swap", W.deployer, [
      tokenMove(W.deployer, W.pool, 20),
      solMove(W.pool, W.deployer, 3840),
    ]),
    tx(SIG.E11, "2026-03-13T23:12:30Z", "transfer", W.w2, [tokenMove(W.w2, W.inter, 21)]),
    tx(SIG.E12, "2026-03-14T09:41:00Z", "transfer", W.funder, [solMove(W.funder, W.subject, 1250)]),
    tx(SIG.E13, "2026-03-14T10:20:33Z", "transfer", W.deployer, [tokenMove(W.deployer, W.funder, 11)]),
    tx(SIG.interSell, "2026-03-15T12:05:00Z", "swap", W.inter, [
      tokenMove(W.inter, W.pool, 21),
      solMove(W.pool, W.inter, 4100),
    ]),
    tx(SIG.E14, "2026-03-22T14:03:44Z", "liquidity_add", W.subject, [
      tokenMove(W.subject, W.pool, 8),
      solMove(W.subject, W.pool, 2000),
    ]),
    tx(SIG.E15, "2026-04-02T18:20:19Z", "bridge_deposit", W.subject, [solMove(W.subject, W.bridge, 9100)]),
    tx(SIG.E16, "2026-10-18T22:03:09Z", "transfer", W.w2, [tokenMove(W.w2, W.w4, 12)]),
  ],
  inflow_summaries: [
    { to: W.hop, from: W.unknown, asset: "SOL", raw: sol(4000), day: "2026-03-11", source: "indexer", read_at: READ },
  ],
  holdings: [
    [W.pool, 217],
    [W.w3, 74],
    [W.subject, 62],
    [W.b7, 55],
    [W.w2, 36],
    [W.c22, 31],
    [W.d6, 27],
    [W.a48, 22],
    [W.tenth, 16],
    [W.cex, 14],
    [W.w4, 12],
    [W.funder, 11],
  ].map(([owner, tenths]) => ({ owner: String(owner), raw: pct(Number(tenths)), source: "solana-rpc", read_at: READ })),
  account_reads: [
    {
      account: GRAIN_MINT,
      kind: "mint",
      slot: slotAt(READ),
      outcome: "ok",
      observed: {
        mint_authority: null,
        freeze_authority: null,
        owner_program: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
        extensions: [],
      },
      source: "solana-rpc",
      read_at: READ,
    },
    {
      account: W.metadata,
      kind: "metadata",
      slot: slotAt(READ),
      outcome: "ok",
      observed: { is_mutable: false },
      source: "solana-rpc",
      read_at: READ,
    },
  ],
  source_reads: [
    {
      module: "social",
      what: "archive captures",
      outcome: "timeout",
      detail: "archive-today did not answer",
      source: "archive-today",
      read_at: READ,
    },
  ],
  market: [
    { field: "market_cap_usd", value: "1840000", source: "market-aggregator", read_at: READ },
    { field: "volume_24h_usd", value: "412000", source: "market-aggregator", read_at: READ },
    { field: "liquidity_usd", value: "96300", pool: W.pool, source: "market-aggregator", read_at: READ },
    { field: "holder_count", value: "2317", source: "solana-rpc", read_at: READ },
    { field: "peak_market_cap_usd", value: "3200000", at: "2026-03-16T15:00:00Z", source: "market-aggregator", read_at: READ },
  ],
  scores: [
    {
      provider: "a demo provider",
      value: 82,
      scale: 100,
      measures: ["authorities", "LP status", "top-holder share"],
      ignores: ["wallet relationships", "deployer history", "social accounts"],
      source: "demo-score-provider",
      read_at: READ,
    },
  ],
  launches: [
    {
      mint: W.moss,
      symbol: "MOSS",
      creator: W.deployer,
      created_at: "2026-01-08T15:02:40Z",
      create_signature: SIG.createMoss,
      dev_bought_raw: pct(42),
      dev_holds_raw: "0",
      dev_sells: [{ signature: SIG.sellMoss, at: "2026-01-08T21:01:12Z", raw: pct(42) }],
      peak_market_cap_usd: { value: "310000", at: "2026-01-09T03:00:00Z", source: "market-aggregator", read_at: READ },
      market_cap_usd: { value: "4100", source: "market-aggregator", read_at: READ },
      source: "indexer",
      read_at: READ,
    },
    {
      mint: W.tallow,
      symbol: "TALLOW",
      creator: W.deployer,
      created_at: "2026-02-02T12:20:05Z",
      create_signature: SIG.createTallow,
      dev_bought_raw: pct(35),
      dev_holds_raw: "0",
      dev_sells: [{ signature: SIG.sellTallow, at: "2026-02-03T07:31:50Z", raw: pct(35) }],
      peak_market_cap_usd: { value: "88000", at: "2026-02-02T20:00:00Z", source: "market-aggregator", read_at: READ },
      market_cap_usd: { value: "1200", source: "market-aggregator", read_at: READ },
      source: "indexer",
      read_at: READ,
    },
    {
      mint: W.brine,
      symbol: "BRINE",
      creator: W.deployer,
      created_at: "2026-02-19T18:00:31Z",
      create_signature: SIG.createBrine,
      dev_bought_raw: pct(50),
      dev_holds_raw: pct(20),
      dev_sells: [
        { signature: SIG.sellBrine1, at: "2026-02-26T10:15:00Z", raw: pct(15) },
        { signature: SIG.sellBrine2, at: "2026-03-11T09:50:00Z", raw: pct(15) },
      ],
      peak_market_cap_usd: { value: "1100000", at: "2026-02-24T12:00:00Z", source: "market-aggregator", read_at: READ },
      market_cap_usd: { value: "240000", source: "market-aggregator", read_at: READ },
      source: "indexer",
      read_at: READ,
    },
    {
      mint: W.sib1,
      symbol: "FERN",
      creator: W.sibling,
      created_at: "2026-02-09T16:20:00Z",
      create_signature: SIG.createSib1,
      dev_bought_raw: pct(30),
      dev_holds_raw: pct(30),
      dev_sells: [],
      peak_market_cap_usd: null,
      market_cap_usd: { value: "2100", source: "market-aggregator", read_at: READ },
      source: "indexer",
      read_at: READ,
    },
    {
      mint: W.sib2,
      symbol: "BRACKEN",
      creator: W.sibling,
      created_at: "2026-02-21T14:05:00Z",
      create_signature: SIG.createSib2,
      dev_bought_raw: pct(28),
      dev_holds_raw: pct(28),
      dev_sells: [],
      peak_market_cap_usd: null,
      market_cap_usd: { value: "900", source: "market-aggregator", read_at: READ },
      source: "indexer",
      read_at: READ,
    },
  ],
  social: {
    platform: "x",
    account_id: "1749203381",
    linked_by: ["metadata_link", "pinned_post"],
    profiles: [
      {
        observed_at: "2026-01-05T10:00:00Z",
        username: "mossmarkets",
        capture_url: capture("20260105100000", "https://x.com/mossmarkets"),
        source: "wayback",
        read_at: READ,
      },
      {
        observed_at: "2026-02-01T10:00:00Z",
        username: "tallow_sol",
        capture_url: capture("20260201100000", "https://x.com/tallow_sol"),
        source: "wayback",
        read_at: READ,
      },
      {
        observed_at: "2026-03-11T10:00:00Z",
        username: "graincoinsol",
        bio: "fair launch, no team wallets",
        link: "grainsol.example",
        capture_url: capture("20260311100000", "https://x.com/graincoinsol"),
        source: "wayback",
        read_at: READ,
      },
      {
        observed_at: "2026-10-17T15:40:00Z",
        username: "graincoinsol",
        bio: "community token",
        link: "grainsol.example",
        source: "x-account",
        read_at: READ,
      },
    ],
    posts: [
      {
        post_id: "1876543210000000001",
        created_at: "2026-01-08T15:30:00Z",
        text: "MOSS is live.",
        mentions: [W.moss],
        claims: [],
        pinned: false,
        state: "online",
        delete_event_at: null,
        capture: null,
        last_check: null,
        source: "x-account",
        read_at: READ,
      },
      {
        post_id: "1886543210000000002",
        created_at: "2026-02-02T12:45:00Z",
        text: "TALLOW is live.",
        mentions: [W.tallow],
        claims: [],
        pinned: false,
        state: "online",
        delete_event_at: null,
        capture: null,
        last_check: null,
        source: "x-account",
        read_at: READ,
      },
      {
        post_id: "1899543210000000003",
        created_at: "2026-03-12T17:12:30Z",
        text: "fair launch. no team wallets.",
        mentions: [GRAIN_MINT],
        claims: ["no_team_allocation"],
        pinned: true,
        state: "online",
        delete_event_at: null,
        capture: {
          archive: "wayback",
          capture_url: capture("20260312171500", "https://x.com/graincoinsol/status/1899543210000000003"),
          captured_at: "2026-03-12T17:15:00Z",
          post_url: "https://x.com/graincoinsol/status/1899543210000000003",
        },
        last_check: null,
        source: "x-account",
        read_at: READ,
      },
      {
        post_id: "1899963210000000004",
        created_at: "2026-03-13T23:30:05Z",
        text: "dev wallet locked",
        mentions: [],
        claims: ["dev_wallet_locked"],
        pinned: false,
        state: "deleted",
        delete_event_at: "2026-03-20T09:12:00Z",
        capture: {
          archive: "wayback",
          capture_url: capture("20260313234000", "https://x.com/graincoinsol/status/1899963210000000004"),
          captured_at: "2026-03-13T23:40:00Z",
          post_url: "https://x.com/graincoinsol/status/1899963210000000004",
        },
        last_check: { at: "2026-03-20T09:12:00Z", result: "post.delete event" },
        source: "x-account",
        read_at: READ,
      },
    ],
    captures: [
      ["wayback", "2026-03-12T17:15:00Z"],
      ["wayback", "2026-03-12T19:02:00Z"],
      ["wayback", "2026-03-12T22:40:00Z"],
      ["wayback", "2026-03-13T06:15:00Z"],
      ["wayback", "2026-03-13T12:30:00Z"],
      ["wayback", "2026-03-13T18:05:00Z"],
      ["wayback", "2026-03-13T23:40:00Z"],
      ["wayback", "2026-04-01T08:00:00Z"],
      ["wayback", "2026-04-12T08:00:00Z"],
      ["archive-today", "2026-04-24T08:00:00Z"],
      ["wayback", "2026-05-05T08:00:00Z"],
      ["wayback", "2026-05-17T08:00:00Z"],
      ["wayback", "2026-05-29T08:00:00Z"],
      ["wayback", "2026-06-10T08:00:00Z"],
      ["wayback", "2026-06-22T08:00:00Z"],
      ["archive-today", "2026-07-04T08:00:00Z"],
      ["wayback", "2026-07-16T08:00:00Z"],
      ["wayback", "2026-07-28T08:00:00Z"],
      ["wayback", "2026-08-09T08:00:00Z"],
      ["wayback", "2026-08-21T08:00:00Z"],
      ["wayback", "2026-09-02T08:00:00Z"],
      ["wayback", "2026-09-14T08:00:00Z"],
      ["wayback", "2026-09-26T08:00:00Z"],
    ].map(([archive, at]) => ({
      archive: String(archive),
      captured_at: String(at),
      /* Captures 1 and 7 are of the two posts (S-01, S-02); the rest, of the profile page. */
      capture_url: capture(String(at).replace(/\D/g, "").slice(0, 14), POST_PAGES[String(at)] ?? "https://x.com/graincoinsol"),
    })),
    mentions: { count: 14, source: "x-account", read_at: READ },
  },
  snapshots: [{ taken_at: "2026-03-14T10:30:00Z", taken_by: "system", values: { holder_count: 1108, market_cap_usd: "640000" } }],
  offchain_claims: [{ claim: "no team allocation", said_in: "profile bio" }],
  /* The aliases case 0142 already gave in earlier builds (data.js EVIDENCE). They never change. */
  aliases: [],
};

/** The evidence case 0142 already cited in earlier builds, with its aliases (data.js EVIDENCE). */
export const GRAIN_PRIOR_ALIASES: CaseFacts["aliases"] = [
  ["E-01", txKey([SIG.E01])],
  ["E-02", txKey([SIG.E02])],
  ["E-03", txKey([SIG.E03])],
  ["E-04", txKey([SIG.E04])],
  ["E-05", txKey([SIG.E05])],
  ["E-06", txKey([SIG.E06])],
  ["E-07", txKey([SIG.E07])],
  ["E-08", txKey([SIG.buySubj, SIG.buyW2, SIG.buyW3])],
  ["E-09", txKey([SIG.E09])],
  ["E-10", txKey([SIG.E10])],
  ["E-11", txKey([SIG.E11])],
  ["E-12", txKey([SIG.E12])],
  ["E-13", txKey([SIG.E13])],
  ["E-14", txKey([SIG.E14])],
  ["E-15", txKey([SIG.E15])],
  ["E-16", txKey([SIG.E16])],
  ["S-01", socialKey(capture("20260312171500", "https://x.com/graincoinsol/status/1899543210000000003"))],
  ["S-02", socialKey(capture("20260313234000", "https://x.com/graincoinsol/status/1899963210000000004"))],
].map(([alias, key]) => ({ alias: String(alias), key: String(key) }));

/** A valid address that stands in for GRAIN_MINT while the facts are checked against the schema. */
const MINT_STAND_IN = "So11111111111111111111111111111111111111112";

/**
 * The facts of GRAIN, validated with the strict schema. The mint is the only exception: the check
 * runs on a copy where it is replaced by a valid address, and the facts keep the real one.
 */
export function grainFacts(aliases: CaseFacts["aliases"] = GRAIN_PRIOR_ALIASES): CaseFacts {
  const facts = { ...raw, aliases };
  const checked = JSON.parse(JSON.stringify(facts).replaceAll(GRAIN_MINT, MINT_STAND_IN)) as unknown;
  const parsed = caseFactsSchema.safeParse(checked);
  if (!parsed.success) throw new Error(`GRAIN facts are invalid:\n${z.prettifyError(parsed.error)}`);
  return facts as CaseFacts;
}
