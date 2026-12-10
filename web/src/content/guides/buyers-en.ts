import type { Guide } from "../dentvideo";

// English buyer-intent guides (US/UK first), 2026-11-23: agency vs software
// cost and effort, the ways to get patient education videos, video marketing
// for small practices, and the UK and US rules for patient education videos.
//
// Other providers appear only as categories (an agency, a stock video library,
// filming in-house); no competitor is named or described beyond that. The
// sourced comparison with other companies' published prices lives on the
// /videos answer pages (content/solutions/answers-en.ts), which these guides
// link to.
//
// Official texts read on 2026-11-23 with curl: GDC guidance on advertising
// (effective 30 September 2013) and on using social media (effective 27 June
// 2016); the CAP Code scope, Section 3 and Section 12 and the ASA's teeth
// whitening advice (16 September 2025); 45 CFR 164.501 and 164.508 via
// Cornell LII; the ADA Code with advisory opinions revised to October 2024.
// hhs.gov and ftc.gov refused automated requests that day, so those pages are
// not cited here; the US advertising rules guide covers the FTC.
// No statistics, no prices, no percentages (the content tests forbid them).

const GDC_ADVERTISING = { label: "General Dental Council: Guidance on advertising (effective from 30 September 2013)", url: "https://www.gdc-uk.org/standards-guidance/standards-and-guidance/gdc-guidance-for-dental-professionals/guidance-on-advertising" };
const GDC_SOCIAL = { label: "General Dental Council: Guidance on using social media (effective from 27 June 2016, PDF)", url: "https://www.gdc-uk.org/docs/default-source/guidance-documents/guidance-on-using-social-media" };
const CAP_SCOPE = { label: "ASA and CAP: Scope of the CAP Code (marketing on a business's own website and social media)", url: "https://www.asa.org.uk/type/non_broadcast/code_folder/scope-of-the-code.html" };
const CAP_03 = { label: "CAP Code, Section 3: Misleading advertising", url: "https://www.asa.org.uk/type/non_broadcast/code_section/03.html" };
const CAP_12 = { label: "CAP Code, Section 12: Medicines, medical devices, health-related products and beauty products", url: "https://www.asa.org.uk/type/non_broadcast/code_section/12.html" };
const ASA_WHITENING = { label: "ASA and CAP AdviceOnline: Dental: Teeth whitening (16 September 2025)", url: "https://www.asa.org.uk/advice-online/teeth-whitening.html" };
const HIPAA_MARKETING = { label: "45 CFR § 164.501: HIPAA Privacy Rule definitions, including “marketing” (eCFR text via Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.501" };
const HIPAA_AUTH = { label: "45 CFR § 164.508(a)(3): Authorization required for marketing (eCFR text via Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.508" };
const ADA_CODE_PDF = { label: "American Dental Association: Principles of Ethics and Code of Professional Conduct, advisory opinions revised to October 2024 (PDF)", url: "https://www.ada.org/-/media/project/ada-organization/ada/ada-org/files/about/2025_code_of_ethics_full.pdf" };
const ADA_CODE_PAGE = { label: "American Dental Association: Code of Ethics overview page", url: "https://www.ada.org/about/principles/code-of-ethics" };

const DATE = "2026-11-23";

