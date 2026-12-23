# KASB Standards Source Map

Captured on 2026-03-31. Q&A endpoint notes refreshed on 2026-05-21.

Status: observed provider evidence, not a wire, public, or architecture
contract. Supported HTTP wire facts are promoted into
`contracts/kasb/openapi.yaml`, public semantic decisions into
[../specs/kasb-standards-v1.md](../specs/kasb-standards-v1.md), and component
boundaries into [../../ARCHITECTURE.md](../../ARCHITECTURE.md).

Method:

- inspected the shipped frontend bundles under `https://db.kasb.or.kr/standard/`
- confirmed visible routes in a browser session
- replayed the read endpoints directly with `curl`

## API Origin

Observed:

- Browser routes live under `https://db.kasb.or.kr/standard/` and `https://db.kasb.or.kr/qnas/`.
- The current JSON API origin is `https://db.kasb.or.kr/api/`.
- Direct calls to `https://db.kasb.or.kr/standard/api/...` return the SPA HTML shell, not JSON.

Implementation implication:

- treat `/standard/` as the browser route base
- treat `/api/` as the read API base
- make KASB API URL construction a source-adapter concern under `sources/kasb/`

## UI Flow Map

Observed:

- Home: `/standard/`
- Search results: `/search?q=&searchWord={term}`
- Standard view: `/s/{stdNum}/{titleDocumentId}`

Observed route behavior:

- searching `리스` from the home page navigated to `/search?q=&searchWord=%EB%A6%AC%EC%8A%A4`
- opening `/s/1116/5?searchWord=%EB%A6%AC%EC%8A%A4` normalized to `/s/1116/19970f`

Implementation implication:

- browser routes are useful evidence but not the public v1 access path
- route-facing ids should not be accepted as section retrieval ids without a future explicit mapping operation

## Identifier Spaces

Observed:

- `stdNum`
  Stable standard identifier. Example: `1116`.
- `paraNum`
  Stable paragraph reference inside a standard. Examples: `23`, `한2.1`, `B3`, `BC240A`.
- `uniqueKey`
  Opaque paragraph key returned by the API, usually `{stdNum}-{paraNum}` (`1116-23`) and sometimes suffixed (`1118-132-133`).
- `titleDocumentId`
  Route-facing document id returned by `/api/title/{stdNum}` and `/api/standard/{stdNum}/first-document-id`.
- `indexDocumentId`
  Retrieval-facing document id returned by `/api/standard-indexes/{stdNum}` and `/api/standard-indexes/{stdNum}/first-document-id`.
- `documentType`
  Non-body document classification such as `overview`, `revision`, `relationship`, `other`.
- `bigSeq`, `midSeq`, `smallSeq`, `littleSeq`
  Tree-ordering fields still present in title data. They look like UI sequencing, not stable public ids.

Important observed finding:

- `titleDocumentId` and `indexDocumentId` are not interchangeable.
- For `stdNum=1116`, `/api/standard/1116/first-document-id` returns `19970f`.
- For `stdNum=1116`, `/api/standard-indexes/1116/first-document-id` returns `ZB2hJW`.
- `/api/paragraphs/1116/19970f` returns empty clauses.
- `/api/paragraphs/1116/ZB2hJW` returns paragraphs `1` and `2`.

Current v1 decision:

- expose `indexDocumentId` directly for section retrieval
- keep `titleDocumentId` out of the public contract
- treat route ids as browser-facing only unless later evidence reveals a stable mapping worth supporting
- keep `bigSeq`, `midSeq`, `smallSeq`, and `littleSeq` internal source fields

## Request Inventory

### Search And Discovery

Observed endpoints:

- `GET /api/standard?searchWord={term}`
  Standard-level search counts by `stdNum`.
- `GET /api/search/search-basic`
  Returns top searched words.
- `GET /api/search/auto-complete/searchWord?searchWord={term}`
  Search autocomplete.
- `GET /api/search/tags?q={term}`
  Search-related tags.
