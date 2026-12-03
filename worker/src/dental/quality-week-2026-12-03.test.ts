import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { droppedHedges, narrationOrder, softenedProhibitions } from "./claims.js";
import { captionProblems, scriptBrief, softScriptProblems } from "./week.js";
import { writePostCopy } from "./copywriter.js";
import { upcomingObservances } from "./calendar.js";
import { balanceShapes, type Topic } from "./strategist.js";
import { subtitleCues, wrap } from "./subtitles.js";
import { clinicProfileSchema } from "./profile.js";
import { buildPostKit, endsAsking, postKitProblems, shortsTitle } from "../dentvid/post-kit.js";
import * as postKit from "../dentvid/post-kit.js";
import type { ScenePlan } from "../remotion/scene-plan.js";

/**
 * The paid test week of 2026-12-03 (a fictional US practice, "Maple Grove
 * Dental", Columbus OH, English, informal). An independent review of the five
 * videos found the mistakes below; every text here is verbatim from the saved
 * week (qweek/week/v1-v5.json). Register: docs/KNOWN_MISTAKES.md KM-101 to KM-124.
 */

const US = clinicProfileSchema.parse({
  name: "Maple Grove Dental",
  city: "Columbus",
  country: "US",
  language: "en",
  tone: "warm",
  address: "informal",
  services: ["Teeth cleaning", "Fillings", "Crowns", "Dental implants", "Teeth whitening"],
});
const codes = (hits: { id: string }[]) => hits.map((h) => h.id);

describe("KM-101: a root-canal tooth is not hollow, and it does not dry out", () => {
  const screen = ["Before: A tooth with a live nerve", "After: A hollow tooth that's drier and weaker"];
  const narration = "A root canal saves your tooth, but it doesn't rebuild it. Inside, it's hollow now, and usually drier and weaker than before.";
  const caption = "The tooth is hollow inside now and usually drier and weaker than before.";

  it("catches the card, the narration and the caption of v3", () => {
    expect(codes(scanWorkerKnownMistakes({ screen: [screen[1]] }, "en", narration, "US"))).toContain("KM-101");
    expect(codes(scanWorkerKnownMistakes({ narration }, "en", undefined, "US"))).toContain("KM-101");
    expect(codes(scanWorkerKnownMistakes({ caption }, "en", narration, "US"))).toContain("KM-101");
  });

  it("leaves the correct account, and 'hollow' outside a root canal, alone", () => {
    const good = "A root canal saves your tooth: the canals are cleaned, filled and sealed. A crown often helps because the tooth has lost structure.";
    expect(codes(scanWorkerKnownMistakes({ narration: good }, "en", undefined, "US"))).not.toContain("KM-101");
    expect(codes(scanWorkerKnownMistakes({ narration: "Chocolate bunnies are hollow, so bite gently." }, "en", undefined, "US"))).not.toContain("KM-101");
  });

  it("the hedge check reads past the card's label: 'After: A hollow tooth…' against '…usually drier…'", () => {
    expect(droppedHedges([screen[1]], "Inside, it's hollow now, and usually drier and weaker than before.", "en")).toEqual([
      { line: "After: A hollow tooth that's drier and weaker", spoken: "Inside, it's hollow now, and usually drier and weaker than before." },
    ]);
    // A hedge in the label itself still counts as the card's hedge.
    expect(droppedHedges(["Usually: drier and weaker than before"], "It's usually drier and weaker than before.", "en")).toEqual([]);
  });

  it("the writer is told what a root-canal tooth is (smallest prompt change; its effect is not proven at zero cost)", () => {
    const brief = scriptBrief(US, { title: "Why a crown often follows a root canal", pillar: "procedure", question: "Why does a tooth often need a crown after a root canal?", hook: "Root canal done, pain gone. Now a crown?", service: "Crowns" });
    expect(brief).toMatch(/the canals are cleaned, filled and sealed, so the tooth is never "hollow" or "empty", and "it dries out \/ gets brittle" is outdated/);
    expect(brief).toMatch(/until the final crown or filling is on, go easy chewing on that side/);
  });
});

