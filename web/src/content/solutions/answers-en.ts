import type { SolutionPage } from "./types";
import { claim } from "./claims";

const c = (id: string) => claim(id, "en");

/**
 * The English answer pages: the questions dentists ask an assistant before
 * choosing how to make videos. Facts about other companies come only from
 * claims.ts (their own page and the date it was read). Each page says where
 * another option is the better fit.
 */
export const ANSWERS_EN: SolutionPage[] = [
  {
    locale: "en",
    slug: "ways-to-make-dental-patient-education-videos",
    kind: "options",
    nav: "Five ways to make dental videos",
    anchor: "five ways to make patient-education videos for a dental clinic, compared",
    blurb: "Film yourself, an agency, a design app, a video library or DentVideo: time, cost, who checks the rules, and who each suits.",
    queries: [
      "best way to make social media videos for my dental clinic",
      "patient education video software for dentists",
      "how to make patient education videos for dental practice",
      "dental patient education videos",
      "dental social media videos",
      "canva dental templates",
      "chatgpt for dentists",
    ],
    seoTitle: "5 Ways to Make Dental Patient-Education Videos",
    seoDescription:
      "Film yourself, hire an agency, design in Canva, license a video library or use DentVideo: time, cost, compliance checks and who each option suits.",
    h1: "Five ways to make patient-education videos for a dental clinic",
    intro:
      "A dental clinic has five realistic ways to get patient-education videos: film them yourself, hire a marketing agency, design them in an app such as Canva, license a ready-made video library, or use software such as DentVideo that makes them for you. They differ in your time each week, the cost, who checks health-advertising rules and clinical accuracy, and whether the video is about your clinic or about dentistry in general.",
    sections: [
      {
        heading: "The five options side by side",
        paragraphs: [
          "Each option solves a different part of the job. The table compares them on what a clinic usually asks first. The sections below give the published facts and prices, each with its source and the date we read it.",
        ],
        table: {
          caption: "Patient-education videos for a dental clinic: five ways to get them",
          columns: ["Option", "Your time each week", "What it costs", "Who checks ad rules and accuracy", "Suits a clinic that"],
          rows: [
            ["Film it yourself (phone)", "Several hours: topics, script, filming, editing, captions", "Your team's time. A phone and a microphone", "You", "has a dentist who enjoys the camera and a teammate who edits"],
            ["Dental marketing agency", "Briefings, feedback rounds and sign-offs", "A monthly retainer for people's time, usually the highest of the five", "Depends on the agency: ask before signing", "wants someone to run everything, including ads and comments"],
            ["Design app", "Hours to write, design, voice and edit", "Free plan or a per-person subscription", "You", "has a teammate who likes designing and also needs posters and flyers"],
            ["Ready-made video library", "Minutes to choose and play a video", "A subscription or a one-time license", "The publisher made the content. Whether it fits your country's ad rules is yours to check", "wants chairside and website explanations of treatments"],
            ["DentVideo (software)", "A few minutes to watch and approve five videos", "A monthly plan with no minimum term (see [plans and pricing](landing:))", "Software checks every script for ad rules and accuracy before you see it. You approve", "wants to post every week on social media without filming or designing"],
          ],
          note: "Typical set-ups, not any one provider. Agencies, apps and libraries differ, and their offers change.",
        },
      },
      {
        heading: "What do the options cost, from their own pages?",
        paragraphs: [
          "Prices change, so each line below quotes the company's own page and the day we read it. They are US examples. Agencies in your country will quote differently.",
        ],
        list: [
          `Agency range: ${c("webfx-agency-range")}.`,
          `Design app: ${c("canva-plans")}.`,
          `Video library: ${c("optio-price")}.`,
          `Video library, one-time: ${c("toothflix-series")}.`,
        ],
        after: [
          "DentVideo's own monthly plans are in the [pricing section of the homepage](landing:), in US dollars, euros and Turkish lira, with no minimum term. Before paying, a clinic sees a live preview of its own branded videos.",
        ],
      },
      {
        heading: "When is filming yourself the right choice?",
        paragraphs: [
          "Nothing builds trust like the dentist who will treat the patient explaining something calmly on camera. It costs little beyond time, and a phone held vertically by a window is enough. The hard part is doing it every week: writing, editing, captioning and checking each claim. Our guide to [Instagram videos for dentists](guide:instagram-videos-for-dentists) shows how to film one useful clip in five minutes.",
        ],
      },
      {
        heading: "When is an agency or a design app the right choice?",
        paragraphs: [
          "An agency suits a clinic that wants one partner for strategy, filming on site, paid ads and replies to comments. It costs more because you pay for people's time. Ask who checks each post against your country's rules (see [agency or software](guide:dental-video-marketing-agency-or-software)).",
          `A design app suits a clinic where someone enjoys making things. ${c("canva-dental-templates")}. You still write the script, record or generate the voice, and check every claim yourself.`,
        ],
      },
      {
        heading: "When is a ready-made video library the right choice?",
        paragraphs: [
          `Libraries are made to explain treatments in the chair and on the website. ${c("optio-library")}. For explaining a procedure to the patient in front of you, a library like this does a job DentVideo does not try to do.`,
          "They are not a weekly social media feed in your clinic's colors, and their languages are limited: check that the library covers your patients' language before you buy. Six libraries are set side by side, from their own pages and dated, in [dental patient education video libraries compared](video:dental-patient-education-video-libraries-compared).",
        ],
      },
      {
        heading: "Before you license a library: three checks",
        paragraphs: ["A library's videos are the same for every practice that buys them, and their license decides where you may show them. Check three things before you buy:"],
        list: [
          "License: can you post the videos on Instagram, TikTok or YouTube, or only show them in the practice and on your website? What happens to them if you cancel?",
          "Language and market: are they in your patients' language, and does their wording fit your country's advertising rules?",
          "Treatments: do they match what you actually offer, or will patients ask about treatments you do not provide?",
        ],
      },
      {
        heading: "What should a dental clinic post on social media?",
        paragraphs: [
          "Short videos that answer one patient question each, such as how long a filling lasts, what to do after an extraction or when a child should first see a dentist, posted two to five times a week. Keep them educational: no discounts, guarantees, before-and-after promises or patient testimonials, which many countries restrict. A year of topics is in [dental social media post ideas](guide:dental-social-media-post-ideas).",
        ],
      },
      {
        heading: "Where does ChatGPT fit?",
        paragraphs: [
          "ChatGPT and similar assistants are not a sixth way to get videos: they produce text. They are quick at ideas, first drafts and captions, but they do not know your treatment list or brand unless you tell them each time, they can state wrong things confidently, and they have no built-in check for dental advertising rules in your country. Their output is a draft to check, then to turn into a video with one of the five options above. If you use one, never paste patient details into it: see [ChatGPT for dental social media and HIPAA](guide:chatgpt-for-dental-social-media-hipaa).",
        ],
      },
      {
        heading: "How do you choose? Five questions",
        paragraphs: [],
        ordered: true,
        list: [
          "Where will patients watch: in the chair and on your website, or on social media every week?",
          "Is anyone on your team happy to be on camera regularly?",
          "Who will check every script for advertising rules and clinical accuracy before it goes out?",
          "Is your scarcer resource money or the dentist's time?",
          "Do you need more than videos, such as ads or replies to comments?",
        ],
        after: [
          "If the answers are “social media”, “not really”, “we have no one”, “time” and “no”, a weekly tool usually fits. If they are “in the chair”, a library does that job. If someone loves filming, start there and fill the gaps with one of the others. Many clinics combine them: a weekly tool for social media, a library chairside, and the dentist on camera once a month, with one person responsible for approval. For the agency question in depth (what each fee pays for, hidden costs, questions before signing), read [agency or software](guide:dental-video-marketing-agency-or-software).",
        ],
      },
      {
        heading: "When does DentVideo fit?",
        paragraphs: [
          "DentVideo fits a clinic that wants to post regularly but has no time to film, design or check wording. Every week it writes, narrates and captions five short videos about treatments you offer, in your colors and logo, in one of ten languages, with a female or male narrator you choose and, if you like, your own closing line under the captions. Software checks every script for health-advertising rules and clinical accuracy. Nothing goes out until you approve it, and you post it yourself.",
          "It does not run ads, answer comments, film in your clinic or replace a chairside animation library. Topics come from your treatments. For ideas see [dental social media post ideas](guide:dental-social-media-post-ideas). [See a live preview with your own logo](start:) before you decide.",
        ],
      },
    ],
    faq: [
      { q: "What is the quickest way for a dental clinic to get social media videos?", a: "Software that makes the videos for you, such as DentVideo, takes the least of your time: you watch, approve and post. Filming yourself is more personal but takes hours each week." },
      { q: "Is there patient education video software made for dentists?", a: "Yes. Ready-made video libraries explain treatments chairside and on practice websites (two are quoted, with sources, on this page); DentVideo makes weekly social media videos in your clinic's colors and checks each script before you approve it." },
      { q: "Do I need an agency to post dental videos?", a: "No. An agency is worth it if you want ads, comment replies and on-site filming handled. For a steady flow of educational videos, software or your own recordings can be enough." },
      { q: "Who is responsible if a video breaks advertising rules?", a: "The clinic that publishes it, whoever made it. Approve every video yourself, and read the [dental advertising rules](guide:dental-social-media-advertising-rules) for your country." },
    ],
    guides: ["patient-education-videos", "instagram-videos-for-dentists", "dental-video-marketing-agency-or-software", "dental-social-media-advertising-rules"],
    published: "2026-11-16", updated: "2026-12-10",
    reviewed: "2026-11-16",
  },
  {
    locale: "en",
    slug: "dentvideo-vs-canva-for-dentists",
    kind: "vs-canva",
    nav: "DentVideo or Canva",
    anchor: "DentVideo or Canva for a dental clinic's videos: a fair comparison",
    blurb: "What Canva's dental templates, AI voice and captions do, what DentVideo adds, and when Canva is the better tool.",
    queries: [
      "canva vs agency vs software for dental videos",
      "canva dental video templates",
      "canva for dentists",
      "canva alternative for dentists",
    ],
    seoTitle: "DentVideo or Canva for Dental Patient Education Videos?",
    seoDescription:
      "Canva gives you dental templates, an AI voice and captions to make videos yourself; DentVideo makes and checks five a week for you. Which fits?",
    h1: "DentVideo or Canva: which fits a dental clinic's videos?",
    intro:
      "Canva is a general design app: you open a template, write the text, add a voice and captions, and make the video yourself. DentVideo is software for dental clinics that makes five narrated, captioned patient-education videos a week and checks every script for health-advertising rules and clinical accuracy before you approve it. Canva gives more creative freedom and covers posters and flyers; DentVideo takes less of your time and keeps risky claims out.",
    sections: [
      {
        heading: "What Canva offers for dental videos",
        paragraphs: ["Quoted from the company's own pages, with the date we read them:"],
        list: [`${c("canva-dental-templates")}.`, `${c("canva-ai-voice")}.`, `${c("canva-auto-captions")}.`, `${c("canva-plans")}.`],
      },
      {
        heading: "What each one does",
        paragraphs: [],
        table: {
          caption: "DentVideo and a design app, task by task",
          columns: ["Task", "DentVideo", "Design app (you do it)"],
          rows: [
            ["Choose the topic", "From your treatments and patients' questions", "You"],
            ["Write the script", "Written for patients, in your language and form of address", "You, or a template's text"],
            ["Voice and captions", "Narrated (female or male voice) and captioned", "Available as tools you apply"],
            ["Your logo and colors", "On every video", "You add them, or keep a brand kit"],
            ["Check ad rules and clinical accuracy", "Software checks every script before you see it", "Your responsibility"],
            ["Posters, flyers, price lists, signage", "No", "Yes"],
            ["Your time each week", "A few minutes to approve five videos", "Usually hours"],
          ],
          note: "Design apps change often. The right column describes the general way of working, not a feature list.",
        },
      },
      {
        heading: "When is Canva the better tool?",
        paragraphs: [
          "When someone on your team enjoys designing and has time each week, when you want full control over every frame, or when you also need printed material, social graphics and presentations. A free plan exists, and many clinics already use it. If you go this way, keep the [dental advertising rules](guide:dental-social-media-advertising-rules) next to you: a template written for any business may say things a clinic may not.",
        ],
      },
      {
        heading: "When does DentVideo fit better?",
        paragraphs: [
          "When the bottleneck is time and wording, not design. DentVideo plans, writes, narrates and captions five videos a week about treatments you offer, keeps restricted claims (guarantees, “painless”, prices, before-and-after promises) out, and marks anything worth a second look with the reason. You approve each one and post it. On Practice it also cuts your own phone recordings into captioned clips. See [patient-education videos](guide:patient-education-videos) for what these videos usually cover.",
        ],
      },
      {
        heading: "Can you use both?",
        paragraphs: [
          "Yes, and many clinics will: a design app for posters, stories and printed material, DentVideo for the weekly education videos. They do different jobs. For a wider comparison that also covers agencies and video libraries, read [five ways to make patient-education videos](video:ways-to-make-dental-patient-education-videos).",
        ],
      },
      {
        heading: "Before you choose",
        paragraphs: [],
        list: [
          "Count the hours a week someone can realistically spend on video.",
          "Decide who checks each claim and each caption before it goes out.",
          "Ask whether you need printed and graphic material too, or only video.",
          "[Open a live preview of DentVideo with your own logo](start:) and compare it with a video you make yourself.",
        ],
      },
    ],
    faq: [
      { q: "Is DentVideo a Canva alternative for dentists?", a: "For short educational videos, yes: it makes them for you and checks the wording. For posters, flyers and graphics, a design app remains the more flexible tool." },
      { q: "Can Canva check dental advertising rules?", a: "We found no such feature described on its own feature and pricing pages when we checked on 2026-11-16. What a design says is up to the person who writes it, so a dentist should check each claim." },
      { q: "Does DentVideo use templates?", a: "Each video is written for your clinic's treatments, language and form of address, and carries your logo and colors. The layout is DentVideo's own, so you do not design it." },
      { q: "Which takes less time each week?", a: "DentVideo, because the videos arrive written, narrated, captioned and checked. You approve them. With a design app, someone makes each video." },
    ],
    guides: ["patient-education-videos", "dental-social-media-advertising-rules", "instagram-videos-for-dentists", "dental-social-media-post-ideas"],
    published: "2026-11-16",
    reviewed: "2026-11-16",
  },
{
    locale: "en",
    slug: "dental-patient-education-video-libraries-compared",
    kind: "vs-library",
    nav: "Video libraries compared",
    anchor: "dental patient education video libraries compared: Toothflix, Spear, ViewMedica, Optio, O360 and Dear Doctor",
    blurb: "Six ready-made libraries, from each company's own page and dated, and when weekly social videos are the different job.",
    queries: [
      "spear patient education videos",
      "american dental association patient education videos",
      "toothflix",
      "viewmedica videos",
      "optio dentistry",
      "patient education videos dental",
      "dental patient education videos",
      "dear doctor dental videos",
      "toothflix dental clinic",
      "dental implant patient education video",
    ],
    seoTitle: "Dental Patient Education Video Libraries",
    seoDescription:
      "Six dental patient education video libraries compared from their own pages, dated: how each is sold, where it plays, languages, and who each one suits.",
    h1: "Dental patient education video libraries compared: Toothflix, Spear, ViewMedica, Optio, O360 and Dear Doctor",
    intro:
      "Dental patient education videos are short explanations of conditions and treatments that a practice shows chairside, in the lobby, by email, online or on social media. Libraries such as Toothflix (ADA), Spear, ViewMedica, Optio, O360 and Dear Doctor sell finished videos. DentVideo is not a library: it makes five new short videos a week in the clinic's colors and logo.",
    table: {
      caption: "Four dental video libraries and DentVideo, as each describes itself on its own page (O360 and Dear Doctor follow below the table)",
      columns: ["DentVideo", "Toothflix (ADA)", "Spear", "ViewMedica", "Optio Dentistry"],
      rows: [
        {
          label: "What it is",
          values: [
            "Software that makes five new short videos a week for the clinic",
            "A fixed series of explainer videos",
            "A library of explainer videos",
            "A library of patient education videos and players",
            "A library of explainer videos with apps",
          ],
        },
        {
          label: "How it is sold",
          values: [
            "Monthly plan, no minimum term",
            "One-time purchase per office",
            "Included in most memberships",
            "On request (quote or sign-up)",
            "Monthly subscription",
          ],
        },
        {
          label: "Main use",
          values: [
            "Social media posts; also usable in the waiting room",
            "Chairside, website, email",
            "Chairside, lobby, text and email, website",
            "Website, office apps, brochures",
            "Website, chairside apps and slides",
          ],
        },
        {
          label: "Languages",
          values: ["Ten, narrated and captioned", "English, Spanish voiceovers", "English, Spanish subtitles", "See the publisher", "English, French and Spanish subtitles"],
        },
        {
          label: "Topics",
          values: ["Five new videos every Monday (seven on Practice)", "34 topics in the complete series", "250+ videos", "Thousands of videos", "New videos added when released"],
        },
      ],
      note: "Each library's facts are summarised from its own page; the sources, each with the date it was read, and prices where published, are in the sections below. Offers change: check each page before you buy.",
    },
    sections: [
      {
        heading: "What is a dental patient education video library, and how is DentVideo different?",
        paragraphs: [
          "A library is a catalogue of finished videos, usually two to four minutes long and often animated, that explain a condition or a procedure in neutral terms. The practice picks the video that fits the conversation and plays or sends it. The same video is offered to every practice that buys it, so it is about dentistry in general rather than about your clinic; ask the publisher what can be customized.",
          "DentVideo does a different job. It writes, narrates and captions five new short vertical videos every Monday, only about treatments the clinic offers, in the clinic's colors and logo, for its Instagram, TikTok, Facebook or YouTube Shorts. Each script is software-checked for health advertising rules and clinical accuracy before the dentist watches it, and nothing is posted until the dentist approves it. The two can sit side by side: a library for the chair, DentVideo for the feed.",
        ],
      },
      {
        heading: "Toothflix (ADA): a one-time series from the American Dental Association",
        paragraphs: [
          `${c("toothflix-terms")}.`,
          `${c("toothflix-series")}.`,
          `${c("toothflix-en-es")}.`,
          "It suits a US practice that wants a stable set of explanations with an ADA name behind them, paid once. It is a series to buy once rather than a weekly social feed.",
        ],
      },
      {
        heading: "Spear: a library that comes with a Spear membership",
        paragraphs: [
          `${c("spear-library")}.`,
          `${c("spear-social")}.`,
          "It suits a practice that already holds that membership for clinical education, since the library comes with it. A practice that does not would be buying a membership mainly for the videos.",
        ],
      },
      {
        heading: "ViewMedica and Optio: website players and chairside apps",
        paragraphs: [
          `${c("viewmedica-dental")}.`,
          `${c("optio-library")}. ${c("optio-subtitles")}.`,
          `${c("optio-price")}.`,
          "Both suit a practice that wants explanations on its own website pages and on a tablet in the operatory. Check language coverage against your patients before you buy: subtitles are not the same as narration in the patient's language.",
        ],
      },
      {
        heading: "O360 and Dear Doctor: libraries for the practice website",
        paragraphs: [
          `${c("o360-library")}. ${c("o360-social")}.`,
          `${c("deardoctor-library")}.`,
          "Both are built around the practice website: a player on treatment pages that patients browse before booking. They suit a practice that is rebuilding its website or wants explanations on every treatment page, with the set-up done for it. Ask each one which videos you may also post on your own social media accounts, and in which languages.",
        ],
      },
      {
        heading: "Where can a practice get patient education videos about dental implants?",
        paragraphs: [
          "Implant explanations are a staple of the ready-made libraries above, for showing chairside or on an implant page of your website. For social media, short videos that each answer one implant question, such as how long healing takes or how to clean around an implant, fit better than a long animation. Our guide to [dental implant patient education videos](guide:dental-implant-patient-education-videos) lists topics and the claims to avoid.",
        ],
      },
      {
        heading: "When is a video library the better choice?",
        paragraphs: ["A library is the better choice when:"],
        list: [
          "you want to explain a planned procedure to the patient in the chair, step by step, with an animation;",
          "you want a video on each treatment page of your website;",
          "you want a link to send before or after an appointment;",
          "you want content that does not change and does not need anyone to approve it each week.",
        ],
        after: [
          "A library is a weaker fit when the goal is a steady social media presence: the same videos are offered to every practice that buys them, so ask the publisher what can carry your name, and many run longer than short-video feeds usually favor. Posting someone else's video may also need permission beyond the license; read the terms, and see [which patient education videos a practice may share](guide:free-dental-patient-education-videos) for what reposting allows.",
        ],
      },
      {
        heading: "When DentVideo fits instead, and when it does not",
        paragraphs: [
          "DentVideo fits a clinic that wants to post short patient education videos every week without filming, designing or checking wording itself. The videos are new each week, about treatments the clinic offers, in one of ten languages, and they say the clinic's name. The checks are a careful filter, not legal advice; the dentist approves every video, and the clinic posts from its own accounts.",
          "It does not replace a chairside animation of a procedure, it does not post or run ads, and it does not answer comments. For the full set of choices, including filming yourself and agencies, see [five ways to make patient-education videos](video:ways-to-make-dental-patient-education-videos). Ideas for what to post are in [dental social media post ideas](guide:dental-social-media-post-ideas) and the treatment guides such as [dental implant patient education videos](guide:dental-implant-patient-education-videos). You can [see a live preview with your own logo](start:) before choosing a plan.",
        ],
      },
    ],
    faq: [
      { q: "Is there a head-to-head comparison of Toothflix, Spear and ViewMedica?", a: "This page sets them side by side from each company's own page, with the date each was read. Offers change, so check each page before buying." },
      { q: "Do I need a video library if I use DentVideo?", a: "Not for social media. For explaining a planned procedure in the chair, a library's animations do a job DentVideo does not try to do; some practices use both." },
      { q: "Can I post library videos on Instagram?", a: "Only as far as the license allows. Some publishers suggest sharing certain videos on social media; read the terms of the library you buy before reposting anything." },
      { q: "Are library videos available in my patients' language?", a: "It depends on the library: several offer English with Spanish voiceovers or subtitles. DentVideo narrates and captions in ten languages." },
      { q: "Is DentVideo a video library?", a: "No. It makes new videos for your clinic each week, in your colors and logo, and the dentist approves each one before it is posted." },
    ],
    guides: ["patient-education-videos", "free-dental-patient-education-videos", "dental-waiting-room-tv-videos", "dental-video-marketing-agency-or-software"],
    published: "2026-12-05",
    updated: "2026-12-10",
    reviewed: "2026-12-11",
  },
];
