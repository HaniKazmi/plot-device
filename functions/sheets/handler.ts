import type { BookCopy } from "./book.ts";
import type { Config } from "./config.ts";
import { admit, type TokenInfo } from "./google.ts";
import { SESSION_HEADER, issueSession, verifySession } from "./session.ts";

/** The parts of a request the routes read, so a test can build one without Express. */
export interface FunctionRequest {
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, unknown>;
  body: unknown;
}

export interface FunctionResponse {
  status: number;
  headers: Record<string, string>;
  body?: unknown;
  /** Bytes already gzipped, sent as they are rather than serialised as `body` is. */
  gzipped?: Buffer;
}

/** What the routes reach outside the process for, injected so the routing is testable offline. */
export interface Deps {
  fetchTokenInfo: (accessToken: string) => Promise<TokenInfo | undefined>;
  serviceAccountToken: () => Promise<string>;
  readRange: (spreadsheetId: string, range: string, token: string) => Promise<Response>;
  /** Unset when the deployment names no book, which `GET /book` answers with a 404. */
  readBook?: () => Promise<BookCopy>;
  nowSeconds: () => number;
  warn: (message: string) => void;
}

const header = (request: FunctionRequest, name: string) => {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
};

/**
 * One body for every refused session, so a caller cannot tell a forged token from an expired one.
 * The app reads a 401 as "sign in again", clears what it holds and says so in its own words, which
 * name the control to press; that is the only status here that does, so an upstream fault never
 * signs the reader out.
 */
const UNAUTHORISED = { error: "Session refused" };

const json = (status: number, body: unknown): FunctionResponse => ({
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body,
});

/**
 * Builds the request handler: `POST /session` trades a Google access token for the function's own
 * session, `GET /values` reads one range with the attached service account, and `GET /book` serves
 * Chessly Explorer's course book from Drive behind the same session.
 *
 * A read is one range and not the four together because the app issues them concurrently, which
 * measures faster than one batch, and fails them separately, so a renamed tab empties one medium
 * rather than all four. The range itself comes from the app's own `tabs.ts`, which stays the one
 * place a sheet is named. Which spreadsheets a read can reach is the service account's own sharing —
 * a Viewer on the Trackers book and nothing else — so a list here would be a second copy of the
 * sheet's id to keep in step with `tabs.ts`, guarding against a reader who is already on the
 * allowlist.
 */