const SMALL_PRACTICES: Guide = {
  locale: "en",
  slug: "dental-video-marketing-for-small-practices",
  category: "video",
  sample: "proper-brushing-technique",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Dental video marketing for small practices: a simple weekly plan that works without a marketing team",
  seoTitle: "Dental video marketing for small practices",
  seoDescription: "Dental video marketing for a small practice: which channels to start with, what to post, how much time it takes each week and what to avoid.",
  description: "How a small dental practice can market itself with short patient education videos: channels, topics, a weekly routine, what to avoid, how to tell if it works and who should make them.",
  h1: "Dental video marketing for small practices",
  intro:
    "Dental video marketing for a small practice means posting short, captioned patient education videos on a rhythm you can keep, usually two to five a week, on the one or two channels your patients use. You do not need a studio, a big budget or daily posts. You need useful topics, careful wording and a simple weekly routine.",
  takeaways: [
    "Start with one or two channels, such as Instagram and your Google Business Profile, rather than every platform at once.",
    "Make every video answer one question patients really ask, about a treatment you offer, in under a minute.",
    "A rhythm you can keep for a year matters more than volume. Batch the work into one short session a week.",
    "Keep discounts, testimonials, before-and-after promises and “painless” claims out: they are restricted in many markets.",
  ],
  sections: [
    {
      heading: "What does video marketing look like for a small dental practice?",
      paragraphs: [
        "For a small practice, video marketing is mostly patient education that happens to be public. A short clip answers a question your front desk hears every week: does whitening damage enamel, what happens at a first check-up, how to clean around an implant. People who are choosing a dentist watch it, recognize your name and colors, and get a feel for how you explain things.",
        "It is not a campaign, a viral trend or a discount. Those take time and budget a small team does not have, and in many countries they break health-advertising rules. Steady, calm, useful videos are cheaper to make and safer to post.",
      ],
    },
    {
      heading: "Which channels should a small practice start with?",
      paragraphs: [
        "Pick the one or two places your patients already look, post there consistently, and reuse the same vertical videos elsewhere when you have time:",
      ],
      list: [
        "Instagram Reels: where many local patients look a practice up. See [Instagram videos for dentists](guide:instagram-videos-for-dentists).",
        "Google Business Profile: what people see when they search for a dentist nearby. See [Google Business Profile for dentists](guide:google-business-profile-for-dentists).",
        "YouTube Shorts: the same videos, found through search for months. See [YouTube Shorts for dentists](guide:youtube-shorts-for-dentists).",
        "TikTok: worth it if your patients are younger and someone enjoys it. See [TikTok for dentists](guide:tiktok-for-dentists).",
        "Your website and waiting room screen: the same videos on treatment pages and in the practice.",
      ],
    },
    {
      heading: "What should the videos be about?",
      paragraphs: [
        "Start with the questions your team answers every week, then the treatments you offer, then the seasons: school starts, sports mouthguards, holiday sweets. One question per video keeps each one short and easy to find. Our [dental social media post ideas](guide:dental-social-media-post-ideas) and the [52-week content calendar](guide:dental-social-media-content-calendar) give you a year of topics, and the treatment guides cover [implants](guide:dental-implant-patient-education-videos), [whitening](guide:teeth-whitening-patient-education-videos) and [root canal](guide:root-canal-patient-education-videos) in detail.",
        "Only make videos about treatments you actually provide. A video about aligners from a practice that does not offer them sends patients elsewhere.",
      ],
    },
    {
      heading: "How much time does it take each week?",
      paragraphs: [
        "That depends almost entirely on who makes the videos. If you film and edit yourself, plan for a few hours a week, mostly in editing and captions. If a tool or an agency delivers finished videos, the regular work is watching, approving and posting. Either way, a fixed weekly slot works better than fitting it in between patients:",
      ],
      ordered: true,
      list: [
        "Monday: decide or receive the week's topics.",
        "Tuesday: the dentist watches each video and approves it or asks for a change.",
        "Wednesday: schedule the approved videos with their captions for the rest of the week.",
        "Every day: one person checks comments and messages and answers privately where needed.",
        "Once a month: look at which questions came up and feed them into next month's topics.",
      ],
      after: [
        "Two to five videos a week is a realistic range for most small practices; our guide on [how often a dental practice should post](guide:how-often-should-a-dental-practice-post) explains how to choose.",
      ],
    },
    {
      heading: "What should a small practice avoid?",
      paragraphs: [
        "Most problems come from copying what works in other industries. A practice account is advertising in most countries, so the restricted claims are the same as in a printed ad:",
      ],
      list: [
        "Promises and absolutes: “guaranteed results”, “painless”, “permanent”.",
        "Superlatives and comparisons: “the top dentist in town”.",
        "Prices and discounts used as a lure, and giveaways.",
        "Before-and-after promises and patient testimonials.",
        "Any patient, or patient information, without written consent for that specific use. See [patient consent for dental social media](guide:patient-consent-dental-social-media).",
      ],
      after: [
        "The rules differ by country: see the [UK](guide:patient-education-videos-uk-dental-practices) and [US](guide:patient-education-videos-us-dental-practices) guides for patient education videos, and paste any caption into the free [“Is my post allowed?” checker](checker:) before you post.",
      ],
    },
    {
      heading: "How do you know if it is working?",
      paragraphs: [
        "Not by views alone. A local practice does not need a large audience; it needs the right few hundred people nearby to recognize it. Look at signals that relate to patients rather than reach:",
      ],
      list: [
        "New patients who mention a video, or ask about a topic you posted.",
        "Profile visits, website clicks and calls from your Google Business Profile.",
        "Saves and shares, which show a video was useful enough to keep.",
        "Fewer repeated questions at the front desk once a video answers them.",
      ],
      after: [
        "Give it a few months before judging. Video marketing for a practice works through familiarity, and familiarity builds slowly.",
      ],
    },
    {
      heading: "Should you do it yourself, hire help or use software?",
      paragraphs: [
        "Do it yourself if someone on the team enjoys filming and has protected time for it. Hire an agency if you also want ads, comment replies and on-site filming handled. Use software if the job is a steady supply of educational videos and time is what you lack. Our comparisons of [the five ways to get patient education videos](video:ways-to-make-dental-patient-education-videos) and of [agency or software, with the cost and effort of each](guide:dental-video-marketing-agency-or-software) go through each in detail.",
        "[DentVideo](landing:) is built for small practices in that last group. Every Monday it delivers five finished, narrated and captioned videos in your colors and logo, on treatments you offer, with every script software-checked for clinical accuracy and advertising rules. The dentist approves each one and posts it. The sample above is a real DentVideo video for a demo clinic, and you can [see a free preview of your own videos](start:) before choosing a plan.",
      ],
    },
  ],
  faq: [
    { q: "Is video marketing worth it for a small dental practice?", a: "It can be, if the videos are useful and regular. Short answers to patients' questions help people nearby get to know you before they book. It works over months, not days, and it should never rely on discounts or promises." },
    { q: "How many videos should a small practice post?", a: "No platform requires a number. Two to five a week, kept up for a year, works better for most small practices than daily posting followed by silence." },
    { q: "Does a small practice need to be on TikTok?", a: "No. Start where your patients already look, usually Instagram and your Google Business Profile. Add TikTok or YouTube Shorts later by reusing the same vertical videos." },
    { q: "Can we do video marketing without anyone on camera?", a: "Yes. Narrated explainers, hands-only demonstrations and text-led videos work well. If you use an AI voice, never present it as a real dentist speaking." },
    { q: "What does it cost?", a: "Filming yourself costs your team's time. An agency charges a retainer for people's hours. Software charges a monthly subscription for a set output. DentVideo's two plans are listed on its homepage, with no minimum term." },
  ],
};