- `GET /api/search/total/count?searchWord={term}`
  Cross-site aggregate counts.
- `GET /api/search/total/paragraphs?searchWord={term}&stdNum={stdNum}`
  Paragraph hits within one standard.
- `GET /api/search/standard-indexes/count?stdNum={stdNum}&searchWord={term}`
  Match counts per `indexDocumentId`.
- `GET /api/search/standard-indexes/{indexDocumentId}/paragraphs?stdNum={stdNum}&searchWord={term}`
  Highlight metadata for matched paragraphs under one index node.

v1 uses only the source surface needed for `search-standards` and optional search-filtered structure/section retrieval. Additional search endpoints should stay internal until a capability needs them.

### Standard Structure

Observed endpoints:

- `GET /api/standard/{stdNum}/first-document-id`
  First route-facing `titleDocumentId` for `/s/{stdNum}/{titleDocumentId}`.
- `GET /api/title/{stdNum}`
  Hierarchical title tree with `bigSeq`/`midSeq` fields and `titleDocumentId` values.
- `GET /api/title/{stdNum}/searchWord?searchWord={term}`
  Same title tree with search hit counts and selected flags.
- `GET /api/standard-indexes/{stdNum}`
  Flat structural index with `indexDocumentId`, `level`, `documentType`, and `parentDocumentIds`.
- `GET /api/standard-indexes/{stdNum}/searchWord?searchWord={term}`
  Search metadata for index nodes. Observed response shape contains `searchedUniqueKeys` and `searchedIndexCountMap`, not `standardIndexes[]`.
- `GET /api/standard-indexes/{stdNum}/first-document-id`
  First retrieval-facing `indexDocumentId`.
- `GET /api/standard-indexes/{stdNum}/html-type/{documentType}`
  Fetches typed docs such as overview or revision.

v1 public structure lookup should use `standard-indexes`, not `title` ids.

### Content Retrieval

Observed endpoints:

- `GET /api/paragraphs/{stdNum}/{indexDocumentId}?searchWord={term?}`
  Returns `clauses[]` plus `mainTitle` metadata. `clauses[]` may mix title rows and paragraph rows.
- `GET /api/paragraphs/content/{stdNum}/{paraNum}`
  Direct paragraph lookup by stable paragraph number.
- `GET /api/paragraphs/bookmarks/{stdNum}/{paraNum}`
  Read-only lookup returning complete rows in `bookmarkParagraphs`.

v1 public section retrieval should use `indexDocumentId`. v1 public paragraph retrieval should use `stdNum + paraNum`.

### Q&A Retrieval

Observed endpoints:

- `GET /api/qnas/v2/types`
  Returns Q&A type metadata. Observed public type ids include `11`, `12`, `13`, `14`, `15`, `24`, and `25`: `11` K-IFRS 회계기준원, `12` 일반기업회계기준 회계기준원, `13` K-IFRS IFRS 해석위원회 논의결과, `14` 일반기업회계기준 신속처리질의, `15` K-IFRS 신속처리질의, `24` 일반기업회계기준 금융감독원, `25` K-IFRS 금융감독원.
- `GET /api/qnas/v2/count`
  Returns Q&A counts by type.
- `GET /api/qnas/v2?types={csv}&searchWord={term}&page={page}&rows={rows}`
  Returns Q&A search results with `docNumber`, `type`, highlighted `title`, highlighted `fullContent`, tags, source links, source `publishDate`, and count metadata. Observed `facilityQnaCountData` values can be summed for `totalCount`; `totalPages` and `hasNextPage` are derived from `rows` and the requested page, with `paginationStatus` indicating whether complete count metadata was available. Observed on 2026-05-21: extra query parameters tried for source-side date ordering/filtering, including `sortDate`, `sort`, `orderBy`/`order`, `from`, and `to`, were ignored by the endpoint; recency controls must be client-side unless later source evidence changes.
