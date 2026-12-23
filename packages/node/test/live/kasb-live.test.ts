import { describe, test } from "bun:test";
import assert, { AssertionError } from "node:assert/strict";

import {
  KasbFailure,
  getParagraph,
  getParagraphRange,
  getSection,
  getStandardStructure,
  searchStandards,
} from "../../dist/index.js";

const liveTest = process.env.LIVE_KASB_TESTS === "1" ? test : test.skip;

// Repeat a failed observation once to confirm drift. Never replay transport
// failures here, especially rate limits. The SDK owns pacing for every request.
async function probe(label: string, check: () => Promise<void>) {
  let previousCode: string | undefined;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await check();
      return;
    } catch (error) {
      const code = error instanceof KasbFailure ? error.code
        : error instanceof AssertionError ? "content_mismatch"
        : "check_failed";
      const mismatch = ["source_changed", "not_found", "content_mismatch"].includes(code);
      const retry = mismatch && attempt === 1;
      const category = retry ? "rechecking" : previousCode === code ? "confirmed drift"
        : error instanceof KasbFailure && error.retryable ? "retryable failure"
        : "unconfirmed failure";
      const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
      const run = GITHUB_RUN_ID
        ? ` ${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : "";
      console.error(`::${retry ? "warning" : "error"}::${label} - ${category} (${code})${run}`);
      if (!retry) throw error;
      previousCode = code;
    }
  }
}

describe("live KASB API checks", () => {
  liveTest("replays the v1 standards traversal", async () => {
    await probe("search-standards 1116", async () => {
      const search = await searchStandards({ keyword: "리스", limit: 100 });
      assert(search.result.standards.some((item) => item.stdNum === "1116"));
    });
    await probe("get-standard-structure 1116", async () => {
      const structure = await getStandardStructure({ stdNum: "1116" });
      assert(structure.result.sections.some((item) => item.indexDocumentId === "ZB2hJW"));
    });
    await probe("get-section 1116/1", async () => {
      const section = await getSection({ stdNum: "1116", indexDocumentId: "ZB2hJW" });
      assert(section.result.clauses.some((clause) => clause.paraNum === "1"));
    });
  }, 120_000);

  for (const [stdNum, paraNum, ref] of [
    ["1116", "23", "23~25"],
    ["1001", "10", "10~14"],
    ["1118", "132", "130~한132.5"], // Suffixed source key (issue #27).
    ["1100", "7", "7~102"],
    ["1100", "A8", "A8~A14"],
    ["3002", "5", "5~37"],
    ["540", "13", "13~15"],
  ] as const) {
    const label = `get-paragraph vs get-section ${stdNum}/${paraNum} (ref ${ref})`;
    liveTest(label, () => probe(label, async () => {
      const { result: { paragraph } } = await getParagraph({ stdNum, paraNum });
      assert.equal(paragraph.stdNum, stdNum);
      assert.equal(paragraph.paraNum, paraNum);
      assert(paragraph.fullContent.trim());
      assert(paragraph.paraContent.trim());
      if (stdNum === "1116") assert.equal(paragraph.uniqueKey, "1116-23");

      const section = await getSection({ stdNum, ref });
      const matches = section.result.clauses.filter((row) => row.paraNum === paraNum);
      assert.equal(matches.length, 1);
      assert.equal(matches[0]?.stdNum, stdNum);
      assert.equal(matches[0]?.indexDocumentId, paragraph.indexDocumentId);
      assert.equal(matches[0]?.uniqueKey, paragraph.uniqueKey);
      assert.equal(matches[0]?.fullContent, paragraph.fullContent);
    }), 180_000);
  }

  liveTest("get-paragraph-range 540/13~15", () => probe("get-paragraph-range 540/13~15", async () => {
    const range = await getParagraphRange({ stdNum: "540", from: "13", to: "15" });
    assert.deepEqual(range.result.clauses.flatMap((row) => row.paraNum ?? []), ["13", "14", "15"]);
  }), 210_000);
});
