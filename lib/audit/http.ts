const USER_AGENT =
  "SiteAuditBot/1.0 (+https://github.com/serpsquadseo/test; website audit tool)";

const DEFAULT_TIMEOUT_MS = 15000;

export interface FetchedPage {
  url: string;
  finalUrl: string;
  status: number;
  ok: boolean;
  body: string;
  headers: Headers;
  loadTimeMs: number;
  sizeBytes: number;
  error?: string;
}

/** Fetch a page's HTML, measuring timing and size. Never throws. */
export async function fetchPage(url: string): Promise<FetchedPage> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  const start = performance.now();
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,*/*" },
    });
    const body = await res.text();
    const loadTimeMs = Math.round(performance.now() - start);
    return {
      url,
      finalUrl: res.url || url,
      status: res.status,
      ok: res.ok,
      body,
      headers: res.headers,
      loadTimeMs,
      sizeBytes: new TextEncoder().encode(body).length,
    };
  } catch (err) {
    const loadTimeMs = Math.round(performance.now() - start);
    return {
      url,
      finalUrl: url,
      status: 0,
      ok: false,
      body: "",
      headers: new Headers(),
      loadTimeMs,
      sizeBytes: 0,
      error: err instanceof Error ? describeError(err) : "Unknown error",
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface LinkStatus {
  status: number | string;
  ok: boolean;
}

/** Check a single link's status with a HEAD request, falling back to GET. */
export async function checkLink(url: string): Promise<LinkStatus> {
  const head = await requestStatus(url, "HEAD");
  // Many servers reject or mishandle HEAD; retry with GET on failure or 405.
  if (head.status === 405 || head.status === 501 || head.status === 0) {
    return requestStatus(url, "GET");
  }
  return head;
}

async function requestStatus(
  url: string,
  method: "HEAD" | "GET"
): Promise<LinkStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method,
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT },
    });
    // Drain the body so the connection can be reused/closed.
    if (method === "GET") await res.text().catch(() => undefined);
    return { status: res.status, ok: res.ok };
  } catch (err) {
    return {
      status: err instanceof Error ? describeError(err) : "error",
      ok: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

function describeError(err: Error): string {
  if (err.name === "AbortError") return "Timed out";
  // Surface DNS / connection failures in a readable way.
  const cause = (err as { cause?: { code?: string } }).cause;
  if (cause?.code) return cause.code;
  return err.message || "Request failed";
}

/** Run async tasks with a bounded concurrency. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = new Array(Math.min(limit, items.length))
    .fill(0)
    .map(async () => {
      while (cursor < items.length) {
        const index = cursor++;
        results[index] = await worker(items[index]);
      }
    });
  await Promise.all(runners);
  return results;
}