- `GET /api/qnas/v2/{docNumber}?searchWord={term?}`
  Returns one Q&A document with `docNumber`, `type`, `title`, `fullContent`, optional `contentHtml`, related standards HTML, tags, adjacent document numbers, and similar Q&A references.
- `GET /api/qnas/v2/paragraph?faqDocNumbers={csv}`
  Appears to map paragraph FAQ document numbers to Q&A data.

Observed:

- Searching `리스` with `types=11,12,13,14,15,24,25&page=1&rows=5` returned `200 OK` and Q&A documents such as `IFRSIC2207E`, `2020-I-KQA002`, and `SSI-35629`.
- Searching `리스` with client-side `publishDate` ordering over the full observed match count surfaced newer documents such as `2024-G-KQA001`, `SSI-202503009`, `SSI-202412009`, `SSI-202412029`, and `IFRSIC2304A` before older source-ranked hits.
- `GET /api/qnas/v2/SSI-35629?searchWord=리스` returned a full Q&A document for `리스 개시일과 계약일`.
- Calling legacy `GET /api/qnas?...` with the same search shape returned `500` during refresh; v1 implementation should use `/api/qnas/v2`.

Implementation implication:

- treat Q&A document identity as `docNumber`
- keep Q&A `type` values source-facing until product docs promote a stable semantic enum
- expose observed type labels beside source-facing type ids for scanning, without accepting labels as inputs
- preserve source `contentHtml` and `relStds` as HTML fields when returned, with warnings
- use `/api/qnas/v2` for read-only Q&A search and detail retrieval
- apply Q&A `sortDate`/`from`/`to` controls in the provider after fetching a bounded search window because the observed endpoint ignores date control query parameters

### Non-Read Noise To Ignore In V1

Observed endpoints:

- `POST /api/search/search-log`
  Analytics/logging only.
- `GET /api/standard/check-ip`
  Public gating check, observed as `{"status":200}`.

These do not belong in the public v1 contract.

## Response Notes

Observed response shapes:

- `/api/standard`
  Returns `standards.stdCountObj`, `standards.totalCount`, and `standards.stdCountArr`.
  Observed on 2026-05-20: `stdCountArr` is not relevance-ranked by `doc_count`. For example, `리스` returned K-IFRS `1116` at source rank 35 despite the highest count, `수익인식` returned `1115` at source rank 15 despite the highest count, and `충당부채` returned `1037`/general GAAP `14` at source ranks 21/41 while they were count ranks 1/2. Treat this as source/API order, not task-oriented ranking.
- `/api/title/{stdNum}`
  Returns nested `titles[]` with title text, `ref`, sequencing fields, and route-facing `documentId`.
- `/api/standard-indexes/{stdNum}`
  Returns `standardIndexes[]` as a flat graph with `parentDocumentIds`.
- `/api/standard-indexes/{stdNum}/searchWord?searchWord={term}`
  Returns `searchedUniqueKeys[]` plus `searchedIndexCountMap`, where keys are retrieval `indexDocumentId` values and the source may include a string `"null"` bucket for unmatched hits.
- `/api/paragraphs/{stdNum}/{indexDocumentId}`
  Returns `status`, `clauses`, `mainTitle`, `mainTitleLevel`, and `mainTitleSort`.
- `/api/paragraphs/content/{stdNum}/{paraNum}`
  Returns `paraContents[]` with either a complete row or HTML and sequence fields.
- `/api/search/standard-indexes/{indexDocumentId}/paragraphs`
  Returns `highlightedUniqueKey[]` and `highlightedParagraphWord`.

Implementation implication:

- supported source response shapes live only in
  `contracts/kasb/openapi.yaml`; source adapters keep private decoding models
  that implement that authority
- public capability result schemas should expose normalized standards, sections, paragraphs, references, metadata, and warnings
- raw source payloads are not exposed through public SDK or CLI results

## Browser Independence

Observed read-only replay worked directly from `curl` during this investigation:

