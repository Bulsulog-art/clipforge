import { withMobileSession } from "@/lib/dentvid/mobile-auth";
import { saveSecondLanguage } from "@/lib/dentvid/handlers/second-language";

/**
 * POST /api/dentvideo/mobile/v1/second-language { language: "es" | null }: Practice's second
 * language, from the iPhone app's Settings. The web's own handler (handlers/second-language.ts, also
 * behind POST /api/dentvideo/second-language): the row is found by the bearer token's user
 * (owner_id), never by anything in the body, which must be exactly { language }; same allow-list,
 * same per-user rate limit, same pre-0031 fallback.
 *
 * 200 { ok, secondLanguage } · 400 { error } (no clinic yet, malformed body, a language not allowed:
 * then also field "secondLanguage") · 401 { code: "unauthorized" } · 429 · 500 / 503 { error }.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return withMobileSession(req, (s) => saveSecondLanguage(s, req));
}
