#!/usr/bin/env node
/**
 * Make sure every ElevenLabs voice the worker narrates with is usable by the
 * account behind ELEVENLABS_API_KEY.
 *
 * Voice Library (shared) voices must be added to the account's voices before
 * the text-to-speech API accepts their id. For each configured voice this
 * script:
 *   1. GET  /v1/voices/{voice_id}                       → already usable: done
 *   2. GET  /v1/shared-voices?search=<name>&voice_ids=…  → find the voice and
 *                                                          its public owner id
 *   3. POST /v1/voices/add/{public_user_id}/{voice_id}   → add it (body: new_name)
 *   4. GET  /v1/voices/{voice_id} again to confirm
 *
 * No speech is generated, so no characters are used; each added voice takes
 * one of the plan's custom-voice slots.
 *
 *   cd worker && ELEVENLABS_API_KEY=… node scripts/elevenlabs-add-voices.mjs [--dry-run]
 *
 * --dry-run: only check (steps 1-2), add nothing.
 * Voices set by DENTVID_ELEVEN_VOICE_<LANG>_<F|M> in the environment are
 * checked too. Exit code 0 when every voice is usable (or, with --dry-run,
 * found), 1 otherwise. The key is never printed.
 *
 * VOICES must match ELEVEN_VOICES in src/dental/elevenlabs.ts (and the two
 * ClipForge voices in src/steps/tts.ts, which are the English ones);
 * src/dental/elevenlabs-voices-script.test.ts checks that.
 */

const API = "https://api.elevenlabs.io/v1";

/** [language, narrator, voice id, Voice Library name]. */
export const VOICES = [
  ["en", "female", "Nhs7eitvQWFTQBsf0yiT", "Sarah Explains"],
  ["en", "male", "Gfpl8Yo74Is0W6cPUWWT", "Max"],
  ["tr", "female", "ZgndNiUCwSn9oAFrs6rJ", "Burcu"],
  ["tr", "male", "Q2IX97JeHBY3vNGzgM5s", "Cavit"],
  ["de", "female", "rKiu7lQ4c5P3az3745s3", "Carla Blum"],
  ["de", "male", "TUKJhQmz3RPYBNAgC5A1", "Helmut"],
  ["es", "female", "SDVJaMLoJa7wc3s2sn7d", "Lydia"],
  ["es", "male", "ZCh4e9eZSUf41K4cmCEL", "Emilio"],
  ["fr", "female", "QbsdzCokdlo98elkq4Pc", "Koraly"],
  ["fr", "male", "TGAegA0zNRi8I6nUdq3i", "Adam"],
  ["ja", "female", "EGPLqH9Wz2tNLu58EJVR", "Sakura"],
  ["ja", "male", "tBfOvWrqvlfBiyUGpSAS", "Nao"],
  ["ar", "female", "EUojVLG1QfxaqqH4ce6s", "Razan"],
  ["ar", "male", "ZCXYdzd5Evtsll2EdoCi", "Yousef"],
  ["pl", "female", "F9eb9uZYeJuHuO7Uvs1R", "Arleta"],
  ["pl", "male", "4JO8nSrlCNlFYx6PlAhC", "Ryszard"],
];

/** Regional voices (src/dental/elevenlabs.ts ELEVEN_VOICES_ES_AMERICAS): Spanish for clinics in the Americas. */
export const REGIONAL_VOICES = [
  ["es-americas", "female", "zl1Ut8dvwcVSuQSB9XkG", "Ninoska"],
  ["es-americas", "male", "gbTn1bmCvNgk0QEAVyfM", "Enrique M. Nieto"],
];

const VOICE_ID = /^[A-Za-z0-9]{8,64}$/;

