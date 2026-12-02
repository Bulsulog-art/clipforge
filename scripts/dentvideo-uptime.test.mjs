// node --test scripts/dentvideo-uptime.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeHttp, judgeTls, daysLeft, withRetries, summarize, checks } from "./dentvideo-uptime.mjs";

test("pages and the shallow health check must answer 200", () => {
  assert.deepEqual(judgeHttp("page", 200, ""), { ok: true });
  assert.deepEqual(judgeHttp("page", 502, ""), { ok: false, detail: "HTTP 502" });
  assert.deepEqual(judgeHttp("page", 0, ""), { ok: false, detail: "no answer (network error or timeout)" });
});

test("worker: 200 with ok:true is up; 503 names the failing checks; 429 is inconclusive; 200 without ok:true is down", () => {
  assert.deepEqual(judgeHttp("worker", 200, JSON.stringify({ ok: true, checks: {} })), { ok: true });
  const body = JSON.stringify({ ok: false, checks: { heartbeat: { ok: false, detail: "no fresh heartbeat for: dentvid" }, dispatch: { ok: true }, queue: { ok: false, detail: "a job has been running for 2.5 h" } } });
  assert.deepEqual(judgeHttp("worker", 503, body), { ok: false, detail: "HTTP 503 (heartbeat: no fresh heartbeat for: dentvid; queue: a job has been running for 2.5 h)" });
  assert.equal(judgeHttp("worker", 429, "{}").ok, null);
  assert.equal(judgeHttp("worker", 200, "<html>").ok, false);
  assert.equal(judgeHttp("worker", 200, JSON.stringify({ ok: false })).ok, false);
});

test("liman: 401 without an apikey is up, 5xx and no answer are down", () => {
  assert.equal(judgeHttp("liman", 401, "").ok, true);
  assert.equal(judgeHttp("liman", 200, "").ok, true);
  assert.equal(judgeHttp("liman", 503, "").ok, false);
  assert.equal(judgeHttp("liman", 0, "").ok, false);
});

test("tls: 14 days or more is fine, fewer or unreadable is down", () => {
  const now = new Date("2026-12-02T00:00:00Z");
  assert.equal(daysLeft("Feb  6 10:02:47 2027 GMT", now), 66);
  assert.deepEqual(judgeTls("Feb  6 10:02:47 2027 GMT", now), { ok: true, detail: "66 days left" });
  assert.deepEqual(judgeTls("Dec 15 00:00:00 2026 GMT", now), { ok: false, detail: "expires in 13 days" });
  assert.equal(judgeTls("", now).ok, false);
});

test("retries: one pass is enough; down only when every attempt failed; inconclusive otherwise", async () => {
  const sleep = async () => {};
  const seq = (...r) => { let i = 0; return async () => r[Math.min(i++, r.length - 1)]; };
  const down = { ok: false, detail: "HTTP 502" };
  const up = { ok: true };
  const unsure = { ok: null, detail: "rate limited (inconclusive)" };
  assert.deepEqual(await withRetries(seq(down, down, up), { sleep }), up);
  assert.deepEqual(await withRetries(seq(down, down, down), { sleep }), down);
  assert.equal((await withRetries(seq(unsure, unsure, unsure), { sleep })).ok, null);
  assert.equal((await withRetries(seq(down, unsure, unsure), { sleep })).ok, null);
  assert.deepEqual(await withRetries(seq(unsure, down, down), { sleep }), down);
  let calls = 0;
  await withRetries(async () => (calls++, down), { sleep, attempts: 3 });
  assert.equal(calls, 3);
});

test("summary: any DOWN fails the run, inconclusive does not", () => {
  assert.equal(summarize([{ name: "a", ok: true }, { name: "b", ok: null, detail: "x" }]).code, 0);
  const s = summarize([{ name: "a", ok: true }, { name: "worker", ok: false, detail: "HTTP 503" }]);
  assert.equal(s.code, 1);
  assert.deepEqual(s.down, ["worker"]);
  assert.match(s.lines[1], /^DOWN worker - HTTP 503$/);
});

test("the probe covers the site, the worker, Liman and both certificates, and only reads", () => {
  const names = checks("https://dentvideo.com", "https://liman.bulsulabs.com").map((c) => c.name);
  assert.deepEqual(names, ["page /", "page /tr", "page /start", "api /api/health", "worker /api/health?worker=1", "liman auth", "tls dentvideo.com", "tls liman.bulsulabs.com"]);
});
