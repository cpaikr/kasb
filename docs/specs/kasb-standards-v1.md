# KASB Standards v1 Spec

## 1. Identity

- `name`: `kasb-standards`
- `owner`: repo-local spec
- `status`: implemented semantic contract
- `domain`: Korean accounting standards access
- `users`: LLM agents, agent developers, researchers, and humans using an SDK or the CLI

## 2. Problem

Agents need deterministic access to KASB standards content without replaying browser flows or inferring citations from HTML.

Generic browsing is insufficient because:

- the useful source surface is an underlying JSON API, not the browser route structure
- section and paragraph retrieval depend on source-specific identifiers
- route-facing `titleDocumentId` and retrieval-facing `indexDocumentId` differ
- citations need stable standard, section, and paragraph references

## 3. Capability Boundary

This product provides the seven v1 operations through a public Rust SDK, a Rust
`clap` CLI over that SDK, and a Rust-backed Node SDK/toolset. Rust owns the KASB
transport and capability implementation; Node projects the same semantic
results through an asynchronous Node-API boundary. The npm executable only
launches the packaged Rust CLI. No TypeScript conformer or JavaScript CLI
implementation remains.

This document owns public semantic behavior.
`contracts/kasb/openapi.yaml` owns supported HTTP wire facts, while
`docs/research/kasb-standard-source-map.md` records dated provider evidence.

In scope:

- standard search
- standard structure lookup
- section retrieval
- exact paragraph retrieval
- inclusive paragraph-range retrieval across indexed sections
- Q&A search
- Q&A document retrieval
- stable references and source metadata
- a public Rust SDK implementing the v1 operations
- Rust CLI commands for the v1 operations
- a narrow asynchronous Node-API binding over the Rust SDK
- a Node SDK and npm toolset export for operation discovery, validation,
  execution, and error serialization
- an npm launcher for installing and running the Rust CLI
- language-neutral fixtures and public-surface conformance cases

Out of scope:

- browser automation as the primary access path
- legal or accounting interpretation
- mutation, login, or account features
- route-id support via `titleDocumentId`
- broad multi-source abstraction
- database persistence or background ingestion
- Pi, MCP, or another host-specific adapter
- a second CLI behavior implementation in JavaScript
- a second TypeScript KASB transport or capability conformer

## 4. Domain Model

### Primary Entities

- `Standard`
  Public standard-level record keyed by `stdNum`.
- `Section`
  Structural node keyed by `stdNum + indexDocumentId`.
- `Paragraph`
  Exact paragraph keyed by `stdNum + paraNum`.

### Stable Identifiers

- `stdNum`
  Public standard identifier. Example: `1116`.
- `indexDocumentId`
  Public v1 section retrieval identifier. Example: `ZB2hJW`.
- `paraNum`
  Public paragraph identifier within one standard. Examples: `23`, `한2.1`, `B3`, `BC240A`.
- `docNumber`
  Public Q&A document identifier. Example: `SSI-35629`.

### Derived Or Internal Identifiers

- `uniqueKey`
  Opaque source paragraph key, usually `{stdNum}-{paraNum}` but sometimes carrying an extra source suffix such as `1118-132-133`. Return it when available, but do not require it as input or use it to verify paragraph identity.
- `titleDocumentId`
  Browser-route-facing id. Keep it internal in v1.
- `bigSeq`, `midSeq`, `smallSeq`, `littleSeq`
  UI ordering fields. Do not expose them as public ids.

### Reference Model

- standard reference: `{ stdNum }`
- section reference: `{ stdNum, indexDocumentId }`
- paragraph reference: `{ stdNum, paraNum }`

Returned references should also include:

- `uniqueKey` when available
- required parent `indexDocumentId` for paragraph results, normalized from the upstream paragraph `documentId`
- source API URL
- section title and `ref` when available

### v1 Rules

