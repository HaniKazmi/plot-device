import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { acceptsEncoding } from "./encoding.ts";

describe("acceptsEncoding", () => {
  it("accepts bare and fractional-weight encodings", () => {
    assert.equal(acceptsEncoding("gzip, deflate, br, zstd", "br"), true);
    assert.equal(acceptsEncoding("gzip, deflate, br, zstd", "gzip"), true);
    assert.equal(acceptsEncoding("gzip;q=0.8, br;q=0.9", "br"), true);
    assert.equal(acceptsEncoding("gzip;q=0.8, br;q=0.9", "gzip"), true);
    assert.equal(acceptsEncoding("br;q=0.5", "br"), true);
    assert.equal(acceptsEncoding("gzip;q=0.05", "gzip"), true);
  });

  it("rejects explicit zero-quality refusals and absent headers", () => {
    assert.equal(acceptsEncoding("gzip;q=1.0, br;q=0", "br"), false);
    assert.equal(acceptsEncoding("gzip;q=1.0, br;q=0", "gzip"), true);
    assert.equal(acceptsEncoding("br;q=0.000, gzip;q=0.8", "br"), false);
    assert.equal(acceptsEncoding("br;q=0.000, gzip;q=0.8", "gzip"), true);
    assert.equal(acceptsEncoding(undefined, "gzip"), false);
    assert.equal(acceptsEncoding("", "br"), false);
  });
});
