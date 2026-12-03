# Govt Job Autofill (Chrome Extension)

A local-first Manifest V3 Chrome extension for managing multiple encrypted application profiles and reviewing autofill matches on standard HTML forms.

## Privacy and security model

- No backend, analytics, telemetry, remote scripts, or network requests are implemented.
- The complete vault is encrypted with AES-256-GCM using a key derived from the master password via PBKDF2-HMAC-SHA-256 (600,000 iterations).
- Only the encrypted vault is stored in IndexedDB.
- The master password and decrypted profile data exist in popup memory while unlocked. Lock the vault when finished.
- Backups contain encrypted ciphertext and can only be imported with the same master password.
- Autofill is user-triggered and does not submit forms.
- The extension requests only `activeTab` and `scripting`, and injects its packaged content script only after the user clicks Autofill.

## Requirements

- Node.js 20+
- npm
- Google Chrome 111+

## Build

```bash
npm install
npm run typecheck
npm run build
```

The build command automatically copies `manifest.json` into `dist/`. Vite compiles the TypeScript popup entry into a JavaScript bundle and rewrites the generated `dist/popup.html` to load that bundle.

**Important:** Load only the generated `dist` folder in Chrome. Do not load the repository root or copy the source `popup.html` over `dist/popup.html`. The source HTML references TypeScript for Vite development; the build script rewrites the packaged HTML to load the compiled JavaScript bundle.

1. Open `chrome://extensions`.
2. Remove the previously loaded development/root-folder copy if present.
3. Enable Developer mode → **Load unpacked**.
4. Select the project's `dist` folder (not the repository root).
5. After future builds, click the extension's Reload button.

## Profile JSON format

See `src/shared/sample-profile.json`. Profile IDs are numeric strings, unique within the vault. Nested address objects are supported. Education is stored in the profile model; this initial generic matcher does not yet auto-repeat educational rows.

## Current limitations — do not market as fully production-ready yet

This is a functional foundation, not a certified or fully validated production release.

- Generic field matching is deliberately conservative and will miss many portal-specific fields.
- Education/experience repeatable rows, Bangla-specific field aliases, district/board option normalization, photo/signature upload, and portal adapters need implementation and testing.
- The guided profile editor covers personal information, addresses, education, and employment; portal-specific field layouts still need adapters and real-world validation.
- Browser popup closure clears the in-memory password/data when the popup context is destroyed, but JavaScript memory cannot be guaranteed to be physically zeroized.
- Browser/device malware, malicious extensions, compromised pages, and unlocked-session attacks remain risks.
- The code requires security review, accessibility review, automated tests, and Chrome Web Store policy review before public release.

## Recommended release gates

1. Add unit tests for crypto, schema validation, matching, and import/export.
2. Add portal adapters with explicit selectors and test fixtures for each supported recruitment portal.
3. Expand the guided profile schema and field-level preview/confirmation with portal-specific fixtures.
4. Add an inactivity lock and explicit lock-on-close/session lifecycle checks.
5. Add robust file-upload UX using user-initiated file selection; never bypass browser file-input security.
6. Add a privacy policy and accurate Chrome Web Store disclosures.
7. Run dependency audit, static analysis, CSP review, and manual penetration testing.

## Phase 2 implementation

- Guided personal and address forms, including present/permanent address copying.
- Repeatable education and employment entries.
- Autofill preview with confidence score, existing-value detection, and explicit per-field selection.
- Application only targets fields discovered during preview, skips fields that already contain values, and never submits the form.
- Generic Bangla/English aliases and array-based education/employment matching are initial heuristics, not a guarantee of compatibility with every recruitment portal.
- GitHub Actions runs TypeScript checks and a production build on pushes and pull requests.

## Important

Do not use real NID, passwords, or other sensitive personal information until the extension has passed independent security review. Use dummy data while testing.
