import { redact } from "../providers/errors.js";

/** Fields of a log line: ids (case_id, build_id, module), route, status, durations. Never a secret. */
export type LogFields = Record<string, string | number | boolean | null | undefined>;

export type Log = {
  info(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
};

/**
 * Structured logs (ADR 0025): one JSON object per line on stdout (stderr for errors), with the
 * service, the level, the time, the message and its fields. Every line goes through the secret
 * redaction of the provider layer, so a key that slipped into a message is replaced before it is
 * written. `text` keeps the old one-line form for a terminal.
 */
export function createLog(options: { service: string; format: "json" | "text"; secrets: readonly string[]; write?: (line: string, error: boolean) => void }): Log {
  const write = options.write ?? ((line: string, error: boolean) => (error ? process.stderr : process.stdout).write(`${line}\n`));
  const clean = (text: string) => redact(text, [...options.secrets]);
  const emit = (level: "info" | "error", message: string, fields: LogFields = {}) => {
    /* Each value is redacted before it is serialized: JSON escaping could hide a secret from the match. */
    const defined = Object.fromEntries(
      Object.entries(fields)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, typeof v === "string" ? clean(v) : v]),
    );
    const text = clean(message);
    if (options.format === "text") {
      const extra = Object.entries(defined).map(([k, v]) => `${k}=${String(v)}`).join(" ");
      write(clean(`[threadline] ${text}${extra === "" ? "" : ` ${extra}`}`), level === "error");
      return;
    }
    write(clean(JSON.stringify({ time: new Date().toISOString(), level, service: options.service, msg: text, ...defined })), level === "error");
  };
  return { info: (message, fields) => emit("info", message, fields), error: (message, fields) => emit("error", message, fields) };
}