describe("KM-102: outside Türkiye the practice is the viewer's dentist", () => {
  const card = "Pain or swelling that keeps getting worse? Call your own dentist soon.";
  const spoken = "If pain or swelling keeps getting worse, call your own dentist soon.";

  it("catches v4's card and narration in a US week", () => {
    expect(codes(scanWorkerKnownMistakes({ screen: [card] }, "en", undefined, "US"))).toContain("KM-102");
    expect(codes(scanWorkerKnownMistakes({ narration: spoken }, "en", undefined, "US"))).toContain("KM-102");
  });

  it("is Türkiye's required wording there, and 'have it checked soon' passes everywhere", () => {
    expect(codes(scanWorkerKnownMistakes({ narration: spoken }, "en", undefined, "TR"))).not.toContain("KM-102");
    expect(codes(scanWorkerKnownMistakes({ narration: "If pain or swelling keeps getting worse, have it checked soon." }, "en", undefined, "US"))).not.toContain("KM-102");
  });

  it("the writers are told so outside Türkiye, and Türkiye keeps its own wording", async () => {
    const topic: Topic = { title: "Implant recovery", pillar: "aftercare", question: "What does implant recovery feel like?", hook: "The morning after your implant surgery…", service: "Dental implants" };
    expect(scriptBrief(US, topic)).toMatch(/Never "your own dentist" or "their own dentist": this clinic is the viewer's dentist/);
    expect(scriptBrief({ ...US, country: "TR", language: "tr" }, topic)).toMatch(/looked at by their own dentist soon/);
  });
});

describe("KM-103: inflamed gums are not 'nothing wrong'", () => {
  const caption = "A sting at the gumline during a cleaning often means your gums are inflamed, not that something is wrong with you.";

  it("catches v1's caption, and the caption check sends it back", () => {
    expect(codes(scanWorkerKnownMistakes({ caption }, "en", undefined, "US"))).toContain("KM-103");
    expect(captionProblems(caption, undefined, "US", US).join(" ")).toMatch(/KM-103/);
  });

  it("leaves a plain reassurance about something else alone", () => {
    expect(codes(scanWorkerKnownMistakes({ caption: "Feeling pressure during a cleaning is normal; tell your hygienist if it stings." }, "en", undefined, "US"))).not.toContain("KM-103");
  });

  it("the copywriter is told not to reassure that way (prompt change; effect not proven at zero cost)", async () => {
    const systems: string[] = [];
    const client = {
      chat: {
        completions: {
          create: async (req: { messages: { role: string; content: string }[] }) => {
            systems.push(req.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n"));
            return { choices: [{ message: { content: JSON.stringify({ caption: "Gums can sting during a cleaning.", hashtags: ["gumhealth", "teethcleaning", "columbusdentist"] }) } }] };
          },
        },
      },
    } as unknown as OpenAI;
    await writePostCopy(client, US, { title: "Why a cleaning can sting", pillar: "education", question: "Why does a cleaning sting?", hook: "That sting at your gumline during a cleaning…", service: "Teeth cleaning" });
    expect(systems[0]).toMatch(/Never reassure that a symptom means nothing is wrong \("not that something is wrong with you"\)/);
  });
});

describe("KM-104 and KM-105: v2's narration and caption", () => {
  it("'means have your dentist look' and 'go gently on' are sent back", () => {
    const hits = scanWorkerKnownMistakes({ narration: "A sharp edge, pain when you bite, or a loose filling means have your dentist look soon. Enjoy the season, and go gently on the tough stuff." }, "en", undefined, "US");
    expect(codes(hits)).toEqual(expect.arrayContaining(["KM-104", "KM-105"]));
    expect(codes(scanWorkerKnownMistakes({ caption: "Hard or sticky holiday treats can stress a filling, so go gently on the tough stuff this season." }, "en", undefined, "US"))).toContain("KM-105");
  });

  it("the idioms they meant pass", () => {
    const fine = "By all means have a look in the mirror. A loose filling means it's time to have it checked. Go easy on the tough stuff.";
    expect(codes(scanWorkerKnownMistakes({ narration: fine }, "en", undefined, "US"))).not.toEqual(expect.arrayContaining(["KM-104"]));
    expect(codes(scanWorkerKnownMistakes({ narration: fine }, "en", undefined, "US"))).not.toContain("KM-105");
  });
});

describe("KM-106: the voice keeps the card's 'No'", () => {
  const lines = ["No vigorous rinsing", "No spitting", "No straws"];

  it("v4's 'go easy on rinsing, spitting and straws' under three 'No' cards is sent back once", () => {
    const found = softenedProhibitions(lines, "Your cheek feels puffy. For day one, go easy on rinsing, spitting and straws; they can disturb the healing spot.", "en");
    expect(found).toEqual([{ spoken: "For day one, go easy on rinsing, spitting and straws; they can disturb the healing spot.", lines }]);
  });

  it("a firm narration passes", () => {
    expect(softenedProhibitions(lines, "For day one, don't rinse hard, don't spit and don't use a straw.", "en")).toEqual([]);
  });
});

describe("KM-107: the narration follows the cards", () => {
  // v5 "Is teeth whitening bad for your teeth?", plan and narration verbatim.
  const v5 = {
    title: "t",
    aspect: "9:16",
    theme: "sunrise",
    music: "none",
    scenes: [
      { kind: "hook", text: "That zing the day after whitening…", seconds: 3 },
      { kind: "footage", source: { type: "stock", query: "teeth whitening tray" }, caption: "Whitening gel can make teeth sensitive for a while.", seconds: 4 },
      { kind: "compare", left: { label: "Usually", text: "Sensitivity that fades" }, right: { label: "Worth a call", text: "Pain that gets worse" }, seconds: 5 },
      { kind: "list", heading: "Ease the zing", items: ["Skip very hot or cold drinks", "Ask about sensitivity toothpaste", "Follow your dentist's directions"], seconds: 5 },
      { kind: "statement", text: "Done as your dentist directs, whitening is a safe, common treatment.", emphasis: ["safe"], seconds: 5 },
      { kind: "cta", text: "Send this to a friend who's thinking about whitening and worried about the zing.", seconds: 5 },
    ],
    voiceover: {
      text: "Cold water hits a tooth and it twinges. That's the gel, and for most people it fades. Skipping very hot or cold drinks helps, and sensitivity toothpaste can too. But pain that keeps getting worse is worth having your dentist look at soon. Whitening is a common, safe treatment when you follow the directions you're given. Know a nervous friend? Send this along.",
      voice: "onyx",
    },
  } as unknown as ScenePlan;

  it("v5 says the list's tips before the compare card's warning, the other way round from the screen", () => {
    // first: the card shown first on screen; second: the later card the voice says before it.
    expect(narrationOrder(v5.scenes as never, v5.voiceover!.text, "en")).toEqual({
      first: "Usually / Sensitivity that fades / Worth a call / Pain that gets worse",
      second: "Ease the zing / Skip very hot or cold drinks / Ask about sensitivity toothpaste / Follow your dentist's directions",
    });
    expect(softScriptProblems(v5, US).join(" ")).toMatch(/voice the scenes in the order they appear \(known mistake KM-107\)/);
  });

  it("r1: a card that matches two sentences equally well says nothing about the order", () => {
    const scenes = [
      { kind: "statement", text: "Brush gently along the gumline." },
      { kind: "statement", text: "Floss between your teeth." },
      { kind: "cta", text: "Ask us." },
    ];
    const narration = "Floss your teeth and brush every day. Brush gently along the gumline, twice a day. Then floss in between, once a day.";
    expect(narrationOrder(scenes as never, narration, "en")).toBeUndefined();
  });

  it("r1: the sentence that restates the hook is no card's sentence", () => {
    const scenes = [
      { kind: "hook", text: "Does whitening hurt enamel?" },
      { kind: "statement", text: "It lifts stains." },
      { kind: "statement", text: "Whitening is gentle on enamel." },
      { kind: "cta", text: "Ask us." },
    ];
    const narration = "Worried whitening hurts your enamel? It lifts stains, it does not remove enamel. Any sensitivity usually fades in a few days.";
    expect(narrationOrder(scenes as never, narration, "en")).toBeUndefined();
  });

  it("the same narration in the screen's order passes", () => {
    const inOrder = "Cold water hits a tooth and it twinges. That's the gel, and for most people it fades. But pain that keeps getting worse is worth having your dentist look at soon. Skipping very hot or cold drinks helps, and sensitivity toothpaste can too. Whitening is a common, safe treatment when you follow the directions you're given.";
    expect(narrationOrder(v5.scenes as never, inOrder, "en")).toBeUndefined();
  });
});

describe("KM-108: one label per card", () => {
  it("v4's 'Days after: Usually: …' is sent back; a qualifier in the sentence passes", () => {
    expect(codes(scanWorkerKnownMistakes({ screen: ["Days after: Usually: tender, swollen, a bit bruised."] }, "en", undefined, "US"))).toContain("KM-108");
    expect(codes(scanWorkerKnownMistakes({ screen: ["Days after: usually tender, swollen and a bit bruised."] }, "en", undefined, "US"))).not.toContain("KM-108");
    expect(codes(scanWorkerKnownMistakes({ screen: ["Usually: tender and a bit bruised"] }, "en", undefined, "US"))).not.toContain("KM-108");
  });
});

describe("the post kit (KM-110, KM-111, KM-112, KM-114, KM-118)", () => {
  const v4 = {
    caption:
      "After implant surgery, sore and swollen is usually what recovery feels like, not sharp pain. 🦷\n\nFor your first day, go easy on rinsing, spitting and straws, since they can disturb the healing spot. A little tenderness and bruising in the days after is common.\n\nIf pain or swelling keeps getting worse, have it checked soon, without waiting for your routine checkup. Tonight, set out some soft foods so tomorrow's meal is easy.",
    hashtags: ["maplegrovedental", "implantrecovery", "columbusdentist", "columbusohio"],
  };
  const v3 = {
    caption:
      "A root canal saves your tooth, but it doesn't rebuild it, which is why a crown often comes next.\n\nThe tooth is hollow inside now and usually drier and weaker than before. A crown can wrap the whole tooth, spread out the force of chewing, and seal the top. 🦷\n\nWhether your tooth needs one depends on the tooth itself, so it's a good question for your dentist.",
    hashtags: ["maplegrovedental", "rootcanal", "toothcare", "columbusohio"],
  };
  const warning = "If pain or swelling keeps getting worse, have it checked soon, without waiting for your routine checkup.";

  it("KM-110: with no booking link the warning sentence is kept", () => {
    const kit = buildPostKit(v4, US, { title: "What implant recovery usually feels like", slot: { index: 3, week: "2026-12-07" } });
    expect(kit.instagram).toContain(warning);
    expect(postKitProblems(kit, "US", v4.caption)).toEqual([]);
    // The invariant itself: a kit that lost the sentence is flagged.
    expect(postKitProblems({ ...kit, instagram: kit.instagram.replace(warning, "") }, "US", v4.caption).join(" ")).toMatch(/warning-sign sentence dropped/);
  });

  it.each([
    ["tr", "TR", "Kanama tekrar ediyorsa ya da şişlik artıyorsa, rutin kontrolü beklemeden kendi diş hekiminize gösterin."],
    ["tr", "DE", "Sızı dakikalarca sürüyorsa, kontrolü beklemeden hekiminize gösterin."],
    ["ar", "AE", "إذا استمر النزيف أو زاد التورم، اعرضه على طبيب الأسنان قريباً دون انتظار موعد الفحص الدوري."],
    ["ar", "SA", "إذا تكرر النزيف، افحصه قريبًا دون انتظار زيارتك الدورية."],
    // Review round 2: "don't wait" and "as soon as possible" as Turkish and Arabic say them.
    ["tr", "TR", "Kanama tekrar ediyorsa, rutin kontrolünüzü beklemeyin; diş hekiminize gösterin."],
    ["tr", "TR", "Şişlik artıyorsa en kısa sürede kontrol ettirin."],
    ["tr", "TR", "Ağrı geçmiyorsa vakit geçirmeden diş hekiminize gösterin."],
    ["ar", "AE", "إذا زاد الألم، افحصه في أقرب وقت ولا تنتظر موعد الفحص الدوري."],
    ["ar", "SA", "إذا زاد التورم فلا تنتظر الفحص الدوري واعرضه على طبيب الأسنان."],
  ])("KM-110 r1: the warning sentence stays in a %s post (%s), and losing it is flagged", (language, country, warn) => {
    const caption = `${language === "tr" ? "Diş eti kanaması çoğu zaman diş taşının işaretidir." : "نزيف اللثة غالبًا علامة على الجير."}\n\n${language === "tr" ? "Günlük fırçalama ve diş ipi diş etini rahatlatır." : "التنظيف اليومي بالفرشاة والخيط يريح اللثة."}\n\n${warn}`;
    const { trimClosing } = postKit;
    expect(trimClosing(caption, language)).toContain(warn);
    const profile = clinicProfileSchema.parse({ ...US, country, language, name: "Klinik" });
    const kit = buildPostKit({ caption, hashtags: ["klinik"] }, profile, { slot: { index: 0, week: "2026-12-07" } });
    expect(kit.instagram).toContain(warn);
    expect(postKitProblems({ ...kit, instagram: kit.instagram.replace(warn, "") }, country, caption).join(" ")).toMatch(/warning-sign sentence dropped/);
  });

  it("KM-110 r2: 'promptly' marks the warning sentence too", () => {
    const warn = "If pain keeps getting worse, have it checked promptly, before your next routine checkup.";
    const caption = `${v4.caption.split("\n\n")[0]}\n\n${warn}`;
    const kit = buildPostKit({ caption, hashtags: v4.hashtags }, US, { slot: { index: 3, week: "2026-12-07" } });
    expect(kit.instagram).toContain(warn);
    expect(postKitProblems({ ...kit, instagram: kit.instagram.replace(warn, "") }, "US", caption).join(" ")).toMatch(/warning-sign sentence dropped/);
  });

  it("KM-111: a caption that already sends the viewer to ask gets no second invitation", () => {
    expect(endsAsking(v3.caption, "en")).toBe(true);
    expect(endsAsking(v4.caption, "en")).toBe(false);
    const kit = buildPostKit(v3, US, { title: "Why a crown often follows a root canal", slot: { index: 2, week: "2026-12-07" } });
    expect(kit.instagram).not.toMatch(/send us a message|Ask us at your next visit|Questions about this/i);
  });

  it("KM-112: the five closings of a week are not all the same line", () => {
    const tails = new Set([0, 1, 2, 3, 4].map((index) => buildPostKit(v4, US, { slot: { index, week: "2026-12-07" } }).short.split("\n")[0].replace(/^.*?\.\s/, "")));
    expect(tails.size).toBeGreaterThan(1);
  });

  it("KM-114: the practice's own tag, then '#columbusdentist' and '#columbusohio', never '#dentistcolumbus'", () => {
    const kit = buildPostKit(v4, US, { slot: { index: 0, week: "2026-12-07" } });
    const tags = kit.instagram.split("\n").pop()!;
    expect(tags.startsWith("#maplegrovedental #columbusdentist #columbusohio")).toBe(true);
    expect(kit.instagram + kit.short).not.toMatch(/#dentistcolumbus/);
  });

  it("KM-118: a YouTube Shorts title of at most 100 characters, no hashtags", () => {
    const kit = buildPostKit(v4, US, { title: "What implant recovery usually feels like" });
    expect(kit.title).toBe("What implant recovery usually feels like");
    expect(shortsTitle("A sentence that is far too long for a Shorts title because it keeps going and going, well past the hundred characters allowed. #dentist").length).toBeLessThanOrEqual(100);
    expect(shortsTitle("Whitening and sensitivity #teethwhitening")).toBe("Whitening and sensitivity");
  });
});

describe("KM-116: a US holiday week is not briefed on turrón and Plätzchen", () => {
  it("US and Canada get their own sweets; Spain keeps turrón", () => {
    const angle = (c: string, l: string) => upcomingObservances(c, l, new Date("2026-12-10T12:00:00Z")).find((o) => o.id === "christmas-sweets")?.angle ?? "";
    for (const c of ["US", "CA"]) {
      expect(angle(c, "en")).toMatch(/candy canes, peanut brittle, toffee and caramels, popcorn kernels and nuts/);
      expect(angle(c, "en")).not.toMatch(/nougat|turr[oó]n|pl[äa]tzchen|torrone/i);
    }
    expect(angle("ES", "es")).toMatch(/turrón/);
  });
});

describe("KM-119: a week of hooks is not three moments, two of them opening on 'That'", () => {
  const week = [
    "That sting at your gumline during a cleaning…",
    "Bit into holiday nougat and something felt different?",
    "Root canal done, pain gone. Now a crown?",
    "The morning after your implant surgery…",
    "That zing the day after whitening…",
  ];
  const topics = week.map((hook, i): Topic => ({ title: `T${i}`, pillar: "education", question: "q?", hook, service: "s" }));

  it("swaps a hook for a near-equal alternative when one shape or one first word would repeat", () => {
    const ranked = new Map(week.map((hook, i) => [i, [{ hook, score: 5 }, { hook: i === 0 ? "Your gums sting at a cleaning: here's why." : `Alt ${i}.`, score: 4.5 }]]));
    const out = balanceShapes(topics, ranked).map((t) => t.hook);
    expect(out[0]).toBe("Your gums sting at a cleaning: here's why.");
    expect(out.filter((h) => /^That\b/.test(h))).toHaveLength(1);
  });

  it("keeps the week when no alternative is within a point", () => {
    const ranked = new Map(week.map((hook, i) => [i, [{ hook, score: 5 }, { hook: `Alt ${i}.`, score: 3 }]]));
    expect(balanceShapes(topics, ranked).map((t) => t.hook)).toEqual(week);
  });
});

describe("KM-120: subtitles break at phrases and change in the pauses", () => {
  it("re-wraps the week's worst line breaks", () => {
    expect(wrap("Tell your hygienist where it stings, when it sharpens, or if you need a break.", "en")).toBe("Tell your hygienist where it stings,\nwhen it sharpens, or if you need a break.");
    expect(wrap("Enjoy the season, and go gently on the tough stuff.", "en")).toBe("Enjoy the season,\nand go gently on the tough stuff.");
    expect(wrap("and sticky ones like caramel can tug at its edge.", "en")).toBe("and sticky ones like caramel\ncan tug at its edge.");
    expect(wrap("That's the gel, and for most people it fades.", "en")).toBe("That's the gel,\nand for most people it fades.");
    for (const line of wrap("Before your next cleaning, if the gumline worries you, think about what you'll say.", "en").split("\n")) expect(line.length).toBeLessThanOrEqual(42);
  });

  it("a cut inside a sentence (at its comma) lands in the breath there", () => {
    const text = "Hard things like nuts and brittle can chip a filling or crack a tooth, and sticky ones like caramel can tug at its edge.";
    const cues = subtitleCues(text, 8, [{ start: 0, end: 0.2 }, { start: 3.6, end: 3.95 }, { start: 7.8, end: 8 }], "en")!.cues;
    expect(cues).toHaveLength(2);
    expect(cues[0].end).toBeCloseTo(3.6, 3);
    expect(cues[1].start).toBeCloseTo(3.95, 3);
  });
});

describe("no false positives: the two new soft checks over the published samples and the baseline scripts", async () => {
  const { readFileSync } = await import("node:fs");
  const load = (f: string) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8")) as { id: string; status?: string; language: string; scenes: unknown[]; narration?: string }[];
  const published = load("published-samples.json").filter((s) => s.status !== "discarded");
  const baseline = load("baseline-scripts.json");
  // Review round 1: discarded samples were thrown out for other mistakes; their
  // order and qualifiers are normal, and narrationOrder misfired on two of them.
  const discarded = load("published-samples.json").filter((s) => s.status === "discarded");

  it("KM-107 r1: narrationOrder stays quiet on the discarded samples too", () => {
    const hits: string[] = [];
    for (const s of discarded) {
      const order = s.narration ? narrationOrder(s.scenes as never, s.narration, s.language) : undefined;
      if (order) hits.push(`${s.id}: ${order.first} | ${order.second}`);
    }
    expect(hits).toEqual([]);
    expect(discarded.filter((s) => s.language === "en").length).toBeGreaterThanOrEqual(4);
  });

  it("droppedHedges r1: no hit on any sample or baseline script (a label that is the qualifier counts; a card's own 'Çoğu kişide' keeps it)", async () => {
    const { screenLines } = await import("./rubric.js");
    const hits: string[] = [];
    for (const s of [...published, ...discarded, ...baseline]) {
      if (!s.narration) continue;
      const scenes = s.scenes as never as Parameters<typeof screenLines>[0];
      const hook = (s.scenes as { kind: string; text?: string }[]).find((sc) => sc.kind === "hook")?.text;
      for (const d of droppedHedges(screenLines(scenes).filter((x) => x !== hook), s.narration, s.language)) hits.push(`${s.id}: ${d.line} <= ${d.spoken}`);
    }
    expect(hits).toEqual([]);
  });

  it("KM-106 and KM-107 stay quiet on every published sample and baseline script", () => {
    const hits: string[] = [];
    for (const s of [...published, ...baseline]) {
      const narration = s.narration ?? "";
      if (!narration) continue;
      const scenes = s.scenes as { kind: string; text?: string; heading?: string; items?: string[] }[];
      const order = narrationOrder(scenes as never, narration, s.language);
      if (order) hits.push(`${s.id} order: ${order.first} | ${order.second}`);
      const screen = scenes.flatMap((sc) => [sc.text, sc.heading, ...(sc.items ?? [])]).filter((x): x is string => !!x);
      for (const f of softenedProhibitions(screen, narration, s.language)) hits.push(`${s.id} softened: ${f.spoken}`);
    }
    expect(hits).toEqual([]);
    expect(published.length + baseline.length).toBeGreaterThan(40);
  });
});

/**
 * Review round 1 of the fixes (2026-12-03): the first KM-101 and KM-103 were
 * word lists and sent back correct sentences in several languages, among them
 * the very sentences the writer brief now asks for. Every sentence below comes
 * from the reviewers' probes.
 */
describe("KM-101 r1: only the claim is sent back, never its correction, a myth hook or an anatomy word", () => {
  const km101 = (text: string, language: string, where: "narration" | "hook" = "narration") =>
    codes(scanWorkerKnownMistakes(where === "hook" ? { hook: text } : { narration: text }, language, "A root canal (Wurzelbehandlung, tratamiento de conducto, traitement de canal, kanal tedavisi, leczenie kanałowe, علاج العصب).", "US")).includes("KM-101");

  it.each([
    ["en", "After a root canal, the tooth doesn't become hollow: the canals are cleaned, filled and sealed."],
    ["en", "A root canal doesn't leave the tooth hollow or empty; the canals are filled and sealed."],
    ["en", "A root canal doesn't leave your tooth hollow: the canals are cleaned, filled and sealed."],
    ["en", "After a root canal the tooth isn't left hollow or empty; the canals are filled and sealed."],
    ["en", "A root canal does not leave a hollow tooth."],
    ["en", "Myth: a root-canal tooth dries out. In fact, the canals are filled and sealed."],
    ["en", "Myth: a root canal leaves the tooth hollow. In fact the canals are filled and sealed."],
    ["en", "Many people think a root-canal tooth is hollow, but the canals are filled and sealed."],
    ["en", "Inside every tooth is a hollow space that holds the pulp; a root canal cleans it out, then fills and seals it."],
    ["en", "the hollow space inside the tooth where the nerve sits is cleaned during a root canal."],
    ["es", "Tras la endodoncia, el diente no está vacío por dentro."],
    ["es", "Tras un tratamiento de conducto, el diente no queda hueco: los conductos se rellenan y sellan."],
    ["es", "Si se pierde el diente, el hueco se puede rellenar con un implante."],
    ["es", "En el tratamiento de conducto se rellena el hueco que dejó el nervio."],
    ["fr", "Après un traitement de canal, la dent ne devient pas creuse."],
    ["fr", "Après un traitement de canal, la dent ne reste pas creuse : les canaux sont remplis et scellés."],
    ["fr", "Le creux de la dent est obturé puis scellé."],
    ["pl", "Po leczeniu kanałowym ząb nie jest pusty w środku."],
    ["tr", "Kanal tedavisinden sonra dişin içi boş kalmaz."],
    ["tr", "Kanal tedavisinden sonra dişin içi boş kalmaz; kanallar doldurulup kapatılır."],
    ["tr", "Kanal tedavisinde içi boşaltılan kanallar temizlenip doldurulur."],
    ["de", "Der Wurzelkanal ist ein feiner Hohlraum im Inneren des Zahns."],
    ["de", "Im Inneren des Zahns liegt ein Hohlraum mit Nerv und Blutgefäßen; bei der Wurzelbehandlung wird er gereinigt und gefüllt."],
    ["de", "Nach der Wurzelbehandlung ist der Zahn nicht hohl: die Kanäle werden gefüllt."],
    ["ar", "في علاج العصب يتم تنظيف القنوات وتجفيفها ثم حشوها."],
    ["ar", "بعد علاج العصب السن ليس مجوفًا، فالقنوات تُحشى وتُغلق."],
    // Review round 2: Turkish formal negatives, anatomy lines, a treatment step, a worry being set up.
    ["tr", "Kanal tedavisinden sonra dişin içi boş kalmayacaktır."],
    ["tr", "Dişin içi boş kalmamaktadır, kanallar doldurulur."],
    ["tr", "Kanal tedavisinden sonra dişin içinin boş olmadığı unutulmamalıdır."],
    ["de", "Jeder Zahn ist innen hohl, dort sitzt der Nerv."],
    ["de", "Im Inneren ist der Zahn hohl, dort liegt das Zahnmark."],
    ["en", "Inside, every tooth is hollow: that is where the nerve lives."],
    ["en", "A root canal cleans out the hollow inside of the tooth."],
    ["en", "The canals are cleaned, dried out and sealed."],
    ["en", "Many patients worry the tooth turns hollow after a root canal, but the canals are filled and sealed."],
  ])("passes (%s): %s", (language, text) => {
    expect(km101(text, language)).toBe(false);
  });

  it.each([
    ["en", "Does a root canal leave your tooth hollow?"],
    ["de", "Ist ein wurzelbehandelter Zahn innen hohl?"],
    ["es", "¿Un diente con endodoncia queda hueco?"],
    ["en", "Think a root-canal tooth is hollow? Not quite: the canals are filled and sealed."],
  ])("a myth hook passes (%s): %s", (language, text) => {
    expect(km101(text, language, "hook")).toBe(false);
  });

  it.each([
    ["en", "Inside, it's hollow now, and usually drier and weaker than before."],
    ["en", "After a root canal, the tooth is hollow and dries out over time."],
    ["de", "Nach der Wurzelbehandlung ist der Zahn innen hohl und trocknet aus."],
    ["es", "Tras la endodoncia el diente queda hueco y más seco."],
    ["fr", "Après un traitement de canal, la dent devient creuse et se dessèche."],
    ["tr", "Kanal tedavisinden sonra dişin içi boş kalır."],
    ["pl", "Po leczeniu kanałowym ząb jest pusty w środku."],
    ["ar", "بعد علاج العصب يصبح السن مجوفًا."],
    // Review round 2: the narrowed forms still catch the claim.
    ["tr", "Kanal tedavisinden sonra dişin içi boş kalacaktır."],
    ["tr", "Kanal tedavisinden sonra dişin içi boş kalması normaldir."],
    ["en", "Inside, it's hollow now."],
    ["en", "The tooth is hollow inside now."],
    ["en", "After a root canal, the tooth is dried out."],
    ["en", "Without its nerve, the tooth gets dried out and brittle."],
    ["de", "Nach der Wurzelbehandlung ist der Zahn innen hohl."],
    ["de", "Der Zahn bleibt innen hohl, wenn der Nerv entfernt ist."],
  ])("still catches the claim (%s): %s", (language, text) => {
    expect(km101(text, language)).toBe(true);
  });
});

describe("KM-103 r1: only 'nothing is wrong' about the gums themselves, never aftercare or its own correction", () => {
  const km103 = (parts: { caption?: string; narration?: string; hook?: string }, language = "en") =>
    codes(scanWorkerKnownMistakes(parts, language, undefined, "US")).includes("KM-103");

  it.each([
    ["en", "Bleeding gums are common, but that doesn't mean nothing is wrong."],
    ["en", "Bleeding gums? Don't assume nothing's wrong: it's often early gum disease."],
    ["en", "Bleeding gums are common. That doesn't mean nothing is wrong: it's often early gum disease, and it usually improves with brushing."],
    ["en", "A little bleeding on the first day after an extraction is nothing to worry about."],
    ["en", "A little bleeding on the first day is nothing to worry about, so bite gently on the gauze."],
    ["en", "Your cheek may look swollen for a few days; that's nothing serious."],
    ["en", "Tender gums for a day or two after a deep cleaning are usually nothing serious."],
    ["en", "There's nothing wrong with asking your hygienist to go gentler on sore gums."],
    ["de", "Etwas Blut im Speichel am ersten Tag nach der Extraktion ist kein Grund zur Sorge."],
    ["fr", "Un léger saignement le premier jour après l'extraction, ce n'est rien de grave."],
    ["fr", "Des gencives qui saignent, ce n'est pas rien de grave."],
    ["es", "Que te sangren las encías no es nada normal: pide que te las revisen."],
    ["es", "El sangrado de encías no es nada que debas ignorar."],
    ["es", "Sangrar al cepillarte no es nada raro, pero no lo ignores: suele ser gingivitis."],
    ["es", "Un poco de sangrado al empezar con el hilo dental no es nada raro: suele indicar encías inflamadas."],
  ])("passes (%s): %s", (language, text) => {
    expect(km103({ caption: text }, language)).toBe(false);
    expect(km103({ narration: text }, language)).toBe(false);
  });

  it("a question hook passes", () => {
    expect(km103({ hook: "Inflamed gums: is nothing wrong?" })).toBe(false);
  });

  it.each([
    ["en", "A sting at the gumline during a cleaning often means your gums are inflamed, not that something is wrong with you."],
    ["en", "Puffy, inflamed gums are normal and nothing is wrong with you."],
    ["es", "Las encías inflamadas no significa que algo esté mal."],
  ])("still catches the reported shape (%s): %s", (language, text) => {
    expect(km103({ caption: text }, language)).toBe(true);
  });
});

describe("KM-101 and KM-103 r1: no hit on any fixture script, published or discarded", async () => {
  const { readFileSync } = await import("node:fs");
  type Fixture = { id: string; language: string; country?: string; scenes: Record<string, unknown>[]; narration?: string; caption?: string };
  const load = (f: string) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8")) as Fixture[];
  it("quiet on all 63", () => {
    const all = [...load("published-samples.json"), ...load("baseline-scripts.json")];
    const hits: string[] = [];
    for (const s of all) {
      const text = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(text) : v && typeof v === "object" ? Object.values(v).flatMap(text) : []);
      const hook = s.scenes.find((sc) => sc.kind === "hook")?.text as string | undefined;
      const screen = s.scenes.filter((sc) => sc.kind !== "hook").flatMap((sc) => text({ t: sc.text, h: sc.heading, i: sc.items, l: sc.left, r: sc.right, c: sc.caption }));
      for (const h of scanWorkerKnownMistakes({ hook, screen, narration: s.narration, caption: s.caption }, s.language, undefined, s.country ?? "US"))
        if (h.id === "KM-101" || h.id === "KM-103") hits.push(`${s.id} ${h.id} ${h.line}`);
    }
    expect(all.length).toBe(63);
    expect(hits).toEqual([]);
  });
});

describe("KM-101 r3: the anatomy exemption is fail-closed (recheck 2026-12-03 blocker)", () => {
  // The rule applies in a video about the treatment: the script mentions it somewhere.
  const context = { en: "What happens in a root canal.", de: "Was bei einer Wurzelbehandlung passiert." } as Record<string, string>;
  const scan = (narration: string, lang: string) =>
    codes(scanWorkerKnownMistakes({ narration }, lang, `${context[lang]} ${narration}`, lang === "de" ? "DE" : "US"));
  it.each([
    ["After a root canal, the inside of the tooth is hollow.", "en"],
    ["Once the nerve is removed, the tooth is hollow and brittle.", "en"],
    ["Without its nerve, the tooth is hollow.", "en"],
    ["With the pulp gone, your tooth is hollow inside.", "en"],
    ["After a root canal, your tooth is hollow inside.", "en"],
    ["Nach der Behandlung, ohne Nerv, ist der Zahn hohl.", "de"],
    ["Nach der Wurzelbehandlung ist der Zahn innen hohl.", "de"],
  ])("still catches %s", (line, lang) => {
    expect(scan(line, lang)).toContain("KM-101");
  });
  it.each([
    ["Jeder Zahn ist innen hohl, dort sitzt der Nerv.", "de"],
    ["Im Inneren ist der Zahn hohl, dort liegt das Zahnmark.", "de"],
    ["Inside, every tooth is hollow: that is where the nerve lives.", "en"],
    ["A root canal cleans out the hollow inside of the tooth.", "en"],
  ])("lets plain anatomy through: %s", (line, lang) => {
    expect(scan(line, lang)).not.toContain("KM-101");
  });
});