const UK_PRACTICES: Guide = {
  locale: "en",
  slug: "patient-education-videos-uk-dental-practices",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Patient education videos for UK dental practices: what the GDC guidance and the CAP Code mean for each video",
  seoTitle: "Patient education videos for UK dental practices",
  seoDescription: "What GDC guidance and the CAP Code mean for a UK dental practice's patient education videos: claims, GDC numbers, whitening, Botox, consent, a checklist.",
  description: "For UK dental practices posting patient education videos: when they count as advertising, what GDC guidance requires, the CAP Code basics, consent and a pre-post checklist.",
  h1: "Patient education videos for UK dental practices",
  intro:
    "UK dental practices can post patient education videos freely, but each one counts as practice publicity. The GDC expects it to be accurate, balanced and not misleading, naming GDC numbers and NHS or private status where its guidance requires. The CAP Code covers claims on your own website and social media, and patients need explicit consent before appearing.",
  takeaways: [
    "Treat every video and caption on a practice account as advertising: the CAP Code covers marketing on a business's own website and social media.",
    "GDC guidance asks for accurate, balanced information, claims backed by facts and no unjustified expectations about results.",
    "When you promote a treatment on social media, say it may not suit everyone and depends on an assessment.",
    "Prescription-only treatments, such as anti-wrinkle injections, may not be advertised to the public under the CAP Code.",
    "Patients, their records and their stories need explicit consent for that specific use.",
  ],
  sections: [
    {
      heading: "Does a patient education video count as advertising in the UK?",
      paragraphs: [
        "Usually, yes. The CAP Code's scope includes marketing communications by businesses on their own websites, or in other non-paid-for space online under their control, that are directly connected with the supply of their services. A practice's Instagram, TikTok or YouTube account is space under its control, and a video about a treatment you offer is connected with supplying it, however educational the tone.",
        "The General Dental Council looks at it from the other side. Its guidance on advertising says that whenever you or your practice produce information containing your name, you are responsible for checking that it is correct. So the safe working assumption is simple: every video and caption is practice publicity, judged by the GDC guidance and the CAP Code. Our [UK dental advertising rules guide](guide:dental-advertising-rules-uk-gdc-asa) covers both in more depth; this page applies them to patient education videos.",
      ],
    },
    {
      heading: "What does the GDC guidance on advertising require?",
      paragraphs: [
        "The guidance on advertising (effective from 30 September 2013) builds on standard 1.3.3 of the Standards for the Dental Team: advertising and information you produce must be accurate, not misleading, and follow the GDC's guidance on ethical advertising. For information that contains your name, it asks you to:",
      ],
      list: [
        "keep information current and accurate;",
        "include your GDC registration number;",
        "use clear language that patients are likely to understand;",
        "back up claims with facts and avoid ambiguous statements;",
        "avoid statements likely to create an unjustified expectation about the results you can achieve;",
        "make clear in advertisements and practice publicity whether the practice is NHS, mixed or wholly private.",
      ],
      after: [
        "Two further points matter for video. If you promote services on social networking sites, the guidance says you must make clear that the treatment may not be appropriate for every patient and depends on a satisfactory assessment. And titles matter: a dentist who is not on a GDC specialist list must not use titles that imply specialist status, such as “orthodontist” or “periodontist”, or say they “specialise in” a treatment. Phrases such as “special interest in” are the accepted alternative.",
        "In practice, many practices add the dentist's GDC number to the caption whenever a video names them, keep NHS or private status in the profile and on the website, and end treatment videos with a line such as “Whether this suits you depends on an assessment.”",
      ],
    },
    {
      heading: "What does the CAP Code mean for educational videos?",
      paragraphs: [
        "The CAP Code rules most likely to touch a dental video are short. Section 3 says marketing must not materially mislead, and that marketers must hold documentary evidence before making claims that consumers are likely to regard as objective. Section 12 adds health-specific rules:",
      ],
      list: [
        "Rule 12.1: objective claims must be backed by evidence, where relevant trials on people.",
        "Rule 12.2: marketers must not discourage essential treatment, though accurate and responsible general information about a condition may be given.",
        "Rule 12.6: no false claims that a product can treat disease, restore a function or change appearance.",
        "Rule 12.12: prescription-only medicines and prescription-only medical treatments may not be advertised to the public. This is why a practice cannot promote anti-wrinkle injections by name in its videos.",
      ],
      after: [
        "Whitening is the treatment where videos most often cross the line. The ASA's advice on teeth whitening (updated 16 September 2025) says performance claims need robust evidence, that results should not be promised fast or after one use unless substantiated, and that long-term results should not be claimed from evidence of short-term whitening. Our [teeth whitening patient education videos](guide:teeth-whitening-patient-education-videos) guide shows wording that stays factual.",
      ],
    },
    {
      heading: "Which wording is risky, and what is safer?",
      paragraphs: [
        "Most problems sit in a single phrase. The table shows common ones in UK dental videos and calmer wording that gives the same information.",
      ],
      table: {
        caption: "UK patient education videos: risky wording and safer alternatives",
        columns: ["Risky wording", "Why it is a problem", "Safer wording"],
        rows: [
          ["“Painless implants”", "An unjustified expectation about results (GDC) and an unsubstantiated claim (CAP Code)", "“Implants are placed under local anaesthetic. We'll talk you through what to expect.”"],
          ["“Instant whitening, eight shades whiter”", "Speed and shade claims need robust evidence (ASA whitening advice)", "“Whitening can lighten natural teeth. How much varies, and we'll check your teeth first.”"],
          ["“Our orthodontist explains”, for a dentist not on the specialist list", "Implies specialist status (GDC guidance on titles)", "“Our dentist, who has a special interest in orthodontics, explains”"],
          ["“Book Botox with your check-up”", "Advertises a prescription-only treatment to the public (CAP 12.12)", "Leave it out of public videos; discuss it in a consultation"],
          ["“Perfect teeth for everyone”", "Ignores that treatment depends on an assessment (GDC social media point)", "“Whether this suits you depends on an assessment.”"],
        ],
        note: "Examples for illustration, not a complete list. Check the current GDC guidance and CAP Code before you rely on them.",
      },
    },
    {
      heading: "How do you handle patients and consent on camera?",
      paragraphs: [
        "The GDC's guidance on using social media (effective from 27 June 2016) says you must not post information about patients that could identify them, must be careful not to share identifiable information without their explicit consent, and should specify to the patient how exactly the information will be used. It also warns that several pieces of anonymised information together can identify someone.",
        "For video, that means no patients in the background, no screens or appointment books in shot, no radiographs or photos that could be linked to a person, and no patient stories without explicit, written consent for that specific use. Health information is also special category data under UK GDPR. Our guide to [patient consent for dental social media](guide:patient-consent-dental-social-media) has a consent form checklist. Educational videos that use models, diagrams or narration need no patient data at all.",
      ],
    },
    {
      heading: "What should a UK practice check before posting each video?",
      paragraphs: [],
      ordered: true,
      list: [
        "Is every factual claim something you could support with evidence if asked?",
        "Does the video avoid promising results, speed or permanence?",
        "If a dentist is named, is their GDC registration number in the caption, and is their title accurate?",
        "If it promotes a treatment, does it say the treatment may not suit everyone and depends on an assessment?",
        "Does it mention or show any prescription-only treatment? If so, take it out.",
        "Is there any patient, patient information or identifiable detail in the frame or the caption without explicit consent?",
        "Is your NHS, mixed or private status clear on the profile or website the video points to?",
      ],
      after: [
        "Paste the caption or script into the free [“Is my post allowed?” checker](checker:), choose the UK, and it will mark each sentence with the reason and a calmer wording. It is a filter, not legal advice.",
      ],
    },
    {
      heading: "How does DentVideo handle the UK rules?",
      paragraphs: [
        "[DentVideo](landing:) writes each week's five patient education videos with the GDC guidance and the CAP Code in mind, then software-checks every script and caption for commonly restricted claims and for clinical accuracy before you see it. It uses no patients and needs no patient data. The dentist approves every video and posts it, so adding a GDC number or a practice-specific line stays in your hands.",
        "For how this compares with filming yourself, a library or an agency, see [the five ways to get patient education videos](video:ways-to-make-dental-patient-education-videos). You can [see a free preview of your own videos](start:) before choosing a plan. More UK and US guides are on the [guides page](guides:).",
      ],
    },
  ],
  faq: [
    { q: "Do I need to put my GDC number on social media videos?", a: "The GDC's guidance on advertising says information that contains your name should include your GDC registration number. If a video or caption names a dentist, the simplest way to meet that is to add the number to the caption." },
    { q: "Can a UK dental practice post videos about teeth whitening?", a: "Yes, as factual education. Avoid speed, shade and long-lasting claims you cannot support with robust evidence; the ASA's whitening advice lists rulings against such claims. Make clear that suitability depends on an assessment." },
    { q: "Can we mention anti-wrinkle injections in our videos?", a: "Not as a promoted treatment. CAP Code rule 12.12 says prescription-only medicines and prescription-only medical treatments may not be advertised to the public. Discuss them in a consultation instead." },
    { q: "Is an educational video exempt from the CAP Code?", a: "Not automatically. The Code covers a business's marketing on its own website and social media where it is connected with supplying its services. A treatment video on a practice account usually is." },
    { q: "Is this legal advice?", a: "No. It is general information based on the GDC guidance and the CAP Code as read on the review date. Check the current texts, or ask your indemnity provider, before relying on it." },
  ],
  sources: [GDC_ADVERTISING, GDC_SOCIAL, CAP_SCOPE, CAP_03, CAP_12, ASA_WHITENING],
};

