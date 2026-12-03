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
