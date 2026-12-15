# Long Tail security and eligibility review

Review date · 14 Dec 2026 UTC. Local worktree based on `44cae6b`. The scan used read-only Git and public HTTP. Local env files were excluded from the worktree scan. No candidate credential was used or authenticated.

## Secret scanning

| Scope | Method | Classification |
| --- | --- | --- |
| Public repository | Fresh mirror of all exposed branch refs. Gitleaks 8.30.1 with complete history, merge traversal, reflogs and 100% redaction. | 18 rule matches. Fifteen matches in transaction or custody fixtures were public account keys or token-account addresses. Two were test redaction inputs. One crossed adjacent variable names in the VM example. |
| Local history and branches | Gitleaks on all reachable refs and local reflogs. Full fsck also looked for dangling commits. Provider-specific rules checked CoinGecko key shape and Helius UUIDs in credential contexts. | The same 18 generic matches and zero provider-specific hits. No dangling commits were found. |
| Working tree, bundles, docs and fixtures | Snapshotted tracked and non-ignored files, including both copies of the compiled proof manifest. Gitleaks scanned the disposable tree with redacted output and decoding enabled. | Twelve initial generic hits. Fixture hits were onchain identifiers or recording provenance, two were test inputs, and two were source SHA-256 hashes. |
| Public bundles and PDF text | Scanned the JavaScript served by production and text extracted from the archived guide and the public case PDF. | Provider credentials were not identified. |

**Corrected triage.** The initial Helius alert at `api/deploy/vm/.env.example:16–17` in `3fd9bb4` was a false positive. The assignment is empty. The next line defines a noncredential CoinGecko enable flag. There is no exposed Helius value at that location. A confirmed incident would require the credential owner to rotate the value, inspect provider usage, assess removal from affected refs and existing copies, and inform the event organizer. The scan did not establish such an incident.

## Packaging and access

- The only tracked environment files, including historical filenames, are the API and VM `.env.example` templates. Git ignores runtime env variants. The Dockerfile-specific root-context allowlist excludes env files, tests and recorded live fixtures. Private provider configuration enters the running service via env variables. The Pro key is assigned to an HTTP header in the server client.
- Local DB/Redis example credentials address Docker development services. Solana addresses, signatures, JSON content digests and browser analytics IDs are not provider authentication secrets. Tests use explicit fake values.
- This review covers available Git refs, blobs, artifacts and observed public HTTP. It gives no assurance about past deleted remote refs, unknown forks, the provider account or out-of-repository infrastructure.

## Eligibility and provider terms

The tracked November baseline already contains the case engine. The separate December feature is creator market history with the launchpad study, recorded in commits `35a56ed` and `3fd9bb4`. The 9 Dec proof package demonstrates those additions. The public repo, real application and the Solana integration are independently checkable. Team account eligibility and entry in only this track require the submitter's attestation. The official listing treats leaked keys and fabricated results as disqualifying. [Track eligibility](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/) · [Builder Kit](https://faint-thicket-5vqq.here.now/)

The repository's test fixture `api/src/live/fixtures/coingecko-launch-markets.json` retains a small historical recording of CoinGecko responses for offline replay. It contains inputs and no API key. Live cache policy and the archived fixture are separate. Sections 4 and 6 of CoinGecko's terms govern plan permissions and retention. The account owner should confirm that the hackathon grant covers continued public retention of the fixture and derived snapshots, or agree an alternate verification approach with CoinGecko before publishing the judge package. This audit establishes the fixture's provenance and identifies the terms question. [CoinGecko API Terms](https://www.coingecko.com/en/api_terms)
