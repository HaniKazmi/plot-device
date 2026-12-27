import { http } from "@google-cloud/functions-framework";
import { promisify } from "node:util";
import {
  brotliCompress as brotliCallback,
  constants as zlibConstants,
  gunzip as gunzipCallback,
  gzip as gzipCallback,
} from "node:zlib";
import { createBookStore } from "./book.ts";
import { loadConfig } from "./config.ts";
import { acceptsEncoding } from "./encoding.ts";
import {
  createTokenCache,
  fetchServiceAccountToken,
  fetchTokenInfo,
  readDriveChecksum,
  readDriveContent,
  readRange,
} from "./google.ts";
import { createHandler } from "./handler.ts";

// Read at start-up, so a deployment missing a variable fails to start and says which, rather than
// answering every request with an error the app reports as a sheet fault.
const config = loadConfig(process.env);

const nowSeconds = () => Math.floor(Date.now() / 1000);

// On the thread pool rather than the event loop, so the app's four concurrent reads compress side
// by side instead of each waiting behind the last.
const gzip = promisify(gzipCallback);
const gunzip = promisify(gunzipCallback);
const brotli = promisify(brotliCallback);

const serviceAccountToken = createTokenCache(
  () => fetchServiceAccountToken(config.credentialsPath, Boolean(config.bookFileId)),
  nowSeconds,
);

// Warm the token cache on container cold start so the first incoming read does not wait on the
// metadata server / JWT exchange.
void serviceAccountToken().catch(() => {});

const handle = createHandler(config, {
  fetchTokenInfo,
  serviceAccountToken,
  readRange,
  readBook: config.bookFileId
    ? createBookStore(config.bookFileId, {
        token: serviceAccountToken,
        readChecksum: readDriveChecksum,
        readContent: readDriveContent,
        gzip,
      })
    : undefined,
  nowSeconds,
  warn: (message) => console.warn(message),
});

/**
 * Compressed here because Cloud Run sends a response as the container wrote it. The four grids are
 * 494 KB as JSON and 98 KB gzipped, which is the difference between the free tier's 1 GB of egress
 * lasting about two thousand dashboard loads a month and about ten thousand.
 */
const BROTLI_OPTIONS = { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } };

http("sheets", async (req, res) => {
  const response = await handle(req);
  res.status(response.status).set(response.headers);
  const accept = req.get("accept-encoding");
  if (response.gzipped) {
    res.append("Vary", "Accept-Encoding");
    if (acceptsEncoding(accept, "gzip")) res.set("Content-Encoding", "gzip").send(response.gzipped);
    else res.send(await gunzip(response.gzipped));
    return;
  }
  if (response.body === undefined) {
    res.end();
    return;
  }
  const body = JSON.stringify(response.body);
  res.append("Vary", "Accept-Encoding");
  if (acceptsEncoding(accept, "br")) res.set("Content-Encoding", "br").send(await brotli(body, BROTLI_OPTIONS));
  else if (acceptsEncoding(accept, "gzip")) res.set("Content-Encoding", "gzip").send(await gzip(body));
  else res.send(body);
});
