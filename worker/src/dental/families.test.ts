import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { serviceFamilies, spreadServiceFamilies, type FamilyTopic } from "./families.js";
import { spreadQuestionKinds } from "./memory.js";
import { produceWeek } from "./week.js";
import type { ScenePlan } from "../remotion/scene-plan.js";
import type { ClinicProfile } from "./profile.js";
import type { Topic } from "./strategist.js";

/**
 * KM-92: never two videos of one treatment in a week, under any service, unless the clinic asked
 * for them. The first Practice week (2026-12-02) made "Why a crown often follows a root canal"
 * (service "crowns") and "Is a root canal really painful?" (service "root canal treatment") as
 * videos 2 and 6 of seven. Those two titles and services are verbatim; the other topics below are
 * written for these tests, in the shape the strategist plans them (the week plus two spares).
 */

const t = (title: string, service: string, question = `${title}?`, extra: Partial<Topic> = {}): Topic => ({ title, service, question, hook: `${title}…`, pillar: "education", ...extra });
const fams = (x: FamilyTopic) => serviceFamilies(x);

/** The services of the first Practice week's clinic (practice-week-2026-12.test.ts). */
const CROWN_AFTER_RCT = t("Why a crown often follows a root canal", "crowns", "Why do I need a crown after a root canal?");
const RCT_PAIN = t("Is a root canal really painful?", "root canal treatment", "Does a root canal hurt?");

/** What the produceWeek loop makes: the topics in order until `want` are made (all of them pass here). */
const made = <T>(order: T[], want: number) => order.slice(0, want);
/** No family twice among the made topics. */
const repeats = (topics: FamilyTopic[]) => {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const x of topics)
    for (const f of fams(x)) {
      if (seen.has(f)) out.push(`${f}: "${seen.get(f)}" and "${x.title}"`);
      else seen.set(f, x.title ?? "");
    }
  return out;
};

describe("which treatment a topic is about", () => {
  it("KM-92: the crown video is a root-canal video too", () => {
    expect(fams(CROWN_AFTER_RCT)).toEqual(expect.arrayContaining(["root canal", "crowns and bridges"]));
    expect(fams(RCT_PAIN)).toEqual(["root canal"]);
  });

  it("names the treatment in every pipeline language", () => {
    const rootCanal: FamilyTopic[] = [
      { service: "Kanal tedavisi", title: "Kanal tedavisi acıtır mı?" },
      { service: "Endodontie", title: "Tut eine Wurzelbehandlung weh?" },
      { service: "Endodoncia", title: "¿Duele un tratamiento de conducto?" },
      { service: "Endodontie", title: "Un traitement de canal fait-il mal ?" },
      { service: "Endodonzia", title: "La devitalizzazione fa male?" },
      { service: "Endodontia", title: "Tratamento de canal dói?" },
      { service: "Leczenie kanałowe", title: "Czy leczenie kanałowe boli?" },
      { service: "根管治療", title: "根管治療は痛い？" },
      { service: "علاج العصب", title: "هل علاج العصب مؤلم؟" },
    ];
    for (const x of rootCanal) expect(fams(x), x.title).toContain("root canal");
    expect(fams({ service: "Zirkonyum kaplama", title: "Kron mu, köprü mü?" })).toContain("crowns and bridges");
    expect(fams({ service: "Implantologie", title: "Wie lange hält ein Implantat?" })).toEqual(["implants"]);
    expect(fams({ service: "インプラント", title: "ブリッジとインプラントの違い" })).toEqual(expect.arrayContaining(["implants", "crowns and bridges"]));
    expect(fams({ service: "Şeffaf plak", title: "Şeffaf plak günde kaç saat takılır?" })).toEqual(["orthodontics"]);
    expect(fams({ service: "Diş taşı temizliği", title: "Diş taşı neden olur?" })).toContain("cleaning");
    expect(fams({ service: "Wybielanie zębów", title: "Czy wybielanie niszczy szkliwo?" })).toContain("whitening");
  });

  it("everyday words are not treatments: chewing gum, 'most people', 'needs' in Arabic", () => {
    expect(fams({ service: "Check-ups", title: "Is sugar-free gum good for teeth?" })).not.toContain("gums");
    expect(fams({ service: "Check-ups", title: "What most people miss when brushing" })).not.toContain("crowns and bridges");
    // يحتاج ("needs") contains the letters of تاج ("crown").
    expect(fams({ service: "فحص", title: "متى يحتاج طفلك إلى زيارة الطبيب؟" })).not.toContain("crowns and bridges");
  });

  it("a service no family names is its own family; a topic with nothing is none", () => {
    expect(fams({ service: "Sedation dentistry", title: "Nervous about the chair?" })).toEqual(["service:sedation dentistry"]);
    expect(fams({ service: " Sedation Dentistry ", title: "What happens on the day?" })).toEqual(["service:sedation dentistry"]);
    expect(fams({ title: "Hello" })).toEqual([]);
  });
});