/** The configured voices plus any env overrides, one entry per distinct id. */
export function voicesToCheck(env = process.env) {
  const out = new Map();
  for (const [lang, narrator, id, name] of [...VOICES, ...REGIONAL_VOICES]) if (!out.has(id)) out.set(id, { id, name, uses: [`${lang}/${narrator}`] });
  for (const [k, v] of Object.entries(env)) {
    const m = /^DENTVID_ELEVEN_VOICE_([A-Z]{2}(?:_AMERICAS)?)_([FM])$/.exec(k);
    const id = v?.trim();
    if (!m || !id || !VOICE_ID.test(id)) continue;
    const use = `${m[1].toLowerCase().replace("_", "-")}/${m[2] === "M" ? "male" : "female"} (env)`;
    if (out.has(id)) out.get(id).uses.push(use);
    else out.set(id, { id, name: "", uses: [use] });
  }
  return [...out.values()];
}

async function call(fetchImpl, key, method, path, body) {
  const res = await fetchImpl(`${API}${path}`, {
    method,
    headers: { "xi-api-key": key, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, json };
}

const detail = (r) => {
  const d = r.json?.detail;
  return typeof d === "string" ? d : d?.status || d?.message || "";
};

/** The shared-library entry for a voice id: searched by name (and voice_ids, where the API supports it). */
async function findShared(fetchImpl, key, v) {
  const terms = [v.name, ""].filter((t, i, a) => a.indexOf(t) === i);
  for (const search of terms) {
    for (let page = 0; page < 5; page++) {
      const q = new URLSearchParams({ page_size: "100", page: String(page), voice_ids: v.id });
      if (search) q.set("search", search);
      const r = await call(fetchImpl, key, "GET", `/shared-voices?${q}`);
      if (!r.ok) return { error: `shared-voices HTTP ${r.status} ${detail(r)}`.trim() };
      const list = Array.isArray(r.json?.voices) ? r.json.voices : [];
      const hit = list.find((x) => x?.voice_id === v.id);
      if (hit) return { owner: hit.public_owner_id, name: hit.name || v.name };
      if (!r.json?.has_more || !list.length) break;
    }
  }
  return { error: "not found in the shared Voice Library" };
}

export async function run({ env = process.env, fetchImpl = fetch, dryRun = false, log = console.log } = {}) {
  const key = env.ELEVENLABS_API_KEY?.trim();
  if (!key) {
    log("ELEVENLABS_API_KEY is not set.");
    return 1;
  }
  let bad = 0;
  for (const v of voicesToCheck(env)) {
    const label = `${v.id} ${v.name ? `"${v.name}" ` : ""}[${v.uses.join(", ")}]`;
    const have = await call(fetchImpl, key, "GET", `/voices/${encodeURIComponent(v.id)}`);
    if (have.ok) {
      log(`ok       ${label}`);
      continue;
    }
    if (have.status === 401) {
      log(`error    ${label}: HTTP 401 ${detail(have)} (check the API key and its permissions)`);
      return 1;
    }
    const shared = await findShared(fetchImpl, key, v);
    if (!shared.owner) {
      bad++;
      log(`missing  ${label}: ${shared.error}`);
      continue;
    }
    if (dryRun) {
      log(`would add ${label} (owner ${shared.owner})`);
      continue;
    }
    const add = await call(fetchImpl, key, "POST", `/voices/add/${encodeURIComponent(shared.owner)}/${encodeURIComponent(v.id)}`, { new_name: shared.name || v.name || v.id });
    if (!add.ok) {
      bad++;
      log(`failed   ${label}: add HTTP ${add.status} ${detail(add)}`.trim());
      continue;
    }
    const added = add.json?.voice_id;
    if (added && added !== v.id) {
      bad++;
      log(`added    ${label} but under a new id ${added}: set DENTVID_ELEVEN_VOICE_<LANG>_<F|M>=${added} or update src/dental/elevenlabs.ts`);
      continue;
    }
    const check = await call(fetchImpl, key, "GET", `/voices/${encodeURIComponent(v.id)}`);
    if (check.ok) log(`added    ${label}`);
    else {
      bad++;
      log(`failed   ${label}: added, but GET /v1/voices answers HTTP ${check.status}`);
    }
  }
  log(bad ? `${bad} voice(s) not usable.` : "Every voice is usable.");
  return bad ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run({ dryRun: process.argv.includes("--dry-run") }).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`error: ${e?.message ?? e}`);
      process.exit(1);
    },
  );
}