- no cookie was required in tested calls
- no CSRF token was required in tested calls
- no special header beyond default `curl` behavior was required
- no redirect to login was observed

Implementation implication:

- the first core can use direct read-only HTTP requests
- add opt-in live checks later because public source behavior can change
- if auth or anti-bot behavior appears later, record it here before changing specs

## Example Evidence

Observed:

- `GET /api/standard?searchWord=리스`
  Returned `200 OK` and `totalCount: 1043`.
- `GET /api/paragraphs/content/1116/23`
  Returned paragraph `23` with `uniqueKey: "1116-23"` and `documentId: "bdbwhT"`.
- Issue #45, checked 2026-12-23. The content endpoint returned `paraNum`,
  `paraContent` and ordering fields including `autoSeq`, `bigSeq` and `midSeq`
  for 210/1, 540/1, 540/13, 540/14, 1100/7, 1100/8, 1100/A8, 3002/5 and 3002/6.
  All nine omitted `stdNum`, `uniqueKey`, `documentId` and `fullContent`.
  The same requests for 1001/10, 1001/11 and 1116/23 returned complete rows.
  These observations do not establish when the variant appeared or whether
  every paragraph within a standard uses the same shape.
- The public bookmark GET supplied one complete matching record for each of
  those nine short rows. For 1100/7, 3002/5 and 540/13 the key, parent id,
  HTML and text matched the section clauses from refs `7~102`, `5~37` and
  `13~15` respectively. The short row's HTML can differ in whitespace and
  markup from the complete record.
- `GET /api/paragraphs/content/1116/한2.1`
  Returned one paragraph with `uniqueKey: "1116-한2.1"` and `documentId: "fgc8eT"`.
- `GET /api/paragraphs/content/1116/B3`
  Returned one paragraph with `uniqueKey: "1116-B3"` and `documentId: "M12hre"`.
- `GET /api/paragraphs/content/1116/BC240A`
  Returned one paragraph with `uniqueKey: "1116-BC240A"` and `documentId: "ITKVjD"`.
- `GET /api/paragraphs/content/1118/132` and `GET /api/paragraphs/content/1118/한132.2`
  Returned one exactly matching paragraph each, with suffixed keys
  `uniqueKey: "1118-132-133"` and `"1118-한132.2-135"` (reported in issue #27,
  confirmed 2026-11-02). `uniqueKey` is therefore an opaque source key, not
  always `{stdNum}-{paraNum}`.
- `GET /api/paragraphs/1116/ZB2hJW`
  Returned the `목적` section with paragraphs `1` and `2`.