- accept `indexDocumentId` directly for section retrieval
- accept `stdNum + paraNum` directly for exact paragraph retrieval
- do not accept `titleDocumentId` as a public input
- treat `stdNum + paraNum` as the canonical citation key
- return API URLs as the guaranteed source URL; user-facing route URLs are optional later CLI metadata only if they can be derived safely

## 5. Contract Conventions

### Naming

- Operation ids and CLI commands use kebab-case.
- JSON request fields use camelCase.
- CLI flags use kebab-case.

Examples:

| Operation | JSON field | CLI flag |
|---|---|---|
| `search-standards` | `keyword` | `--keyword` |
| `search-standards` | `sort` | `--sort` |
| `get-standard-structure` | `stdNum` | `--std-num` |
| `get-section` | `indexDocumentId` | `--index-document-id` |
| `get-section` | `ref` | `--ref` |
| `get-paragraph` | `paraNum` | `--para-num` |
| `get-paragraph-range` | `from`, `to` | `--from`, `--to` |
| `search-qna` | `keyword` | `--keyword` |
| `search-qna` | `rows` | `--rows`, `--limit` alias |
| `search-qna` | `sortDate` | `--sort-date` |
| `search-qna` | `from`, `to` | `--from`, `--to` |
| `get-qna` | `docNumber` | `--doc-number` |

### Success Envelope

Each operation returns a success envelope with:

- `result`: operation-specific payload
- `metadata`: source endpoint, timing, routine content-format notes, and completeness flags
- `references`: citeable identifiers and source URLs surfaced at the operation level
- `warnings`: non-fatal partial retrieval, normalization uncertainty, source drift hints, ambiguity, empty sections, truncation, or fallback use

The success schema does not contain an `error` field.

### Typed Failures

Failures are separate typed values or thrown capability failures. A public failure should include:

- `code`
- `message`
- `retryable`
- `parameter` when one input caused the failure
- `sourceUrl` when the source was contacted

Neutral toolset validation failures use recoverable `missing_parameter`, `invalid_parameter`, `unknown_parameter`, or `invalid_request` codes and include command-help recovery metadata when possible. Execution errors are serialized with `name`, `message`, and known structured failure fields.

CLI failure envelopes may also include transport-local recovery fields:

- `cliOption` when validation can identify the exact CLI flag used, including aliases such as `--limit`
- `nextAction` when a safe, concrete follow-up command can help the caller recover

Allowed public failure codes:

- `invalid_input`
- `not_found`
- `source_unavailable`
- `rate_limited`
- `source_changed`
- `partial_retrieval`
- `internal_failure`

