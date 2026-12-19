# Security Policy

## Supported Versions

Only the latest release receives security fixes. Satset Notetaking ships continuously: fixes land on the `main` branch and are deployed to [satset.belajarcarabelajar.com](https://satset.belajarcarabelajar.com) as soon as they are ready. Self-hosted copies should track `main`.

| Version | Supported |
| ------- | --------- |
| latest release on `main` | :white_check_mark: |
| older releases | :x: |

## Reporting a Vulnerability

**Please do not open a public GitHub issue, discussion, or pull request for a security vulnerability.**

1. **Preferred:** use GitHub private vulnerability reporting: [open a private report](https://github.com/belajarcarabelajar/satset/security/advisories/new). Only the maintainers can see it.
2. **If you cannot use GitHub:** email [iwan@belajarcarabelajar.com](mailto:iwan@belajarcarabelajar.com?subject=%5BSECURITY%20REPORT%5D%20Satset%20Notetaking) with `[SECURITY REPORT]` in the subject.

Please include:

1. A clear description of the vulnerability and its impact.
2. Steps to reproduce or a proof of concept.
3. The affected component, commit, or URL.
4. Any suggested mitigation (optional).

### Response Timeline

| Stage | Target |
| ----- | ------ |
| Acknowledgment | Within 48 hours |
| Triage and severity assessment | Within 1 week |
| Fix deployed to the hosted service | As soon as the patch is ready; you will be notified |

Accepted reports are credited in the release notes unless you prefer to stay anonymous. If a report is declined or out of scope, you will get the reason.

## Security Architecture

The hosted service runs on Cloudflare Pages: the web app is static, the API is Cloudflare Pages Functions (`functions/`), and data lives in Cloudflare D1 (SQLite).

- **Client-side encryption:** note titles and bodies are encrypted in the browser with AES-GCM 256-bit under a per-user data key. That key is wrapped by a key derived from a separate encryption passphrase (PBKDF2-SHA256, 600,000 iterations) or from a recovery key. The server stores only ciphertext and the wrapped key.
- **Policy gateway:** every database request goes through `/api/db`, which checks it against a per-table policy (`server/policy/`) before building SQL. Tables without a policy are denied.
- **Session authentication:** the Pages Functions issue and verify HMAC-signed JWTs (`JWT_SECRET`); there is no fallback secret.
- **API key hashing:** user API keys are hashed with SHA-256 before they are stored; the plaintext is shown once and never kept.
- **API key scopes:** each key is either an agent key (scope `inbox`, write-only to the sealed agent inbox) or a read key (scope `notes:read`, for the Obsidian plugin), fixed at creation. A read key returns only note ciphertext and the passphrase-wrapped data key, never the recovery-key wrapping; see [docs/AGENT_API.md](docs/AGENT_API.md#read-keys-and-the-sync-api).

Known limits (labels, pin state, and timestamps are not encrypted; AI features send note content to the AI provider) are listed on the [Security page](https://satset.belajarcarabelajar.com/security) and in the README.

## Scope

In scope:

- The web application at `satset.belajarcarabelajar.com`
- The Pages Functions API (`functions/`) and server code (`server/`)
- Client-side encryption (`apps/web/src/lib/e2ee/`)
- Authentication, sessions, and API key handling
- Leaks of secrets or personal data in this repository

Out of scope:

- Denial-of-service attacks
- Social engineering of maintainers or users
- Issues in third-party dependencies that are already tracked upstream
- Theoretical issues without a working proof of concept

## Responsible Disclosure

We ask that you give us reasonable time to fix an issue before you disclose it, that you avoid accessing, changing, or deleting data that is not yours, and that you act in good faith. We will not take legal action against researchers who follow this policy.