/** The first Practice week's shape: seven videos and two spares, the root-canal pair at 2 and 6 as made. */
const PRACTICE_PLAN: Topic[] = [
  t("A first tooth and the first dental visit", "children's dentistry"),
  CROWN_AFTER_RCT,
  t("Lunch with aligners in", "clear aligners"),
  t("Bleeding when you floss", "gum disease treatment"),
  t("Coffee after whitening", "teeth whitening"),
  RCT_PAIN,
  t("How long an implant takes", "dental implants", "How long does an implant take?"),
  // spares
  t("What happens at a cleaning", "cleanings and exams"),
  t("A filling that feels high", "fillings"),
];

describe("a seven-video Practice week", () => {
  it("KM-92: the second root-canal video goes behind the spares; seven videos, no treatment twice", () => {
    expect(repeats(made(PRACTICE_PLAN, 7))).not.toEqual([]); // the week as it was made
    const order = spreadServiceFamilies(PRACTICE_PLAN);
    expect(order).toHaveLength(PRACTICE_PLAN.length);
    expect(order.at(-1)).toBe(RCT_PAIN);
    expect(made(order, 7)).toHaveLength(7);
    expect(repeats(made(order, 7))).toEqual([]);
    // Otherwise the strategist's order stands.
    expect(order.slice(0, 5)).toEqual([PRACTICE_PLAN[0], PRACTICE_PLAN[1], PRACTICE_PLAN[2], PRACTICE_PLAN[3], PRACTICE_PLAN[4]]);
  });

  it("with the question-kind spread (KM-80) as produceWeek applies both", () => {
    const order = spreadServiceFamilies(spreadQuestionKinds(PRACTICE_PLAN));
    expect(repeats(made(order, 7))).toEqual([]);
  });
});

describe("a five-video Starter week", () => {
  const PLAN: Topic[] = [
    t("Your implant isn't done on day one", "Dental implants"),
    t("Whitening and sensitivity", "Teeth whitening", "Does whitening make teeth sensitive?"),
    t("Bridge or implant?", "Dental implants", "Should I get a bridge or an implant?"),
    t("Bleeding gums after brushing", "Gum care"),
    t("A child's first visit", "Children's dentistry"),
    // spares
    t("Tartar you can't brush away", "Hygienist cleaning"),
    t("Clear aligners at night", "Clear aligners"),
  ];

  it("two implant videos: the second waits behind the spares", () => {
    expect(repeats(made(PLAN, 5))).toEqual([expect.stringMatching(/^implants:/)]);
    const order = spreadServiceFamilies(PLAN);
    expect(repeats(made(order, 5))).toEqual([]);
    expect(made(order, 5).map((x) => x.title)).toEqual([PLAN[0], PLAN[1], PLAN[3], PLAN[4], PLAN[5]].map((x) => x.title));
    expect(order.at(-1)).toBe(PLAN[2]);
  });

  it("a topic the reviewers turn down: the next spare is still a new treatment", () => {
    const order = spreadServiceFamilies(PLAN);
    // The produceWeek loop skips a rejected topic and takes the next: here the fourth is turned down.
    const tried = order.filter((x) => x !== order[3]);
    expect(repeats(made(tried, 5))).toEqual([]);
  });
});