export const createHandler = (config: Config, deps: Deps) => {
  const cors = (request: FunctionRequest): Record<string, string> => {
    const origin = header(request, "origin");
    const headers: Record<string, string> = { Vary: "Origin" };
    if (origin && config.allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
    return headers;
  };

  const session = async (request: FunctionRequest): Promise<FunctionResponse> => {
    const accessToken = (request.body as { accessToken?: unknown } | undefined)?.accessToken;
    if (typeof accessToken !== "string" || !accessToken) return json(400, { error: "accessToken is required" });

    const info = await deps.fetchTokenInfo(accessToken);
    if (!info) {
      deps.warn("session refused: Google did not recognise the access token");
      return json(401, { error: "Google did not recognise the access token" });
    }
    const verdict = admit(info, config.clientId, config.allowedEmails);
    if ("refused" in verdict) {
      deps.warn(`session refused: ${verdict.refused}`);
      // 403 rather than 401: the token was genuine and the reader is simply not on the list, which
      // signing in again with the same account will not change.
      return json(403, { error: "This account cannot read these sheets." });
    }

    const { token, session } = issueSession(
      verdict.email,
      deps.nowSeconds(),
      config.sessionSeconds,
      config.sessionSecret,
    );
    return json(200, { token, expiresAt: session.exp * 1000 });
  };

  /** The 401 a read without a live session gets, or undefined to carry on. */
  const refusal = (request: FunctionRequest): FunctionResponse | undefined => {
    const token = header(request, SESSION_HEADER)?.trim();
    const verdict = token
      ? verifySession(token, deps.nowSeconds(), config.sessionSecret)
      : { refused: "no session header" };
    if (!("refused" in verdict)) return undefined;
    deps.warn(`read refused: ${verdict.refused}`);
    return json(401, UNAUTHORISED);
  };

  const values = async (request: FunctionRequest): Promise<FunctionResponse> => {
    const refused = refusal(request);
    if (refused) return refused;

    const { spreadsheetId, range } = request.query;
    if (typeof spreadsheetId !== "string" || !spreadsheetId || typeof range !== "string" || !range)
      return json(400, { error: "spreadsheetId and range are required" });

    const upstream = await deps.readRange(spreadsheetId, range, await deps.serviceAccountToken());
    const body = (await upstream.json().catch(() => undefined)) as
      { values?: string[][]; error?: { message?: string } } | undefined;
    // Every fault with the sheet is a 502 in words that name it, so the app has one rule — not OK
    // means `error` is the message — and never reads the Sheets API's own shape. A renamed tab
    // answers "Unable to parse range", and a 403 from Sheets means the service account has lost its
    // share; neither is the reader's session, so neither may come back as the 401 that signs them
    // out.
    if (!upstream.ok) {
      const message = body?.error?.message ?? upstream.statusText;
      return json(502, { error: `Sheets answered ${upstream.status} for ${range}: ${message}` });
    }
    // An emptied tab answers with no `values` at all. Passed on as a library with no rows, the app
    // would store that over the copy a cold visit paints from and report a successful refresh.
    if (!body?.values) return json(502, { error: `${range} answered no rows, so the sheet holds nothing to read` });
    return json(200, { values: body.values });
  };

  const book = async (request: FunctionRequest): Promise<FunctionResponse> => {
    const refused = refusal(request);
    if (refused) return refused;
    if (!deps.readBook) return json(404, { error: "This function serves no book" });

    let copy: BookCopy;
    try {
      copy = await deps.readBook();
    } catch (error) {
      // Like a sheet fault: Drive's or the file's problem, never the 401 that signs a reader out.
      return json(502, { error: error instanceof Error ? error.message : String(error) });
    }
    // The app sends the ETag it stored with its copy itself, rather than leaning on the browser's
    // cache, so a 304 reaches it as a 304 and it skips parsing 12 MB it already holds.
    const caching = { ETag: copy.etag, "Cache-Control": "private, no-cache", "Access-Control-Expose-Headers": "ETag" };
    if (header(request, "if-none-match") === copy.etag) return { status: 304, headers: caching };
    return { status: 200, headers: { "Content-Type": "application/json", ...caching }, gzipped: copy.gzipped };
  };

  return async (request: FunctionRequest): Promise<FunctionResponse> => {
    const headers = cors(request);
    const respond = (response: FunctionResponse): FunctionResponse => ({
      ...response,
      headers: { ...headers, ...response.headers },
    });

    if (request.method === "OPTIONS")
      return respond({
        status: 204,
        headers: {
          "Access-Control-Allow-Methods": "GET, POST",
          "Access-Control-Allow-Headers": `${SESSION_HEADER}, content-type, if-none-match`,
          "Access-Control-Max-Age": "86400",
        },
      });
    try {
      if (request.method === "POST" && request.path === "/session") return respond(await session(request));
      if (request.method === "GET" && request.path === "/values") return respond(await values(request));
      if (request.method === "GET" && request.path === "/book") return respond(await book(request));
      return respond(json(404, { error: "Not found" }));
    } catch (error) {
      // Answered here rather than by the framework so the CORS headers ride along: without them the
      // browser hides the response and the app reads a failure of this function as being offline.
      deps.warn(`request failed: ${error instanceof Error ? error.stack : String(error)}`);
      return respond(json(500, { error: "The sheets function failed; its log has the cause." }));
    }
  };
};
