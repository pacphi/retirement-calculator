// One place for how this project calls other sites: a time limit on every request and an
// honest name. Both come from data/refresh-settings.yaml (network). Used by the fetch jobs
// (through run.mjs), the fixture recorder and the page watch.

/**
 * Wrap a fetch function. The wrapped function:
 * - gives up after `timeoutSeconds` and says so in plain words (a slow site must not hold a
 *   scheduled run open);
 * - sends `userAgent` unless the caller set its own user-agent header.
 * Everything else is passed through untouched.
 * @param {typeof fetch} fetchImpl
 * @param {{ timeoutSeconds: number, userAgent: string }} options
 */
export function politeFetch(fetchImpl, { timeoutSeconds, userAgent }) {
  return async (url, init = {}) => {
    const headers = { ...(init.headers ?? {}) };
    if (userAgent && !Object.keys(headers).some((k) => k.toLowerCase() === "user-agent")) headers["user-agent"] = userAgent;
    try {
      return await fetchImpl(url, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(timeoutSeconds * 1000) });
    } catch (e) {
      if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new Error(`no answer within ${timeoutSeconds} seconds`, { cause: e });
      // Node reports most network failures as "fetch failed" with the reason in `cause`.
      const why = e?.cause?.code ?? e?.cause?.message;
      throw why && !String(e.message).includes(why) ? new Error(`${e.message} (${why})`, { cause: e }) : e;
    }
  };
}
