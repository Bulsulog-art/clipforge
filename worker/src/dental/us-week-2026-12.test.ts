import { describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { BLOCKED_CLIPS, showableClip } from "../remotion/stock.js";
import { buildPostKit, trimClosing } from "../dentvid/post-kit.js";
import { brandsNotOffered, scanWorkerKnownMistakes } from "./known-mistakes-worker.js";
import { finalHashtags, writePostCopy } from "./copywriter.js";
import { captionProblems } from "./week.js";
import { questionKind, spreadQuestionKinds } from "./memory.js";
import { clinicProfileSchema } from "./profile.js";
import type { Topic } from "./strategist.js";

/**
 * US week review, 2026-12-01 (docs/KNOWN_MISTAKES.md KM-75..KM-80): one full
 * week for an internal US test clinic, made through the production week path
 * and rendered with its logo, then watched frame by frame and transcribed.
 * Every text below is verbatim from that week.
 */

const US = clinicProfileSchema.parse({
  name: "Brightwater Family Dental",
  city: "Raleigh",
  country: "US",
  language: "en",
  tone: "warm",
  address: "informal",
  services: ["Cleanings and exams", "Kids' dentistry", "Fillings and crowns", "Clear aligners", "Teeth whitening", "Root canals", "Night guards"],
  brandColor: "#1D4E6B",
  handle: "brightwaterdental",
  bookingUrl: "https://example.com/book",
});
const BOOK = "https://example.com/book";

const pexels = (id: number, slug: string) => ({ id, url: `https://www.pexels.com/video/${slug}/` });

describe("KM-75: a stock clip must show a dental object", () => {
  it("the camera bag that played behind 'Invisalign is a brand name.' is refused", () => {
    expect(showableClip(pexels(31741658, "compact-camera-in-protective-case-revealed-31741658"))).toBe(false);
  });

  it("the other non-dental results Pexels returned for the week's queries are refused", () => {
    for (const [id, slug] of [
      [10186783, "finger-touching-plasma-ball-10186783"],
      [6382040, "close-up-video-of-string-lights-6382040"],
      [9790184, "a-charging-port-9790184"],
      [40316890, "colorful-rotating-led-light-circle-close-up-40316890"],
      [17805792, "a-person-is-using-a-laptop-and-a-phone-17805792"],
    ] as const)
      expect(showableClip(pexels(id, slug)), slug).toBe(false);
  });

  it("the syringe clip behind the whitening video is refused by id and by its 'clinical setting' slug", () => {
    expect(BLOCKED_CLIPS.has(33590009)).toBe(true);
    expect(showableClip(pexels(33590009, "modern-dental-tools-in-a-clinical-setting-33590009"))).toBe(false);
    expect(showableClip({ id: 1, url: "https://www.pexels.com/video/modern-dental-tools-in-a-clinical-setting-1/" })).toBe(false);
  });

  it("a treatment in progress is a patient in shot: the whitening-lamp clip of the re-render is refused", () => {
    // 33337555: an in-office whitening lamp over a patient's chin and lips, picked once the syringe clip was refused.
    expect(showableClip(pexels(33337555, "professional-teeth-whitening-procedure-closeup-33337555"))).toBe(false);
    expect(showableClip(pexels(33504472, "close-up-of-woman-s-dental-checkup-procedure-33504472"))).toBe(false);
  });

  it("a family brushing together is a stranger's face: refused (week 2, cleaning video, Pexels 7490794)", () => {
    expect(showableClip(pexels(7490794, "mother-teaching-her-son-how-to-brush-his-teeth-7490794"))).toBe(false);
    expect(showableClip(pexels(7477067, "elderly-man-brushing-his-teeth-7477067"))).toBe(false);
  });

  it("the dental object clips the week did show still pass", () => {
    expect(showableClip(pexels(7607238, "toothpaste-on-a-toothbrush-7607238"))).toBe(true);
    expect(showableClip(pexels(7593908, "putting-toothpaste-on-a-toothbrush-7593908"))).toBe(true);
    expect(showableClip(pexels(2, "clear-aligner-case-on-a-table-2"))).toBe(true);
    expect(showableClip(pexels(3, "dental-floss-on-a-white-surface-3"))).toBe(true);
  });
});

/** The five captions as the copywriter wrote them (before the kit). */
const CAPTIONS = [
  "A routine cleaning and exam usually takes 45 to 60 minutes, and most of that time goes to the cleaning itself.\n\nThe rest is the exam, and often X-rays. Part of the hour is yours too, so jot down your questions before you sit down.\n\nNext time you're due, ask us anything at your checkup, or book a visit using the link in our bio: https://example.com/book 🙂",
  "A first dental visit is usually calmer and shorter than you might picture. Comfort comes first, and the rest builds from there.\n\nVisits for kids commonly run about 30 to 45 minutes. Early on, the focus is on meeting the dentist, sitting in the chair, and getting used to the room.\n\nIf you have questions about what to expect, ask us at your next checkup, or book a visit using the link in our bio: https://example.com/book 🦷",
  "Cracked a tooth or loosened a filling on a nut or candy? Stop chewing, keep any piece that broke off, and call your dentist soon, even if it doesn't hurt.\n\nUntil you're seen, rinse with plain water and chew on the other side. If you notice pain or swelling, call sooner. A rough edge or a bite that feels off is worth a call too.\n\nHave it looked at by your own dentist soon rather than waiting for your routine checkup. If you have questions, we're happy to talk them through. You can book a visit with Brightwater Family Dental in Raleigh using the link in our bio: https://example.com/book 🦷",
  "Invisalign is one brand of clear aligners. Clear aligners are the whole category, and there are many brands in it.\n\nSo every Invisalign set is a clear aligner, but not every clear aligner is Invisalign. Either way, your dentist plans your set. 🦷\n\nCurious which kind would suit you? Ask us at your next checkup, or book a visit with the link in our bio: https://example.com/book",
  "Give your newly whitened teeth a day or two before that coffee. ☕\n\nThey can pick up color more easily right now, so water is the easy choice for the moment.\n\nHave questions about caring for your smile after whitening? Ask at your next checkup, or book a visit here: https://example.com/book\n\nIf any sensitivity gets worse, have your own dentist take a look soon, calmly, without waiting for a routine visit.",
];

const INVITATION = /\b(book|ask us|ask at|send us|message|link in our bio|happy to talk)\b/i;

describe("KM-76: one closing invitation and one booking link per post", () => {
  for (const [i, caption] of CAPTIONS.entries()) {
    it(`video ${i + 1}: the kit's own invitation is the only one, and the link appears once`, () => {
      const kit = buildPostKit({ caption, hashtags: ["brightwaterdental"] }, US);
      const paras = kit.instagram.split(/\n\s*\n/);
      // Body paragraphs (before the kit's closing line) carry no invitation.
      const body = paras.slice(0, paras.indexOf(kit.cta));
      expect(body.length, kit.instagram).toBeGreaterThan(0);
      for (const p of body) expect(p, kit.instagram).not.toMatch(INVITATION);
      expect(kit.instagram.split(BOOK).length - 1).toBe(1);
      expect(kit.instagram).not.toMatch(/link in our bio/);
      // The first paragraph is never touched.
      expect(kit.instagram.startsWith(caption.split("\n\n")[0])).toBe(true);
    });
  }

  it("a warning-sign sentence stays, even next to an invitation", () => {
    expect(trimClosing(CAPTIONS[2], "en", BOOK)).toMatch(/Have it looked at by your own dentist soon rather than waiting for your routine checkup\.$/);
    expect(trimClosing(CAPTIONS[4], "en", BOOK)).toMatch(/without waiting for a routine visit\.$/);
  });

  it("a question that only leads into the invitation goes with it", () => {
    expect(trimClosing(CAPTIONS[3], "en", BOOK)).not.toMatch(/Curious which kind/);
    expect(trimClosing(CAPTIONS[4], "en", BOOK)).not.toMatch(/Have questions about caring/);
  });

  it("without the clinic's booking link the old rule holds (a link paragraph the kit cannot re-add stays)", () => {
    expect(trimClosing("A.\n\nBook online: https://x.example/book", "en")).toContain("https://");
    expect(trimClosing("A.\n\nBook a check-up today.", "en")).toBe("A.");
  });

  it("Türkiye is untouched (it gets no link; its closing points to the viewer's own dentist)", () => {
    const tr = "Süt dişi de yer tutar.\n\nBir sonraki kontrolünüzde hekiminize sorabilirsiniz.";
    expect(trimClosing(tr, "tr", BOOK)).toBe(trimClosing(tr, "tr"));
  });
});

describe("KM-77: no brand name the practice does not offer", () => {
  it("finds Invisalign in the hook and the cards of a 'Clear aligners' practice", () => {
    expect(brandsNotOffered("Everyone calls them Invisalign. Are they, though?", US.services)).toEqual(["Invisalign"]);
    expect(brandsNotOffered("Invisalign: One brand of clear aligners", US.services)).toEqual(["Invisalign"]);
  });

  it("the caption is sent back too", () => {
    expect(captionProblems(CAPTIONS[3], undefined, "US", US).join(" ")).toMatch(/KM-77/);
  });

  it("allows the brand when the practice lists it, and never flags 'crest' or 'zoom'", () => {
    expect(brandsNotOffered("Invisalign treatment", ["Invisalign"])).toEqual([]);
    expect(brandsNotOffered("The bone crest heals first. Zoom in on the gumline.", US.services)).toEqual([]);
    expect(brandsNotOffered("A sensitivity toothpaste can help.", US.services)).toEqual([]);
  });

  it("drops #invisalign from the tags of a practice that does not offer it", () => {
    expect(finalHashtags(["clearaligners", "invisalign"], US)).toEqual(["brightwaterdental", "clearaligners"]);
    expect(finalHashtags(["clearaligners", "invisalign"], { ...US, services: ["Invisalign"] })).toContain("invisalign");
  });
});

const CRACKED =
  "You feel a crunch, and something's off. Stop chewing, spit it out gently, and look at what came out. Keep any piece that broke off. If something broke, a filling feels loose, or your bite's off, call your dentist soon. Even if it doesn't hurt. Call sooner if there's pain or swelling. Until then, rinse with plain water and chew on the other side. A rough edge counts too.";

describe("KM-78: a dangling 'Even if…' sentence in the narration", () => {
  it("is sent back (heard once it joins the next sentence: 'Even if it doesn't hurt, call sooner if there's pain')", () => {
    const hits = scanWorkerKnownMistakes({ narration: CRACKED }, "en").filter((h) => h.id === "KM-78");
    expect(hits.map((h) => h.line)).toEqual(["Even if it doesn't hurt."]);
  });

  it("the clause joined to its sentence passes, and so does a full sentence that opens with 'Even if'", () => {
    const fixed = CRACKED.replace("call your dentist soon. Even if it doesn't hurt.", "call your dentist soon, even if it doesn't hurt.");
    expect(scanWorkerKnownMistakes({ narration: fixed }, "en").filter((h) => h.id === "KM-78")).toEqual([]);
    expect(scanWorkerKnownMistakes({ narration: "Even if it doesn't hurt, a rough edge is worth a call." }, "en").filter((h) => h.id === "KM-78")).toEqual([]);
  });
});

describe("KM-79: 'calmly' copied from the prompt", () => {
  it("is sent back in the caption", () => {
    const hits = scanWorkerKnownMistakes({ caption: CAPTIONS[4] }, "en").filter((h) => h.id === "KM-79");
    expect(hits).toHaveLength(1);
  });

  it("the copywriter is no longer told 'calmly', 'their own dentist' or to add a booking invitation outside Türkiye", async () => {
    const systems: string[] = [];
    const users: string[] = [];
    const client = {
      chat: {
        completions: {
          create: async (req: { messages: { role: string; content: string }[] }) => {
            systems.push(req.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n"));
            users.push(req.messages.filter((m) => m.role === "user").map((m) => m.content).join("\n"));
            return { choices: [{ message: { content: JSON.stringify({ caption: "A crown covers most of the tooth.", hashtags: ["crowns", "raleigh", "dentist"] }) } }] };
          },
        },
      },
    } as unknown as OpenAI;
    const topic = { title: "Cracked tooth", pillar: "education", question: "What to do?", hook: "Bit down on a nut…", service: "Fillings and crowns" } as Topic;
    await writePostCopy(client, US, topic);
    expect(systems[0]).not.toMatch(/soft, calm invitation/);
    expect(systems[0]).toMatch(/Do not end with an invitation to book/);
    expect(systems[0]).toMatch(/have it checked soon/);
    expect(systems[0]).toMatch(/never write the words "calm" or "calmly"/); // KM-79, and KM-89 ("staying calm")
    expect(users[0]).not.toContain(BOOK);
    // Türkiye keeps its own wording.
    await writePostCopy(client, clinicProfileSchema.parse({ ...US, country: "TR", language: "tr" }), topic);
    // KM-191 (owner decision 2026-12-07): "hekiminiz", never "kendi hekiminiz".
    expect(systems[1]).toMatch(/their dentist \("hekiminiz", never "kendi hekiminiz"\)/);
    expect(systems[1]).toMatch(/have it looked at by their dentist soon/);
    expect(systems[1]).not.toMatch(/their own dentist/);
  });
});

describe("KM-80: two 'how long does it take' videos in one week", () => {
  const t = (title: string, question: string, extra: Record<string, unknown> = {}) => ({ title, question, ...extra });
  const week = [
    t("How long a cleaning and exam really takes", "How long does a dental cleaning and exam take, and what happens during that time?"),
    t("What to expect at your child's dental visit", "How long do kids' dentist appointments take, and what happens in them?"),
    t("Holiday nougat and a cracked tooth", "What should you do if you bite into hard holiday candy or nuts and crack a tooth or loosen a filling?"),
    t("Invisalign vs. clear aligners", "Are clear aligners the same thing as Invisalign?"),
    t("Coffee after whitening", "What should you do (and avoid) after teeth whitening, and how long do results last?"),
    t("Night guards", "Why do I wake up with a sore jaw?"),
  ];

  it("names the kind", () => {
    expect(questionKind(week[0].question)).toBe("duration");
    expect(questionKind(week[1].question)).toBe("duration");
    expect(questionKind(week[2].question)).toBeUndefined();
    expect(questionKind("Wie oft sollte man eine PZR machen?")).toBe("frequency");
  });

  it("the second one moves behind the spares; it is still there when they run out", () => {
    const out = spreadQuestionKinds(week);
    expect(out.map((x) => x.title)).toEqual([week[0], week[2], week[3], week[4], week[5], week[1]].map((x) => x.title));
    expect(out).toHaveLength(week.length);
  });

  it("a clinic's own suggestion never moves", () => {
    const out = spreadQuestionKinds([week[0], { ...week[1], request: 0 }, week[2]]);
    expect(out[1].title).toBe(week[1].title);
  });
});

describe("KM-83: \"your dentist's own\" on the practice's own card", () => {
  it("is sent back; the plain wording passes", () => {
    expect(scanWorkerKnownMistakes({ screen: ["Follow your dentist's own aftercare instructions first."] }, "en").map((h) => h.id)).toContain("KM-83");
    expect(scanWorkerKnownMistakes({ screen: ["The aftercare instructions you were given come first."] }, "en").map((h) => h.id)).not.toContain("KM-83");
  });
});
