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
    /** A `budget` refusal: the build's budget (`build`) or the day's cap for every case (`day`, C29). */
    readonly scope?: "build" | "day",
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

/**
 * A request refused because today's credit cap (DAILY_CREDIT_CAP) is spent: not a passing failure.
 * Nothing read today can be read until 00:00 UTC; the caller says so instead of "try again" (C29).
 */
export const isDayCapRefusal = (error: unknown): error is ProviderError =>
  error instanceof ProviderError && error.failure === "budget" && error.scope === "day";

/** Removes every secret from a text before it is logged or stored. */
export function redact(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) if (secret.length >= 8) out = out.replaceAll(secret, "<redacted>");
  return out.replace(/([?&](?:api-key|apikey|key|token)=)[^&\s"']+/gi, "$1<redacted>");
}