const US_PRACTICES: Guide = {
  locale: "en",
  slug: "patient-education-videos-us-dental-practices",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Patient education videos for US dental practices: HIPAA, state board advertising rules and the ADA Code",
  seoTitle: "Patient education videos for US dental practices",
  seoDescription: "What HIPAA, state dental board advertising rules and the ADA Code mean for a US dental practice's patient education videos, with a pre-post checklist.",
  description: "For US dental practices posting patient education videos: when HIPAA authorization is needed, what state board rules usually cover, the ADA Code on authorship, and a checklist.",
  h1: "Patient education videos for US dental practices",
  intro:
    "US dental practices can post general patient education videos without any HIPAA authorization, because they use no patient information. HIPAA matters the moment a real patient appears or is identifiable. Beyond that, your state dental board's advertising rules and, for ADA members, the ADA Code apply: no false or misleading claims and honest disclosure of authorship.",
  takeaways: [
    "A general education video that uses no patient information needs no HIPAA authorization; featuring a patient for marketing does.",
    "Sending your own patients a video about their treatment is generally a treatment communication, not marketing, unless a third party pays you to send it.",
    "State dental boards set their own advertising rules, so read your board's rules on misleading claims, specialty titles, fees and testimonials.",
    "The ADA Code treats health content published under a dentist's name without truthful disclosure of source and authorship as misleading.",
  ],
  sections: [
    {
      heading: "Does HIPAA apply to patient education videos?",
      paragraphs: [
        "HIPAA's Privacy Rule protects patients' health information, not dental topics. A narrated video explaining how to floss, what a crown is or what to expect after an extraction contains no protected health information, so it needs no authorization, however widely you post it.",
        "The Rule's definition of marketing (45 CFR 164.501) is a communication about a product or service that encourages people to buy or use it. Under 45 CFR 164.508(a)(3), a covered entity needs a patient's written authorization for any use or disclosure of protected health information for marketing, with narrow exceptions such as face-to-face communication. So the question for each video is not “is this marketing?” but “does it use anything about a real patient?”",
        "The same definition excludes communications for a patient's own treatment, for example recommending treatment or describing a service the practice provides, unless the practice receives payment from a third party for sending them. Sending a root canal patient your aftercare video before their appointment generally falls on that side of the line.",
      ],
    },
    {
      heading: "When do you need a patient's written HIPAA authorization?",
      paragraphs: ["Whenever a video or caption uses a real patient's information to promote the practice. Common cases:"],
      list: [
        "A patient's face, voice, smile or hands in the video, including in the background.",
        "Their story, quote or thank-you, even without a name.",
        "Radiographs, intraoral photos or scans that could be linked to them.",
        "Tagging, naming or otherwise confirming that someone is a patient, including in replies to comments and reviews.",
        "Sending patients a video about another company's product because that company pays you.",
      ],
      after: [
        "Our guide to [patient consent for dental social media](guide:patient-consent-dental-social-media) covers what a HIPAA authorization for marketing should say, and [how to respond to negative dental reviews](guide:how-to-respond-to-negative-dental-reviews-hipaa) covers the reply trap. Videos built from models, diagrams and narration avoid the question entirely.",
      ],
    },
    {
      heading: "What do state dental board advertising rules usually cover?",
      paragraphs: [
        "Each state's dental practice act and board rules set their own advertising requirements, and they differ. Read your own board's rules before you rely on any summary. In general terms they commonly address:",
      ],
      list: [
        "False, misleading or deceptive claims, including claims about results.",
        "Specialty announcements: who may call themselves a specialist, and how general dentists may describe their services.",
        "Advertised fees and discounts, and the disclosures that must go with them.",
        "Testimonials and endorsements, and when they need a disclaimer.",
        "Which licensed dentist is responsible for the advertisement.",
      ],
      after: [
        "Our [US dental advertising rules guide](guide:dental-advertising-rules-us) quotes the rules of three large states, Texas, Florida and California, and the federal FTC rules that apply on top of them. Patient education videos that make no offers, show no prices and use no testimonials stay clear of most of these provisions. Two further US questions have guides of their own: [captions and disability law](guide:captions-for-dental-videos-ada-accessibility), and [Spanish patient education videos](guide:spanish-dental-patient-education-videos) for practices with Spanish-speaking patients.",
      ],
    },
    {
      heading: "What does the ADA Code say about educational content?",
      paragraphs: [
        "The ADA Principles of Ethics and Code of Professional Conduct bind ADA members, and its wording is a useful benchmark for everyone. Section 5.F says no dentist shall advertise or solicit patients in any form of communication, including social media, in a manner that is false or misleading in any material respect. Four advisory opinions matter for videos:",
      ],
      list: [
        "5.F.1, published communications: a dental health article or message published under a dentist's byline without truthful disclosure of its source and authorship is a misleading representation.",
        "5.F.2, examples of false or misleading: statements that create an unjustified expectation about results, or claim superior quality without reasonable substantiation.",
        "5.F.7, social media: claims that a product or service is safe and effective need scientific support. The Code gives unsubstantiated statements about fluoride as an example, and requires paid partnerships to be disclosed.",
        "5.I, general practitioners: general dentists may announce the services they provide, but must avoid implying specialization.",
      ],
      after: [
        "5.F.1 is the one practices overlook. If a video was written by an agency or software, do not present it as the dentist's own work, for example “Dr. Lee explains”, unless the dentist wrote or genuinely reviewed it. “Reviewed by Dr. Lee” is fine when it is true.",
      ],
    },
    {
      heading: "Which wording is risky, and what is safer?",
      paragraphs: ["Most problems sit in one phrase. Common ones in US dental videos, and calmer wording that keeps the information:"],
      table: {
        caption: "US patient education videos: risky wording and safer alternatives",
        columns: ["Risky wording", "Why it is a problem", "Safer wording"],
        rows: [
          ["“Painless root canals”", "An unjustified expectation about results (ADA 5.F.2; state misleading-advertising rules)", "“Done under local anesthetic. We'll explain what to expect.”"],
          ["“The safest whitening in town”", "A superiority claim that needs substantiation", "“Professional whitening starts with a check of your teeth and gums.”"],
          ["“Fluoride is toxic, so we avoid it”", "An unsubstantiated safety claim (ADA 5.F.7)", "Stay with mainstream guidance; answer fluoride questions in person"],
          ["“Our implant specialist”, for a general dentist", "Implies specialization (ADA 5.H and 5.I; state specialty rules)", "“Our general dentist, who places implants”"],
          ["“Look at Maria's new smile!”", "Identifies a patient for marketing (HIPAA authorization needed)", "Use a model or animation, or get written authorization first"],
        ],
        note: "Examples for illustration, not a complete list. Your state board's rules decide what applies to you.",
      },
    },
    {
      heading: "What should a US practice check before posting each video?",
      paragraphs: [],
      ordered: true,
      list: [
        "Does the video or caption use any real patient's information? If yes, is there a signed HIPAA authorization for this use?",
        "Is every factual claim supported by mainstream evidence?",
        "Does it avoid promising results, comfort or permanence?",
        "Does it avoid superiority claims and specialist titles the dentist cannot use in your state?",
        "If it mentions a fee or discount, does it meet your state board's disclosure rules? Better: leave prices out of education videos.",
        "Is authorship honest: does it avoid presenting someone else's script as the dentist's own words?",
        "If a vendor paid for a mention, is the paid partnership disclosed?",
      ],
      after: [
        "Paste the caption or script into the free [“Is my post allowed?” checker](checker:), choose the US, and it will mark each sentence with the reason and a calmer wording. It is a filter, not legal advice.",
      ],
    },
    {
      heading: "How does DentVideo fit the US rules?",
      paragraphs: [
        "[DentVideo](landing:) never asks for patient information, so the videos it makes contain no protected health information. Each week's five patient education videos are written with the ADA Code and FTC rules in mind, and every script and caption is software-checked for commonly restricted claims and clinical accuracy before you see it. The dentist approves every video and posts it, and the site says plainly that scripts are written by software and narrated by a synthetic voice, which keeps authorship honest.",
        "For how this compares with filming yourself, a library or an agency, see [the five ways to get patient education videos](video:ways-to-make-dental-patient-education-videos) and [dental video marketing for small practices](guide:dental-video-marketing-for-small-practices). You can [see a free preview of your own videos](start:) before choosing a plan.",
      ],
    },
  ],
  faq: [
    { q: "Do I need patient consent for general education videos?", a: "Not under HIPAA, if the video uses no patient information. A narrated explainer about flossing or crowns needs no authorization. You need written authorization as soon as a real patient, their story or their images are used to promote the practice." },
    { q: "Can I send patient education videos to my own patients?", a: "Generally yes. HIPAA's definition of marketing excludes communications about a patient's own treatment, such as aftercare, unless a third party pays you to send them. Follow your usual communication preferences and opt-outs." },
    { q: "Does the ADA Code apply if I am not an ADA member?", a: "The Code binds ADA members. Every licensed dentist is bound by their state's dental practice act and board rules, which also prohibit misleading advertising. The Code is a useful benchmark either way." },
    { q: "Do I need to say a video was made with software?", a: "The ADA Code treats content published under a dentist's byline without truthful disclosure of source and authorship as misleading, so do not present it as the dentist's own words. Platforms may also require labels for realistic AI content." },
    { q: "Is this legal advice?", a: "No. It is general information based on the HIPAA Privacy Rule text and the ADA Code as read on the review date. State rules vary; check your board's rules or ask a healthcare attorney before relying on it." },
  ],
  sources: [HIPAA_MARKETING, HIPAA_AUTH, ADA_CODE_PDF, ADA_CODE_PAGE],
};

/** In hub order: the two decision guides, the small-practice guide, then the UK and US rules pages. */
export const BUYERS_EN: Guide[] = [SMALL_PRACTICES, UK_PRACTICES, US_PRACTICES];
