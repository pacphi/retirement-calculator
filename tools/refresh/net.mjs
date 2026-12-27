// One place for how this project calls other sites: a time limit on every request and an
// honest name. Both come from data/refresh-settings.yaml (network). Used by the fetch jobs
// (through run.mjs), the fixture recorder and the page watch.

/** The answers that mean "the service is busy or restarting; ask again": worth one more try. */
export const BUSY_STATUSES = [502, 503, 504];
const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/**
 * Wrap a fetch function. The wrapped function:
 * - gives up after `timeoutSeconds` and says so in plain words (a slow site must not hold a
 *   scheduled run open);
 * - sends `userAgent` unless the caller set its own user-agent header;
 * - when the service answers 502, 503 or 504, waits `retryWaitSeconds` and asks again, up to
 *   `retries` more times. Nothing else is retried: not a refusal (401, 403, 429), not a page
 *   that is gone, not a request that got no answer in time.
 * Everything else is passed through untouched.
 * @param {typeof fetch} fetchImpl
 * @param {{ timeoutSeconds: number, userAgent: string, retries?: number, retryWaitSeconds?: number, sleep?: (seconds: number) => Promise<void> }} options
 */
export function politeFetch(fetchImpl, { timeoutSeconds, userAgent, retries = 0, retryWaitSeconds = 0, sleep = pause }) {
  return async (url, init = {}) => {
    const headers = { ...(init.headers ?? {}) };
    if (userAgent && !Object.keys(headers).some((k) => k.toLowerCase() === "user-agent")) headers["user-agent"] = userAgent;
    for (let attempt = 0; ; attempt += 1) {
      let res;
      try {
        res = await fetchImpl(url, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(timeoutSeconds * 1000) });
      } catch (e) {
        if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new Error(`no answer within ${timeoutSeconds} seconds`, { cause: e });
        // Node reports most network failures as "fetch failed" with the reason in `cause`.
        const why = e?.cause?.code ?? e?.cause?.message;
        throw why && !String(e.message).includes(why) ? new Error(`${e.message} (${why})`, { cause: e }) : e;
      }
      if (attempt >= retries || !BUSY_STATUSES.includes(res?.status)) return res;
      await sleep(retryWaitSeconds);
    }
  };
}
