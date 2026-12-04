/**
 * Version of the API contract (semver), as the OpenAPI document publishes it (ADR 0026). A change
 * that can break a client bumps the major; an additive one, the minor. `pnpm openapi:check` (part
 * of `pnpm verify`) fails when a breaking change keeps the major of the last published version.
 */
export const CONTRACT_VERSION = "1.10.0";
