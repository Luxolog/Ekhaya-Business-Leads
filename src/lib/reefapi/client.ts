import "server-only";

const BASE_URL = "https://api.reefapi.com";
export type ReefApiEnvelope<T> = {
  ok: boolean; data?: T;
  meta?: { api?: string; endpoint?: string; latency_ms?: number; record_count?: number; completeness_pct?: number; fetched_at?: string; charged_credits?: number };
  error?: { code?: string; message?: string; retryable?: boolean } | null;
};
export class ReefApiError extends Error {
  constructor(message: string, readonly code: string, readonly retryable = false, readonly status = 502) {
    super(message); this.name = "ReefApiError";
  }
}
export async function reefApiPost<T>(engine: string, action: string, params: Record<string, unknown>): Promise<ReefApiEnvelope<T>> {
  const key = process.env.REEFAPI_KEY;
  if (!key) throw new ReefApiError("ReefAPI is not configured on the server.", "NOT_CONFIGURED", false, 503);
  const response = await fetch(`${BASE_URL}/${engine}/v1/${action}`, {
    method: "POST",
    headers: { "x-api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(params), cache: "no-store", signal: AbortSignal.timeout(30_000),
  });
  let payload: ReefApiEnvelope<T>;
  try { payload = await response.json() as ReefApiEnvelope<T>; }
  catch { throw new ReefApiError("ReefAPI returned an unreadable response.", "INVALID_RESPONSE", true, 502); }
  if (!response.ok || !payload.ok || payload.data === undefined) {
    const code = payload.error?.code || `HTTP_${response.status}`;
    const message = payload.error?.message || "The data provider could not complete the request.";
    throw new ReefApiError(message, code, Boolean(payload.error?.retryable), response.status === 429 ? 429 : response.status === 402 ? 402 : 502);
  }
  return payload;
}
