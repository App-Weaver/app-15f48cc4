import "server-only";

export type AiOperation = "summarize" | "rewrite" | "classify" | "extract";

export type AiFailure = "disabled" | "quota" | "busy" | "unavailable" | "error";
export type AiResult = { ok: true; output: string } | { ok: false; reason: AiFailure };

const MAX_INPUT = 8000;
const MAX_INSTRUCTIONS = 400;
const MAX_OUTPUT_CHARS = 4000;

async function errorCode(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown; code?: unknown };
    const code = typeof body.code === "string" ? body.code : body.error;
    if (typeof code === "string") return code;
    if (code && typeof code === "object" && typeof (code as { code?: unknown }).code === "string") {
      return (code as { code: string }).code;
    }
  } catch {}
  return "";
}

/** Calls the App Generator text endpoint. Server-only; the URL and token never leave the server. */
export async function generateText(req: {
  operation: AiOperation;
  input: string;
  instructions?: string;
  maxOutputTokens?: number;
  idempotencyKey?: string;
}): Promise<AiResult> {
  const url = process.env.APP_GENERATOR_AI_URL;
  const token = process.env.APP_GENERATOR_AI_TOKEN;
  if (!url || !token) return { ok: false, reason: "disabled" };

  const body = {
    operation: req.operation,
    input: req.input.slice(0, MAX_INPUT),
    ...(req.instructions ? { instructions: req.instructions.slice(0, MAX_INSTRUCTIONS) } : {}),
    ...(req.maxOutputTokens ? { maxOutputTokens: Math.min(512, Math.max(16, Math.round(req.maxOutputTokens))) } : {}),
    ...(req.idempotencyKey ? { idempotencyKey: req.idempotencyKey.slice(0, 200) } : {}),
  };

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    console.error("AI request failed: network error or timeout");
    return { ok: false, reason: "unavailable" };
  }

  if (!res.ok) {
    const code = await errorCode(res);
    if (res.status === 403) return { ok: false, reason: "disabled" };
    if (res.status === 429) return { ok: false, reason: code === "quota_exceeded" ? "quota" : "busy" };
    if (res.status === 503) return { ok: false, reason: code === "platform_quota_exceeded" ? "quota" : "unavailable" };
    console.error(`AI request failed with status ${res.status}`);
    return { ok: false, reason: "error" };
  }

  try {
    const data = (await res.json()) as { output?: unknown };
    if (typeof data.output !== "string" || !data.output.trim()) return { ok: false, reason: "error" };
    return { ok: true, output: data.output.trim().slice(0, MAX_OUTPUT_CHARS) };
  } catch {
    return { ok: false, reason: "error" };
  }
}
