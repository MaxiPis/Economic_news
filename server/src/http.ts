// Downloads with one retry, so a brief outage does not leave an outlet out.
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';

// Node waits only 250 ms before giving up on an address: too little on a slow network.
setDefaultAutoSelectFamilyAttemptTimeout(3000);

export async function fetchWithRetry(url: string, options: { userAgent?: string; timeout?: number } = {}): Promise<Response> {
  const { userAgent = 'Mozilla/5.0 (compatible; rss-reader/1.0)', timeout = 20_000 } = options;
  for (let attempt = 1; ; attempt++) {
    let reason: string;
    let delay = 2000;
    try {
      const response = await fetch(url, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(timeout) });
      if (response.ok) return response;
      reason = `HTTP ${response.status}`;
      // 429: the site asks to wait. Other 4xx codes are a refusal: insisting does not help.
      if (response.status === 429) delay = Math.min(Number(response.headers.get('retry-after')) || 10, 60) * 1000;
      else if (response.status < 500) attempt = 2;
    } catch (error) {
      const cause = error instanceof Error ? ((error.cause as { code?: string } | undefined)?.code ?? error.message) : String(error);
      reason = `no connection: ${cause}`;
    }
    if (attempt >= 2) throw new Error(reason);
    await new Promise((done) => setTimeout(done, delay));
  }
}
