/**
 * Chessly Explorer's course book: one uploaded JSON file in Drive, shared with the service account
 * as Viewer, served to the app behind the same session the sheets are.
 *
 * The book is about 12 MB of JSON and 1.7 MB gzipped, against the dashboard's 98 KB, so it is not
 * downloaded and compressed per read. Each read asks Drive only for the file's checksum, and the
 * gzipped bytes of the version with that checksum are held until a new version is uploaded. The
 * checksum is also the ETag, so a device already holding the current book is answered with a 304
 * and the free tier's egress is spent only when the book changes.
 */

export interface BookCopy {
  etag: string;
  gzipped: Buffer;
}

export interface BookDeps {
  token: () => Promise<string>;
  readChecksum: (fileId: string, token: string) => Promise<Response>;
  readContent: (fileId: string, token: string) => Promise<Response>;
  gzip: (bytes: Buffer) => Promise<Buffer>;
}

/** Drive's refusal in its own words, so a 502 names the fix: an unshared file reads as not found. */
const driveFault = async (response: Response, what: string) => {
  const body = (await response.json().catch(() => undefined)) as { error?: { message?: string } } | undefined;
  return new Error(`Drive answered ${response.status} for ${what}: ${body?.error?.message ?? response.statusText}`);
};

/**
 * Returns the reader for one file. A failed download is dropped rather than held, so the next read
 * asks again; concurrent reads of a version not yet held share one download.
 */
export const createBookStore = (fileId: string, deps: BookDeps) => {
  let held: { md5: string; copy: Promise<BookCopy> } | undefined;

  return async (): Promise<BookCopy> => {
    const token = await deps.token();
    const meta = await deps.readChecksum(fileId, token);
    if (!meta.ok) throw await driveFault(meta, "the book's details");
    const { md5Checksum } = (await meta.json()) as { md5Checksum?: string };
    if (!md5Checksum)
      throw new Error(
        "The book is a Google Docs file rather than an uploaded JSON file, so Drive has no content to send",
      );
    if (held?.md5 === md5Checksum) return held.copy;

    const entry = {
      md5: md5Checksum,
      copy: (async () => {
        const content = await deps.readContent(fileId, token);
        if (!content.ok) throw await driveFault(content, "the book");
        const bytes = Buffer.from(await content.arrayBuffer());
        // Checked once per version, so a half-uploaded or wrong file is a 502 naming it rather than
        // a download the app fails to parse after spending the egress on it.
        try {
          JSON.parse(bytes.toString("utf8"));
        } catch {
          throw new Error("The book in Drive is not valid JSON");
        }
        return { etag: `"${md5Checksum}"`, gzipped: await deps.gzip(bytes) };
      })(),
    };
    entry.copy.catch(() => {
      if (held === entry) held = undefined;
    });
    held = entry;
    return entry.copy;
  };
};