`rate_limited` means KASB answered HTTP 429. It is `retryable: true`, but only
as a new, paced request; see [request pacing](#request-pacing). Every operation
that contacts the source can return it.

Caller cancellation is execution control, not a public capability failure code.
Each public projection must expose it distinctly from timeout or source failure;
transport adapters may serialize a transport-local `aborted` error. A request timeout is
`source_unavailable` with `retryable: true` and the attempted `sourceUrl`.

### Public-surface conformance

Committed cases under `conformance/` compare the serialized capability
boundary. The judge treats object key order as insignificant while preserving
array order and distinguishing missing fields, `null`, strings, numbers,
booleans, and collections. It canonicalizes only `metadata.fetchedAt`; source
URLs, warnings, content normalization, identifiers, and failure fields remain
exact. Controlled wrong-value, wrong-failure, and serialization-type outcomes
must be rejected on every baseline run.

### Output Modes

The first implementation supports structured CLI output by default. High-volume CLI commands (`get-standard-structure`, `get-section`, `search-qna`, and `get-qna`) also accept `--output summary|structured|raw` without changing the shared capability contracts or the JSON CLI operation-output rule.

Every CLI operation output mode still emits a JSON envelope:

- `structured`: schema-first `result` payload for downstream use
- `summary`: concise JSON `result` projection over the structured result; operation-level `metadata`, `references`, and `warnings` are preserved
- `raw`: the richest available structured envelope, including preserved source HTML fields already normalized into the public result shape

## 6. Operations

### `search-standards`

- `purpose`
  Find standards relevant to a keyword before deeper retrieval.
- `inputs`
  `keyword`, optional `limit`, optional `sort` (`relevance`, `match-count`, `std-num`, `title`; default `relevance`)
- `output`
  Matching standards with `stdNum`, match counts, best-effort `standardTitle` / `standardKind` (from the release-versioned title table, with live structure lookup only for standards it does not know), source references, per-standard transport-neutral `nextActions` for the normal structure lookup follow-up, and broader `suggestedKeywords`.
- `warnings`
  `truncated_results`, `source_metadata_incomplete`
- `failure cases`
  `invalid_input`, `source_unavailable`, `rate_limited`, `source_changed`
- `safety class`
  read-only

Implementation notes:

- Map public `keyword` to the source parameter named by the
  [`searchStandardsSource` OpenAPI operation](../../contracts/kasb/openapi.yaml).
- Do not hide the source's match-count behavior; expose enough metadata to explain ranking or truncation.
- Include a `nextActions.getStandardStructure` action for each result so agent tools can call the follow-up operation without translating API URLs; CLI transport may render that action as `kasb get-standard-structure --std-num ... --output summary`.
- Default search UX should use relevance ranking rather than source order
  because provider evidence shows that source order is not match-count order.

### `get-standard-structure`

- `purpose`
  Return the searchable section tree for one standard and surface `indexDocumentId` values.
- `inputs`
  `stdNum`, optional `keyword`
- `output`
  Section nodes with `indexDocumentId`, `title`, `ref`, `level`, `documentType`, and `parentDocumentIds`.
- `warnings`
  `search_filtered_structure`, `source_metadata_incomplete`
- `failure cases`
  `invalid_input`, `not_found`, `source_unavailable`, `rate_limited`, `source_changed`
- `safety class`
  read-only

Implementation notes:

- Use the OpenAPI `getStandardIndexesSource` operation without search and
  `searchStandardIndexesSource` when `keyword` is supplied.
- Map optional public `keyword` to the source parameter named by OpenAPI.
- Do not expose browser-route title ids as public section ids.

### `get-section`

- `purpose`
  Fetch one section by the retrieval id the source actually uses for content lookup.
- `inputs`
  `stdNum`, either `indexDocumentId` or `ref`, optional `keyword`
- `output`
  Section metadata plus ordered title/paragraph clauses. Title clauses may include source title text. Ref-based lookups return the resolved `indexDocumentId` in references and section metadata. When the structure index can be checked, section output and references also include best-effort `standardTitle`, `standardKind`, and resolved `ref` context.
- `warnings`
  `ambiguous_ref_resolved`, `empty_section`, `partial_clause_normalization`
- `failure cases`
  `invalid_input`, `not_found`, `source_unavailable`, `rate_limited`, `source_changed`, `partial_retrieval`
- `safety class`
  read-only

Implementation notes:

- Use the OpenAPI `getSectionSource` operation.
- For `ref` input, resolve the ref through `getStandardIndexesSource` first,
  then fetch the resolved section id.
- If multiple structure nodes share a ref, choose the most specific deepest node and return `ambiguous_ref_resolved`.
- Map optional public `keyword` to source parameter `searchWord`.
- Include the source `searchWord` parameter only when requested.
- If the section response is empty and the requested id is not present in the standard structure, surface a typed failure instead of silently treating the response as a valid empty section.
- Treat route-facing `titleDocumentId` values as invalid public input unless a later spec adds an explicit mapping operation.
- Record routine `paraContent` HTML preservation in `metadata.content`, not as a warning.

### `get-paragraph`

- `purpose`
  Fetch one exact paragraph by stable paragraph reference.
- `inputs`
  `stdNum`, `paraNum`
- `output`
  One paragraph record with `paraNum`, `uniqueKey`, `fullContent`, `paraContent`, parent `indexDocumentId`, and best-effort containing-standard/section context (`standardTitle`, `standardKind`, `sectionTitle`, `sectionRef`) when the structure index can be checked.
- `warnings`
  `paragraph_metadata_incomplete`
- `failure cases`
  `invalid_input`, `not_found`, `source_unavailable`, `rate_limited`, `source_changed`
- `safety class`
  read-only

Implementation notes:

- Start with `getParagraphSource`. An empty result is `not_found`. For the
  [observed sequence variant](../research/kasb-standard-source-map.md#example-evidence),
  resolve the complete record through the read-only bookmark lookup as specified
  by the [adapter profile](../../contracts/kasb/source-adapter-profile.md#cardinality-and-partial-data).
  Both `references.paragraphUrl` and `metadata.source.endpoint` identify the
  response that supplied the complete paragraph.
- Treat more than one returned paragraph row as `source_changed`; an exact lookup must not silently choose one row.
- Missing `documentId`, `fullContent`, or other required fields on a complete row are `source_changed`. Never synthesize them from optional fields.
- Direct paragraph lookup should not require the caller to know the section id.
- Reject paragraph ranges such as `22~30` as `invalid_input` and direct callers to `get-section --ref`; `get-paragraph-range` covers ranges that span indexed sections.
- Record routine `paraContent` HTML preservation in `metadata.content`, not as a warning.

### `get-paragraph-range`

- `purpose`
  Fetch an inclusive paragraph range that may span several indexed sections, without the caller resolving section boundaries.
- `inputs`
  `stdNum`, `from`, `to`, each boundary an exact paragraph number
- `output`
  `result.sections` lists the fetched sections (`indexDocumentId`, `title`, optional `ref`, `level`, `sectionUrl`) in structure order; fetching stops once the range is complete. `result.clauses` holds the clauses from paragraph `from` through paragraph `to`, inclusive, in source order, using the `get-section` clause shape with each paragraph once. References carry `stdNum`, `from`, `to`, `indexDocumentIds`, `structureUrl`, and best-effort `standardTitle`/`standardKind`. `metadata.source.endpoint` is the structure URL, which defines the range resolution.
- `warnings`
  `partial_clause_normalization`, `source_metadata_incomplete`
- `failure cases`
  `invalid_input`, `not_found`, `source_unavailable`, `rate_limited`, `source_changed`
- `safety class`
  read-only

Implementation notes:

- Order comes from the source, never from parsing paragraph numbers. Resolve each boundary's parent section as in `get-paragraph`. Use `getStandardIndexesSource` to order the sections from the `from` parent through the `to` parent and fetch each with `getSectionSource`.
- Slice the concatenated clauses from the first `from` paragraph through the first following `to` paragraph, and stop fetching once both are present. Ancestor sections repeat their children's paragraphs ([observed](../research/kasb-standard-source-map.md#example-evidence)), so keep each `paraNum` once and each title once per section.
- When the structure index dropped rows it could not normalize, a section inside the range may be missing: return `source_metadata_incomplete` and `partial` completeness.
- Both boundaries must share a paragraph namespace: the non-digit prefix before the first digit (body, `B`, `BC`, `IE`, ...). A leading `한` marks a Korean-added body paragraph and does not start a namespace. A mismatch is `invalid_input` on `to` before any request.
- When `to` comes before `from` in source order, fail with `invalid_input` on `to`.
- Combine at most 20 sections, counted from the `from` parent through the `to` parent in the structure, since each is a separate paced request; a wider range is `invalid_input` on `to` before any section is fetched.
- A missing boundary paragraph is `not_found`. A boundary section absent from the structure, or section content that lacks a boundary its exact lookup placed there, is `source_changed`.

### `search-qna`

- `purpose`
  Find KASB Q&A and interpretation material relevant to a keyword.
- `inputs`
  `keyword`, optional `page`, optional `rows`, optional source-facing numeric `types` CSV, optional `sortDate` (`asc` or `desc`), optional inclusive `from`/`to` publish-date bounds in `YYYY-MM-DD` form. The CLI also accepts `--limit` as an alias for `rows`.
- `output`
  Matching Q&A records with `docNumber`, source type, observed type label, title, compact snippet, tags, source links, source `publishDate` when available, per-type counts, type-label lookup metadata, pagination metadata (`totalCount`, `totalPages`, `hasNextPage`, `paginationStatus`), and zero-result `suggestedKeywords` for broader or spacing-normalized follow-up searches.
- `warnings`
  `source_metadata_incomplete`
- `failure cases`
  `invalid_input`, `source_unavailable`, `rate_limited`, `source_changed`
- `safety class`
  read-only

Implementation notes:

- Use the OpenAPI `searchQnaSource` operation.
- Default observed public `types` to `11,12,13,14,15,24,25`.
- The observed source endpoint does not accept date sort/filter parameters; `sortDate`, `from`, and `to` are applied client-side to source `publishDate` across a bounded Q&A search window. When the bounded scan cannot cover all matching source rows, return partial metadata and a warning.
- Treat `types` as an explicit v1 exception to the usual semantic-field rule; keep type numbers source-facing until a later spec promotes semantic type names.
- Return observed labels for known public type ids to make source-facing numbers scannable; labels are descriptive metadata, not accepted semantic inputs.
- Reject malformed non-numeric `types` CSV values as `invalid_input`; normalize spaces around comma-separated numeric ids.
- Record routine highlight HTML-to-text normalization in `metadata.content`, not as a warning.

### `get-qna`

- `purpose`
  Fetch one Q&A document by stable source document number.
- `inputs`
  `docNumber`, optional `keyword`
- `output`
  One Q&A record with `docNumber`, source type, observed type label, title, full plain content, optional HTML content, related standards HTML, tags, adjacent document numbers, and source links.
- `warnings`
  `source_metadata_incomplete`
- `failure cases`
  `invalid_input`, `not_found`, `source_unavailable`, `rate_limited`, `source_changed`
- `safety class`
  read-only

Implementation notes:

- Use the OpenAPI `getQnaSource` operation.
- Include source `searchWord` only when optional `keyword` is supplied.
- Treat `contentHtml` and related-standards fragments as source HTML; preserve them rather than inventing lossy citations.
- Reject numeric-only `docNumber` values as `invalid_input` and direct callers to recover the full identifier through `search-qna`.
- Record routine HTML preservation in `metadata.content`, not as a warning.

## 7. CLI Transport

The Rust `clap` CLI is the human/debuggable process surface. It depends on the
public Rust SDK. The Node SDK/toolset exposes the same operation ids without CLI
flags. The npm `kasb` JavaScript entrypoint only selects and launches the
matching packaged Rust binary; it does not parse commands or render results.

The CLI should:

- expose one command per v1 operation
- accept kebab-case flags
- emit JSON for operation success and failure output; help may remain human-readable
- write success envelopes to `stdout` with exit code `0`
- write failure envelopes to `stdout` with a nonzero exit code
- do not mix human-readable diagnostics into operation output; any diagnostic mode must stay parseable, such as JSON lines on `stderr` or a separate diagnostic file
- the CLI-local `upgrade` command is the one exception: it may write human-readable stage lines to `stderr` only while `stderr` is an interactive terminal, leaving `stdout` unchanged
- keep help text, examples, and output presentation outside capability contracts
- make `kasb help <command>` and `<command> --help` both exit successfully without JSON failure envelopes

Successful CLI content responses may add an optional top-level
`advisories.versionCheck` beside the primary envelope fields. This additive
CLI-local version-evidence extension does not change SDK envelopes or provider
warnings. An explicit `version-check` command reports the same object at
`result.versionCheck` with CLI-local metadata. The
[CLI contract](../../crates/kasb-cli/README.md) owns its schema and runtime
policy. The seven-operation semantic judge opts out explicitly and remains exact;
a separate advisory judge validates the extension.

Success envelope shape without an advisory:

```json
{
  "result": {},
  "metadata": {},
  "references": {},
  "warnings": []
}
```

Failure envelope shape:

```json
{
  "failure": {
    "code": "invalid_input",
    "message": "Exactly one of required options \"--index-document-id\" or \"--ref\" is required. \"--index-document-id\" comes from get-standard-structure results; browser-route titleDocumentId cannot be used.",
    "retryable": false,
    "parameter": "indexDocumentId",
    "nextAction": {
      "operation": "get-standard-structure",
      "input": { "stdNum": "1019" },
      "command": "kasb get-standard-structure --std-num 1019 --output summary",
      "reason": "get-section requires indexDocumentId or ref. get-standard-structure returns candidate sections and indexDocumentId/ref values for the standard."
    }
  },
  "metadata": {
    "cliTransportVersion": "1",
    "operation": "get-section"
  },
  "warnings": []
}
```

## 8. Source Adapter Rules

The Rust KASB source adapter owns:

- source URL construction
- private decoding models that implement the OpenAPI-owned source response
  schemas
- fetch and timeout behavior
- source-level error detection
- normalization from KASB payloads into provider-facing results

Public capability and Node modules must not expose raw KASB response types. The
Rust source adapter may know both public requests and internal source shapes at
the mapping boundary.

## 9. Safety Model

- read-only only
- no auth required in current evidence
- no automatic source replay; transient upstream failures are marked
  `retryable: true` so callers can choose a retry policy
- every source request is paced; see [request pacing](#request-pacing)
- source-shape drift becomes `source_changed`
- invalid or stale ids become `not_found` or `invalid_input` depending on whether the input shape was valid
- log request inputs, source endpoint, and identifier classification decisions when diagnostics are enabled

### Request pacing

Every KASB request waits a minimum interval that is shared by all local
processes using the same pacing state, whether they are the Rust SDK, the Node
SDK, or the CLI. The interval is a project decision, not a provider limit; the
[source map](../research/kasb-standard-source-map.md#request-pacing) owns the
evidence and the mechanism.

- Default: 500 milliseconds before each request.
- Precedence: an explicit SDK option or CLI flag, then
  `KASB_REQUEST_INTERVAL_MS`, then the default.
- Accepted values are integers from 1 through 60000. Anything else is
  `invalid_input` naming the setting; it never falls back to the default.
- The CLI flag, the Node option, and the environment variable cannot disable
  pacing, because those surfaces always reach KASB. Only the Rust SDK's
  explicit option accepts zero, for custom transports and local test origins.
- When concurrent callers use different intervals, the larger one applies.
- `KASB_STATE_DIR` (absolute) relocates the shared state. Unreadable,
  unlockable, or damaged state is `internal_failure` with a fixed message that
  carries no operating-system detail; requests are never sent unpaced. A lock that another process holds for five minutes is a retryable
  `internal_failure`.
- After `rate_limited`, the shared cooldown honors `Retry-After` in seconds,
  capped at 60 seconds, or 10 seconds when KASB sends no usable value. That
  back-off expires with elapsed time; a caller's own interval always applies.
- Pacing is local to one state directory. It does not coordinate hosts that
  share a network address.

## 10. Evaluation Plan

Target deterministic scenarios:

- search `리스` and retrieve standard `1116`
- list section nodes for `1116` and surface `ZB2hJW`
- fetch section `1116 / ZB2hJW` and return paragraphs `1` and `2`
- fetch paragraphs `1116 / 23`, `1116 / 한2.1`, `1116 / B3`, and `1116 / BC240A`
- reject or fail cleanly for route-facing `titleDocumentId` inputs when they do not resolve to section content

Success criteria:

- identifiers accepted by the contract match the identifiers needed by the live source
- every paragraph result is citeable by `stdNum + paraNum`
- every section result includes enough metadata to continue traversal or cite the source
- upstream id mismatches become typed failures or documented constraints, not silent ambiguity
- CLI output is one parseable JSON envelope on success and one parseable JSON failure envelope on failure

## 11. Open Questions

No blocking contract questions remain for v1.

Likely later extensions:

- best-effort user-facing route URLs
- richer standard metadata
- reference following between cited standards and paragraphs
- interpretation-material capabilities if source evidence supports them
