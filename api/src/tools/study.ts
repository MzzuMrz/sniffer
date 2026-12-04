import { fileURLToPath } from "node:url";
import { loadConfig, loadDotEnv } from "../config.js";
import { createRuntime } from "../runtime.js";
import { studyRunnerOf } from "../study/job.js";

/*
 * The survival study by hand (ADR 0038): `pnpm study:run --count [--hours N] [--credits N]`,
 * `--capture`, `--follow [--limit N] [--calls N]`, `--snapshot`, or `--pass` (what the hourly job does).
 * Every step resumes where the last stopped. `--credits` and `--calls` raise today's caps for this run
 * only (a backfill); the provider layer's DAILY_CREDIT_CAP still applies.
 */

type Args = { steps: Set<string>; hours?: number; limit?: number; credits?: number; calls?: number };

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { steps: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = (): number => {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 0) throw new Error(`${a ?? ""} needs a whole number`);
      return n;
    };
    if (a === "--count" || a === "--capture" || a === "--follow" || a === "--snapshot" || a === "--pass") args.steps.add(a.slice(2));
    else if (a === "--hours") args.hours = value();
    else if (a === "--limit") args.limit = value();
    else if (a === "--credits") args.credits = value();
    else if (a === "--calls") args.calls = value();
    else throw new Error(`unknown argument ${a ?? ""}`);
  }
  if (args.steps.size === 0) throw new Error("name a step: --count, --capture, --follow, --snapshot or --pass");
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  loadDotEnv();
  const env = {
    ...process.env,
    ...(args.credits === undefined ? {} : { STUDY_DAILY_CREDITS: String(args.credits) }),
    ...(args.calls === undefined ? {} : { STUDY_COINGECKO_DAILY_CALLS: String(args.calls) }),
  };
  const runtime = await createRuntime(loadConfig(env), { service: "study" });
  try {
    const runner = studyRunnerOf(runtime);
    if (runner === undefined) throw new Error("the study is off: STUDY_ENABLED=true needs DATA_MODE=live and COINGECKO_ENABLED=true");
    const out = (r: unknown) => process.stdout.write(`${JSON.stringify(r)}\n`);
    if (args.steps.has("pass")) out(await runner.pass());
    if (args.steps.has("count")) out(await runner.countPump(args.hours === undefined ? {} : { maxHours: args.hours }));
    if (args.steps.has("capture")) out(await runner.captureListed());
    if (args.steps.has("follow")) out(await runner.follow(args.limit === undefined ? {} : { limit: args.limit }));
    if (args.steps.has("snapshot")) out(await runner.snapshot());
    await runtime.live?.meter.flush();
  } finally {
    await runtime.close();
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