describe("what the clinic asked for, and what the week already has", () => {
  it("a clinic's own suggestion never moves and takes its treatment; the planner's own topic on it waits", () => {
    const asked = t("Root canal or extraction?", "root canal treatment", "Should I save the tooth?", { request: 0 });
    const order = spreadServiceFamilies([asked, CROWN_AFTER_RCT, t("Coffee after whitening", "teeth whitening"), t("Bleeding when you floss", "gum disease treatment")]);
    expect(order[0]).toBe(asked);
    expect(order.at(-1)).toBe(CROWN_AFTER_RCT);
  });

  it("two suggestions on the same treatment are both made where the clinic put them", () => {
    const a = t("Root canal or extraction?", "root canal treatment", "q?", { request: 0 });
    const b = t("Root canal aftercare", "root canal treatment", "q?", { request: 1 });
    const other = t("Coffee after whitening", "teeth whitening");
    expect(spreadServiceFamilies([a, b, other])).toEqual([a, b, other]);
  });

  it("a top-up skips the treatments this week's earlier videos covered", () => {
    const earlier = [{ title: "Is a root canal really painful?", service: "root canal treatment" }];
    const order = spreadServiceFamilies([CROWN_AFTER_RCT, t("Coffee after whitening", "teeth whitening"), t("Bleeding when you floss", "gum disease treatment")], earlier);
    expect(order.map((x) => x.title)).toEqual(["Coffee after whitening", "Bleeding when you floss", CROWN_AFTER_RCT.title]);
  });

  it("never short: when every spare repeats a treatment too, the repeats come back one per treatment", () => {
    // A clinic with three services and a seven-video week.
    const svc = ["Implants", "Whitening", "Cleaning"];
    const plan = Array.from({ length: 9 }, (_, i) => t(`Topic ${i + 1}`, svc[i < 5 ? 0 : i < 7 ? 1 : 2]));
    const order = spreadServiceFamilies(plan);
    expect(order).toHaveLength(9);
    expect(new Set(order)).toEqual(new Set(plan));
    // Round one: one of each; round two: one of each left; then the rest.
    expect(order.slice(0, 3).map((x) => x.service)).toEqual(["Implants", "Whitening", "Cleaning"]);
    expect(order.slice(3, 6).map((x) => x.service)).toEqual(["Implants", "Whitening", "Cleaning"]);
    expect(order.slice(6).map((x) => x.service)).toEqual(["Implants", "Implants", "Implants"]);
  });

  it("deterministic: the same plan gives the same order", () => {
    expect(spreadServiceFamilies(PRACTICE_PLAN)).toEqual(spreadServiceFamilies([...PRACTICE_PLAN]));
  });
});

/**
 * produceWeek itself: the strategist's topics (week + 2 spares) through the hook editor, the
 * writer and the reviewers (all fakes), rendered in order until the week is full. The rendered
 * titles are what the clinic gets.
 */
