import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import { createBookStore, type BookDeps } from "./book.ts";

const BOOK = JSON.stringify({ format: "chessly-explorer-book", positions: {} });

/** A Drive stand-in whose file can be replaced, counting what the store asks for. */
const drive = (initial: { md5?: string; content: string }) => {
  const file = { ...initial };
  const calls = { checksum: 0, content: 0 };
  const deps: BookDeps = {
    token: async () => "sa-token",
    readChecksum: async () => (
      calls.checksum++,
      new Response(JSON.stringify(file.md5 ? { md5Checksum: file.md5 } : {}))
    ),
    readContent: async () => (calls.content++, new Response(file.content)),
    gzip: async (bytes) => gzipSync(bytes),
  };
  return { file, calls, deps };
};

describe("createBookStore", () => {
  it("downloads a version once and serves it gzipped under its checksum", async () => {
    const { calls, deps } = drive({ md5: "abc", content: BOOK });
    const read = createBookStore("file-1", deps);

    const first = await read();
    const second = await read();

    assert.equal(first.etag, '"abc"');
    assert.equal(gunzipSync(first.gzipped).toString(), BOOK);
    assert.equal(second, first);
    assert.deepEqual(calls, { checksum: 2, content: 1 });
  });

  it("picks up a new version as soon as its checksum changes", async () => {
    const { file, calls, deps } = drive({ md5: "abc", content: BOOK });
    const read = createBookStore("file-1", deps);
    await read();

    file.md5 = "def";
    file.content = JSON.stringify({ newer: true });
    const copy = await read();

    assert.equal(copy.etag, '"def"');
    assert.equal(gunzipSync(copy.gzipped).toString(), file.content);
    assert.equal(calls.content, 2);
  });

  it("shares one download between concurrent reads of a version it does not hold", async () => {
    const { calls, deps } = drive({ md5: "abc", content: BOOK });
    const read = createBookStore("file-1", deps);

    await Promise.all([read(), read(), read()]);

    assert.equal(calls.content, 1);
  });

  it("refuses a file that is not JSON, and asks again on the next read rather than holding the failure", async () => {
    const { file, calls, deps } = drive({ md5: "abc", content: "<html>" });
    const read = createBookStore("file-1", deps);

    await assert.rejects(read(), /not valid JSON/);
    file.content = BOOK;
    assert.equal((await read()).etag, '"abc"');
    assert.equal(calls.content, 2);
  });

  it("names a Google Docs file, which has no checksum and no content to download", async () => {
    const { deps } = drive({ content: BOOK });

    await assert.rejects(createBookStore("file-1", deps)(), /Google Docs file/);
  });

  it("passes Drive's refusal on in its own words", async () => {
    const { deps } = drive({ md5: "abc", content: BOOK });
    deps.readChecksum = async () =>
      new Response(JSON.stringify({ error: { message: "File not found: file-1." } }), { status: 404 });

    await assert.rejects(createBookStore("file-1", deps)(), /Drive answered 404 .*File not found: file-1/);
  });
});
