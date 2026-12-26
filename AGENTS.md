# AGENTS.md

## Scope

- This repository is a read-only KASB standards product, not a generic
  Markdown guide.
- The approved target follows the `../ytm` Rust/Node boundary: one public Rust
  SDK owns KASB HTTP and domain behavior; a narrow asynchronous Node-API binding
  supports the Node SDK, while a separate Rust `clap` crate owns the CLI.
- The npm `kasb` entrypoint is only a platform resolver and process launcher for
  the packaged Rust CLI binary. It must not become a second CLI implementation.
- [MIGRATION.md](MIGRATION.md) records the completed rewrite decision.
- The Pi adapter is retired and must not be replaced
  by MCP or another host adapter without a product decision.

Use [the development commands](README.md#development-commands) for
affected checks and [the contributor guide](README.md#contributor-guide)
before changing provider assumptions, public semantics, packaging or
release behavior. Keep commands aligned with `package.json` and Cargo.

## Working Rules

- Keep each durable concern in one canonical document and link to it instead of
  repeating it.
- Keep `crates/kasb` public and independent of Node-API types.
- Keep KASB URLs, headers, transport policy, source decoding, normalization,
  and domain failures in Rust.
- Keep the Node binding project-owned, asynchronous, cancellation-aware, and
  free of raw dependency or panic details.
- Keep the Node SDK/toolset wire-ignorant; it owns JavaScript ergonomics and
  network-free discovery/validation only.
- Keep CLI parsing, help, presentation, stdout/stderr, and exit behavior in the
  Rust `clap` crate. The npm launcher only forwards the process contract.
- Public JSON uses camelCase fields; CLI flags use kebab-case.
- Preserve source-native identifiers internally unless the v1 spec promotes
  them into the public contract.
- Mark provider claims as observed, inferred, or unverified when the distinction
  affects behavior.
- Keep fixtures and expected results independent from the implementation and
  retain adversarial controls proving that the judge detects wrong behavior.
- Do not claim an npm native target until native build and clean packed-consumer
  tests pass for it.
- Keep live checks separate from deterministic merge validation.
- Send live KASB requests only through the paced SDK or at its default
  interval or slower; never disable pacing against the real origin.
- Preserve [verifiable citations](skills/kasb/SKILL.md#report-the-result).
  Use returned identifiers for browser links and disclose any missing
  evidence, truncation or uncertainty.
- Do not publish packages, create release tags, or mutate KASB external state
  without explicit authorization.