- `GET /api/standard-indexes/1102` (2026-11-04)
  Listed adjacent sections `BC339~BC345` (`pzAnbe`) and `BC346` (`oOUOtw`), so
  no single structure ref covers `BC339~BC346` and `get-section --ref` returns
  `not_found` for it (issue #28). Exact lookups for `BC339` and `BC346` named
  those two sections, and their contents together held `BC339` through
  `BC346` in source order without title rows.
- `GET /api/paragraphs/1116/peSxIr` (2026-11-04)
  The `9~17` ancestor section returned paragraphs `9` through `17` with three
  title rows, so it repeats its descendants `12~17` (`iZT5iG`) and below. An
  ancestor section's content includes its children's paragraphs.

Observed implication:

- `stdNum + paraNum` behaves as an exact paragraph reference across numeric, Korean-prefixed, appendix, and basis-for-conclusions paragraph forms in tested cases
- the complete paragraph row supplies the parent retrieval `documentId`, so callers do not need to supply a section id

## Rust Adapter Validation Evidence

Validated locally from the captured observations above:

- the native adapter resolves all four captured exact paragraph forms through
  independently encoded path segments and preserves their source identifiers;
- fixture normalization matches the shared serialized `get-paragraph` success
  baseline, including parent section and standard enrichment;
- empty, multiple, malformed, and identity-mismatched source responses map to
  the rulebook's typed outcomes without arbitrary row selection or synthesis;
- structure enrichment remains best-effort, while caller cancellation during
  either the primary or enrichment request stops the whole Rust operation; and
- the pinned `wreq` persona completed local HTTP exchanges with the intended
  JSON/Korean request headers and reused an in-memory cookie on the same client.

This is implementation validation against captured fixtures and a local test
server, not a new live-source observation. The public source assumptions remain
the observed evidence recorded elsewhere in this document.

## Standard Titles

Observed on 2026-09-30:

- No `/api/` endpoint lists standard titles. The site's own bundle carries a
  static `stdNum` to short-title map (`public/js/data/stds.js`, 197 entries)
  and resolves titles client-side.
- `GET /api/standard?searchWord={term}` returns only `key` and `doc_count` per
  standard. Common keywords match many standards: `리스` 67, `손상` 96,
  `자산` 154.
- The site's short titles (`리스`) differ from the structure-derived titles the
  public contract returns (`기업회계기준서 제1116호 리스`).
- Withdrawn standards such as 1011 and 1017 answer
  `/api/standard-indexes/{stdNum}` without a `standardIndexes` array.

Project decision: `crates/kasb/data/standard-titles.json` bundles the
structure-derived title of each known standard, captured through the SDK at
default pacing on 2026-10-02 (199 standards, 170 titled). `search-standards`
ranks and labels from it and fetches structure only for a `stdNum` the table
does not know. Refresh or check it with `bun run standard-titles:write` or
`bun run standard-titles:check`; both read KASB live. A renamed standard stays
stale until the next refresh.

## Request Pacing

- **Unknown:** KASB publishes no rate limit, and no quota or `Retry-After`
  header has been observed. No 429 was observed during the 199-request title
  capture at the default interval.
- **Project decision:** a default 500 millisecond cooldown before each request,
  shared by Rust SDK, Node SDK, and CLI processes that use the same state
  directory. The read API is unauthenticated and reached with a browser
  persona, so the risk being managed is address blocking, not a documented
  quota. This follows the mytech external-request-pacing practice; the value
  matches darty and is not presented as an upstream allowance.
- **Mechanism:** an OS file lock (`request-pacing-v1.lock`) in the per-user
  state directory is held from the cooldown through the response body. Each
  caller waits at least its own interval under the lock, including on the
  first request and independent of the clock, so slow connection setup,
  cancellation, process death, and wall-clock changes cannot release a burst.
  The file records the cooldown owed and when it was written; only the part
  above the caller's interval (a stricter process or a rate-limit back-off)
  ages with wall time, which is a deliberate difference from darty so a
  back-off does not delay a request made long after it ended. State errors
  fail closed, and a lock held by another process for five minutes is reported
  as a retryable failure instead of an endless wait.
- **Rate-limit responses:** HTTP 429 is classified separately from connection
  failures and extends the recorded cooldown for every local process. There is
  one attempt per request and no automatic retry.
- **Boundary:** coordination is local to one state directory, not a network
  address shared across hosts. No burst pool, token bucket, or background
  crawling is qualified.
- **Revisit when:** KASB publishes limits, returns quota headers, or live
  evidence shows the interval is too strict or too loose.

Configuration and public failure semantics are owned by the
[v1 spec](../specs/kasb-standards-v1.md#request-pacing).

## Promoted v1 Decisions

Promoted to [../specs/kasb-standards-v1.md](../specs/kasb-standards-v1.md):

- use public `keyword` for search text and map it to source `searchWord`
- use `stdNum` as the standard-level public id
- use `indexDocumentId` as the public section retrieval id
- use `paraNum` as the paragraph-level public reference
- define exact paragraph input as `stdNum + paraNum`
- return parent `indexDocumentId` as paragraph metadata when available
- keep `titleDocumentId` internal in v1
- do not expose `bigSeq`/`midSeq` as public ids unless later evidence proves they are stable
- return API URLs as the guaranteed source URL
