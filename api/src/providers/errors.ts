/** How a provider call ended when it did not return data. */
/** `budget`: not sent, because the case build spent its credit budget (ADR 0018). */
export type ProviderFailure = "timeout" | "rate_limited" | "http" | "network" | "rpc" | "invalid" | "budget";

/**
 * A provider call that failed after its retries. The message names the provider and the endpoint,
 * never the URL: URLs carry API keys (`?api-key=`), and this message reaches logs and gaps.
 */
export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly endpoint: string,
    readonly failure: ProviderFailure,
    readonly detail: string,
    readonly status?: number,
  ) {
    super(`${provider} ${endpoint}: ${failure}${status === undefined ? "" : ` (HTTP ${status})`}: ${detail}`);
  }

  /** Whether trying again can help: timeouts, rate limits, network errors and 5xx. */
  get retryable(): boolean {
    return (
      this.failure === "timeout" ||
      this.failure === "rate_limited" ||
      this.failure === "network" ||
      (this.failure === "http" && this.status !== undefined && this.status >= 500)
    );
  }
}

/** Removes every secret from a text before it is logged or stored. */
export function redact(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) if (secret.length >= 8) out = out.replaceAll(secret, "<redacted>");
  return out.replace(/([?&](?:api-key|apikey|key|token)=)[^&\s"']+/gi, "$1<redacted>");
}