describe("produceWeek makes one video per treatment", () => {
  const SLOW = 30_000;
  const US: ClinicProfile = {
    name: "Desert Bloom Family Dental",
    city: "Phoenix",
    country: "US",
    language: "en",
    tone: "warm",
    address: "informal",
    services: ["cleanings and exams", "fillings", "crowns", "teeth whitening", "clear aligners", "dental implants", "children's dentistry", "gum disease treatment", "root canal treatment"],
  };

  /** One plan per topic, every line its own so no check sends a video back as an echo of another. */
  function plan(topic: Topic, n: number): ScenePlan {
    const word = ["Plain", "Simple", "Small", "Steady", "Quiet", "Clear", "Gentle", "Easy", "Calmer"][n % 9];
    return {
      title: topic.title,
      aspect: "9:16",
      theme: "editorial",
      music: "none",
      scenes: [
        { kind: "hook", text: topic.hook, seconds: 3 },
        { kind: "statement", text: `${word} answers about ${topic.service} help patients plan their visit.`, seconds: 4 },
        { kind: "list", heading: `${word} steps`, items: [`Note it (${n})`, `Ask at your visit (${n})`, `Follow the advice (${n})`], seconds: 5 },
        { kind: "cta", text: `${word} question about ${topic.service}? Ask at your next visit.`, seconds: 3 },
      ],
      voiceover: { text: `${word} start number ${n}: ${topic.title}. Patients often ask about ${topic.service}. Write the question down and bring it to your next visit, where it can be checked properly. Good notes make the visit quicker, and the answer you get then fits your own teeth instead of a general rule that may not apply.`, voice: "nova" },
    } as ScenePlan;
  }

  function fakeClient(topics: Topic[]) {
    let n = 0;
    return {
      chat: {
        completions: {
          create: async (req: { messages: { role: string; content: string }[] }) => {
            const system = req.messages[0].content;
            const user = req.messages[1].content;
            let body: unknown = {};
            if (system.startsWith("You plan short educational videos")) body = { topics };
            else if (system.startsWith("You write scene plans")) {
              const title = user.match(/Topic: (.*?)\. It answers/)![1];
              body = plan(topics.find((x) => x.title === title)!, n++);
            } else if (system.startsWith("You review") || system.startsWith("You are a careful general dentist")) body = { verdict: "pass", issues: [] };
            else if (system.startsWith("You write the Instagram")) body = { caption: `A short note for patients of ${US.name}, number ${n}.`, hashtags: ["dentist", "phoenix", "teeth"] };
            return { choices: [{ message: { content: JSON.stringify(body) } }] };
          },
        },
      },
    } as unknown as OpenAI;
  }

  it(
    "a top-up after an earlier run made a root-canal video this week: the crown-after-root-canal topic waits",
    async () => {
      const plan4 = [CROWN_AFTER_RCT, PRACTICE_PLAN[4], PRACTICE_PLAN[3], PRACTICE_PLAN[7]];
      const rendered: string[] = [];
      await produceWeek(
        { client: fakeClient(plan4), render: async (_p, topic) => (rendered.push(topic.title), `/tmp/${rendered.length}.mp4`) },
        US,
        // jobs.ts passes this week's stored videos in the history (weekOf = the Monday the week is for).
        { count: 2, today: new Date("2026-11-28T18:00:00Z"), history: [{ title: RCT_PAIN.title, service: RCT_PAIN.service, question: RCT_PAIN.question, weekOf: "2026-11-30" }] },
      );
      expect(rendered).toEqual([PRACTICE_PLAN[4].title, PRACTICE_PLAN[3].title]);
    },
    SLOW,
  );

  for (const want of [5, 7]) {
    it(
      `${want} videos: the strategist's root-canal pair becomes one root-canal video and a spare`,
      async () => {
        // The pair at 2 and 3 of the plan, so both would be inside a five-video week as planned.
        const plan9 = [PRACTICE_PLAN[0], CROWN_AFTER_RCT, RCT_PAIN, ...PRACTICE_PLAN.slice(2, 5), PRACTICE_PLAN[6], PRACTICE_PLAN[7], PRACTICE_PLAN[8]].slice(0, want + 2);
        const rendered: string[] = [];
        const week = await produceWeek(
          { client: fakeClient(plan9), render: async (_p, topic) => (rendered.push(topic.title), `/tmp/${rendered.length}.mp4`) },
          US,
          { count: want, today: new Date("2026-11-28T18:00:00Z") },
        );
        const readyTopics = week.filter((v) => v.status === "ready").map((v) => v.topic);
        expect(readyTopics).toHaveLength(want);
        expect(repeats(readyTopics)).toEqual([]);
        expect(rendered).toContain(CROWN_AFTER_RCT.title);
        expect(rendered).not.toContain(RCT_PAIN.title);
      },
      SLOW,
    );
  }
});
