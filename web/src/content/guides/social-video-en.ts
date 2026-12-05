import type { Guide } from "../dentvideo";

// Three US-first English guides (2026-11-29) on questions dentists ask before
// posting patient-education video on social media. Each answers a query shape
// seen in Google Suggest (en/us) on 2026-11-29:
//   "do you have to label ai content on instagram / tiktok / youtube / facebook"
//   "music for dental videos", "background music for dental video",
//   "can businesses use music on instagram / tiktok"
//   "free dental videos for patient education", "dental patient education videos free download"
// Every platform and legal fact was read on the official page on 2026-11-29
// (Meta newsroom, TikTok Community Guidelines and help center, YouTube Help,
// eCFR, Cornell LII, Medical Board of California, NIDCR, MedlinePlus, the ADA
// Code PDF and terms of use, Spotify's terms). No statistics, prices or
// percentages; no claim that a platform or law requires more than its text says.

const META_LABELS = {
  label: "Meta Newsroom: Labeling AI-generated images on Facebook, Instagram and Threads (February 2024; disclosure of realistic video and audio)",
  url: "https://about.fb.com/news/2024/02/labeling-ai-generated-images-on-facebook-instagram-and-threads/",
};
const META_AI_INFO = {
  label: "Meta Newsroom: Our approach to labeling AI-generated content and manipulated media (April 2024, updated with the “AI info” label)",
  url: "https://about.fb.com/news/2024/04/metas-approach-to-labeling-ai-generated-content-and-manipulated-media/",
};
const TIKTOK_INTEGRITY = {
  label: "TikTok Community Guidelines: Integrity and authenticity (edited media and AI-generated content)",
  url: "https://www.tiktok.com/community-guidelines/en/integrity-authenticity",
};
const TIKTOK_C2PA = {
  label: "TikTok Newsroom: Partnering with our industry to advance AI transparency and literacy (May 2024, Content Credentials auto-labels)",
  url: "https://newsroom.tiktok.com/en-us/partnering-with-our-industry-to-advance-ai-transparency-and-literacy",
};
const YT_GENAI = { label: "YouTube Help: Disclosing use of GenAI content", url: "https://support.google.com/youtube/answer/14328491" };
const FTC_465_ECFR = {
  label: "FTC Trade Regulation Rule on the Use of Consumer Reviews and Testimonials, 16 CFR Part 465, § 465.2 (eCFR)",
  url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-D/part-465",
};
const FTC_ADS = { label: "FTC: Advertising and marketing business guidance", url: "https://www.ftc.gov/business-guidance/advertising-marketing" };
const ADA_2025 = {
  label: "American Dental Association: Principles of Ethics and Code of Professional Conduct, 2025 edition, Section 5.F and advisory opinions 5.F.1 and 5.F.7 (PDF)",
  url: "https://www.ada.org/-/media/project/ada-organization/ada/ada-org/files/about/2025_code_of_ethics_full.pdf",
};
const CA_AB3030 = {
  label: "Medical Board of California: Generative Artificial Intelligence (GenAI) notification requirements (AB 3030, from 1 January 2025)",
  url: "https://www.mbc.ca.gov/Resources/Medical-Resources/GenAI-Notification.aspx",
};

const TIKTOK_CML = { label: "TikTok Business Help Center: About the Commercial Music Library (last updated July 2025)", url: "https://ads.tiktok.com/resources/help/article/commercial-music-library?lang=en" };
const META_MUSIC = { label: "Meta: Music Guidelines (music in videos on Facebook and Instagram)", url: "https://www.facebook.com/legal/music_guidelines" };
const META_SOUND = { label: "Meta Sound Collection: tracks and sound effects for Facebook and Instagram videos", url: "https://www.facebook.com/sound/collection/" };
const YT_AUDIO = { label: "YouTube Help: Use music and sound effects from the Audio Library", url: "https://support.google.com/youtube/answer/3376882" };
const USC_110 = { label: "17 U.S.C. § 110(5): exemption for radio and TV played in small businesses (Cornell LII)", url: "https://www.law.cornell.edu/uscode/text/17/110" };
const SPOTIFY_TERMS = { label: "Spotify Terms of Use (United States): personal, non-commercial use", url: "https://www.spotify.com/us/legal/end-user-agreement/" };

const YT_TERMS = { label: "YouTube Terms of Service: permissions and restrictions (embeddable player, no downloading)", url: "https://www.youtube.com/t/terms" };
const NIDCR_POLICIES = { label: "National Institute of Dental and Craniofacial Research (NIDCR): Website policies, copyright information", url: "https://www.nidcr.nih.gov/policies" };
const MEDLINEPLUS_USE = { label: "MedlinePlus (National Library of Medicine): Linking to and using content from MedlinePlus", url: "https://medlineplus.gov/about/using/usingcontent/" };
const USC_105 = { label: "17 U.S.C. § 105: works of the United States Government are not subject to copyright (Cornell LII)", url: "https://www.law.cornell.edu/uscode/text/17/105" };
const ADA_TERMS = { label: "American Dental Association: Terms of use for ADA websites, including MouthHealthy", url: "https://www.mouthhealthy.org/terms-of-use" };
const COPYRIGHT_FAIR_USE = { label: "U.S. Copyright Office: Fair use FAQ", url: "https://www.copyright.gov/help/faq/faq-fairuse.html" };

const DATE = "2026-11-29";

const AI_LABELS: Guide = {
  locale: "en",
  slug: "do-ai-dental-videos-need-a-label",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Do AI-made dental videos need a label? Instagram, Facebook, TikTok, YouTube and US rules",
  seoTitle: "Do AI-made dental videos need a label?",
  seoDescription: "When a dental practice must label AI video or an AI voice on Instagram, Facebook, TikTok and YouTube, and what the FTC, the ADA Code and state law add.",
  description:
    "When a dental practice has to label AI-made video or a synthetic voice on Instagram, Facebook, TikTok and YouTube, what US law (FTC, ADA Code, California AB 3030) adds, and what never to make with AI.",
  h1: "Do AI-made dental videos need a label?",
  intro:
    "Often, yes. Instagram, Facebook, TikTok and YouTube each ask you to label video or audio made with AI when it could pass for real, using a setting when you post. No federal rule requires an AI tag on every dental post, but the FTC Act still forbids ads that mislead, and AI-made patients or testimonials do.",
  takeaways: [
    "Meta requires a label on Instagram and Facebook for photorealistic video or realistic-sounding audio that was digitally created or altered.",
    "TikTok requires a label for AI-generated content showing realistic-looking scenes or people, and can auto-label files that carry Content Credentials.",
    "YouTube requires disclosure for realistic AI content, but not for AI-written scripts, captions or cloning your own voice.",
    "Federal law has no general AI-label rule for ads, but the FTC bans fake testimonials, including AI-made patients.",
  ],
  sections: [
    {
      heading: "What does each platform require?",
      paragraphs: [
        "All four platforms draw the line at realism: content a viewer could take for a real person, a real voice or a real event. Each one has its own setting for the label, and each can also add a label itself when it detects AI signals in the file. The table sums up the rules as published on the platforms' own pages when this guide was reviewed.",
      ],
      table: {
        caption: "AI disclosure rules for organic posts, as published by each platform (read 2026-11-29)",
        columns: ["Platform", "What must be labeled", "How you label it", "If you do not"],
        rows: [
          [
            "Instagram and Facebook (Meta)",
            "Organic posts with photorealistic video or realistic-sounding audio that was digitally created or altered",
            "The AI label setting when you post; viewers see “AI info”",
            "Meta says it may apply penalties, and it can add the label itself when it detects industry-standard AI indicators",
          ],
          [
            "TikTok",
            "AI-generated or significantly edited content that shows realistic-looking scenes or people",
            "The AI-generated content setting when you post; TikTok also auto-labels files that carry C2PA Content Credentials",
            "Unlabeled content may be removed, restricted or labeled by TikTok",
          ],
          [
            "YouTube (long videos and Shorts)",
            "Realistic content made or meaningfully altered with AI, for example someone appearing to give advice they did not give",
            "“AI use” in the Attributes section of YouTube Studio when you upload",
            "Creators who consistently do not disclose may have a label applied, content removed or be suspended from the YouTube Partner Program",
          ],
        ],
        note: "Platforms change these settings and their names. Check the current help page before you rely on this table.",
      },
      after: [
        "YouTube's help page is the most specific about what does not need a label: AI help with an outline, script, title or thumbnail, caption creation, idea generation, color and lighting filters, and cloning your own voice to make voice overs. Meta and TikTok do not publish an equally detailed exception list, so their broader wording is the one to plan around.",
      ],
    },
    {
      heading: "Does a narrated explainer with a synthetic voice need a label?",
      paragraphs: [
        "This is the case most dental practices meet first: a short patient education video with captions, simple visuals and a narrator voice made by software. The answer differs by platform, because the rules are worded differently.",
        "On Instagram and Facebook, a synthetic narrator is realistic-sounding audio that was digitally created, which is exactly what Meta asks people to disclose. Turn the AI label on. On TikTok, the rule names realistic-looking scenes or people; a voice over text and objects is less clear-cut, and labeling it costs nothing. On YouTube, a generic narrator that does not imitate a real person is not one of the listed cases that require disclosure, but disclosing is allowed and avoids any doubt.",
        "A simple, consistent practice is easier for a team to follow than three different ones: label every video with a synthetic voice or generated footage on every platform, and add one plain line to the caption.",
      ],
      table: {
        caption: "Common dental video types and the label, by platform",
        columns: ["Video", "Instagram and Facebook", "TikTok", "YouTube"],
        rows: [
          ["The dentist filmed on a phone, with auto captions", "No label needed", "No label needed", "No label needed (caption creation is listed as minor)"],
          ["Narrated explainer, synthetic voice, text and objects on screen", "Label (realistic-sounding audio)", "Label recommended", "Not on the required list; label if viewers could take the voice for a real person"],
          ["The dentist's own voice cloned to narrate a script", "Label (realistic-sounding audio)", "Label recommended", "Not required (cloning your own voice is listed as minor)"],
          ["AI-generated realistic footage of a clinic, a mouth or a person", "Label", "Label", "Label"],
          ["An AI avatar presented as a dentist or a patient", "Do not post", "Do not post", "Do not post"],
        ],
        note: "“Label recommended” is our editorial advice where a platform's wording does not settle the case.",
      },
    },
    {
      heading: "What does US law say about AI in dental marketing?",
      paragraphs: [
        "The FTC Act has no general rule that every ad made with AI must say so. Its test is the one that applies to all advertising: the ad as a whole must not mislead, and objective claims, including health claims, need a reasonable basis. A narrated explainer that gives accurate, hedged information is judged the same way whether a person or software wrote it.",
        "Where AI meets a specific rule is fake people. The FTC's rule on consumer reviews and testimonials (16 CFR Part 465, in force since 21 October 2024) makes it unlawful for a business to create a consumer review or testimonial that misrepresents that the reviewer exists, or that they used the service. An AI-generated “patient” describing their treatment falls squarely inside it.",
        "For ADA members, Section 5.F of the Code of Ethics prohibits advertising that is false or misleading in any material respect, including on social media. Advisory Opinion 5.F.1 adds that a dental health article or message published under a dentist's byline without truthful disclosure of its source and authorship is a misleading representation. If software wrote the script, do not present it as the dentist's own words; a short line such as “Script prepared with software and reviewed by our dentist” is accurate when it is true.",
        "State dental boards apply their advertising rules to every post, however it was made. The [US dental advertising rules](guide:dental-advertising-rules-us) guide sets out the Texas, Florida and California texts.",
      ],
    },
    {
      heading: "Do state AI laws apply to dental social media posts?",
      paragraphs: [
        "Some states now regulate AI in health care, but the laws seen so far are aimed at communication with individual patients, not public education posts. California's AB 3030, in force since 1 January 2025, requires a health facility, clinic or physician's office that uses generative AI to communicate “patient clinical information” to tell the patient so and explain how to reach a human. The Medical Board of California describes that information as relating to the health status of a patient, and the law exempts communications that a licensed provider has read and reviewed.",
        "A general Instagram video about brushing technique is not a message about a patient's health status. If your practice uses AI to draft emails, texts or portal messages to patients in California, though, read the notice in full and ask your attorney whether it reaches dental offices. Other states have passed or proposed similar laws; check your own state's rules.",
      ],
    },
    {
      heading: "What should a dental practice never make with AI?",
      paragraphs: ["Labels do not fix content that misleads. These stay off a practice's accounts whether or not they are labeled:"],
      list: [
        "Patients who do not exist, telling a treatment story or praising the practice",
        "Before-and-after images or clips that were generated or retouched to look like real results",
        "A dentist, hygienist or patient appearing to say something they did not say",
        "A voice that imitates a real person who has not agreed to it in writing",
        "Realistic clinical footage or radiographs presented as your own cases",
        "Health claims the software produced that nobody on the team has checked",
      ],
      after: [
        "Real patients in any video need a written HIPAA authorization for marketing use; see [patient consent on dental social media](guide:patient-consent-dental-social-media).",
      ],
    },
    {
      heading: "How do you label an AI-made dental video in practice?",
      ordered: true,
      paragraphs: ["A routine the front desk can follow for every post:"],
      list: [
        "Before posting, note whether the video has a synthetic voice, generated footage or an altered real clip.",
        "If it has any of them, switch on the platform's AI setting when you post (Meta's AI label, TikTok's AI-generated content setting, “AI use” in YouTube Studio).",
        "Add one plain line to the caption, for example “Narrated with an AI voice. Information reviewed by our dentist.”, and only say reviewed if someone did review it.",
        "Read the caption for claims that would mislead without the label too: promises, “painless”, guarantees, prices.",
        "Keep a copy of the published video and caption; some state boards require advertising records (Texas, for example).",
      ],
      after: [
        "Our free [“Is my post allowed?” checker](checker:) gives a first pass on any caption for US rules. It is a filter, not legal advice.",
      ],
    },
    {
      heading: "How does DentVideo handle AI disclosure?",
      paragraphs: [
        "[DentVideo](landing:) writes each script with software and narrates it with a synthetic voice, and says so on the site. It makes no avatar faces, fake dentists or fake patients, and every script is software-checked for clinical accuracy and advertising rules before the dentist sees it. Nothing goes out without the dentist's approval, and the clinic posts each video from its own account, so the clinic switches on the platform's AI label when it posts. On the Practice plan, clips cut from the dentist's own recordings keep the dentist's real voice and words.",
        "For more on making videos without filming yourself, see [dental videos without being on camera](guide:dental-videos-without-being-on-camera), and for each platform's own rules, [TikTok for dentists](guide:tiktok-for-dentists) and [YouTube Shorts for dentists](guide:youtube-shorts-for-dentists). You can [see a live preview with your logo](start:) before choosing a plan.",
      ],
    },
  ],
  faq: [
    { q: "Do I have to label AI content on Instagram?", a: "Meta requires people to use its AI disclosure and label tool when they post photorealistic video or realistic-sounding audio that was digitally created or altered, and says it may apply penalties if they do not. A synthetic narrator voice is realistic-sounding audio, so turn the label on." },
    { q: "Do I have to label AI content on TikTok?", a: "TikTok requires creators to label AI-generated or significantly edited content that shows realistic-looking scenes or people. Unlabeled content may be removed, restricted or labeled by TikTok. For a synthetic voice over text and objects, labeling is the cautious choice." },
    { q: "Does using ChatGPT or another AI to write a script need a label?", a: "Not on YouTube, which lists scripts, outlines and captions made with AI as minor help that needs no disclosure. Meta and TikTok focus on realistic video and audio. For ADA members, do not present a software-written script as the dentist's own words." },
    { q: "Does the FTC require an AI disclaimer on dental ads?", a: "There is no general FTC rule requiring one. The FTC Act forbids ads that mislead, and its rule on reviews and testimonials bans testimonials that misrepresent that the person exists, which covers AI-made patients." },
    { q: "Will an AI label hurt how many people see the video?", a: "The platform pages cited here do not say that a correct label limits distribution. TikTok, Meta and YouTube do say unlabeled realistic AI content can be labeled for you, restricted or penalized." },
    { q: "Is this legal advice?", a: "No. It is a general overview of platform policies and US rules as published on 29 November 2026. Rules change; confirm with your state dental board or a healthcare attorney." },
  ],
  sources: [META_LABELS, META_AI_INFO, TIKTOK_INTEGRITY, TIKTOK_C2PA, YT_GENAI, FTC_465_ECFR, FTC_ADS, ADA_2025, CA_AB3030],
};

const MUSIC: Guide = {
  locale: "en",
  slug: "music-for-dental-videos",
  category: "video",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Music for dental videos: what a practice can use on Instagram, TikTok, YouTube and in the waiting room",
  seoTitle: "Music for dental videos: what a practice can use",
  seoDescription: "Which music a dental practice can put in its Reels, TikToks and Shorts, why trending songs get muted on business accounts, and what the waiting room needs.",
  description:
    "Which music a dental practice may use in social videos: Meta's Sound Collection, TikTok's Commercial Music Library, YouTube's Audio Library, why trending songs get muted, and waiting room rules.",
  h1: "Music for dental videos: what a practice can legally use",
  intro:
    "A dental practice posts as a business, so it can usually use only music cleared for business use: Meta's Sound Collection on Instagram and Facebook, TikTok's Commercial Music Library and YouTube's Audio Library. Trending songs in the general libraries are licensed for personal use, and a practice post that uses one can be muted or removed.",
  takeaways: [
    "A practice account is a business, so trending songs from the general music libraries are generally off limits.",
    "Use Meta's Sound Collection, TikTok's Commercial Music Library or YouTube's Audio Library, added inside each app.",
    "A patient education video does not need music; a clear voice and captions carry it.",
    "Streaming a personal playlist in the waiting room is outside its terms, and radio is exempt only in narrow cases.",
  ],
  sections: [
    {
      heading: "Why can't a dental practice use trending songs?",
      paragraphs: [
        "Because the music in the apps' main libraries is licensed for personal use, and a practice's posts are commercial: they promote a business, even when they only explain flossing. Meta's Music Guidelines prohibit using music on Facebook and Instagram for commercial or non-personal purposes unless you have the licenses for it. TikTok's business help center is blunter: “Businesses cannot use the general music library for commercial usage.”",
        "This applies whatever the account type says. Switching the clinic's account to a personal or creator profile to unlock more songs does not change what the posts are, and the rights holders' licenses, not the account setting, decide what is allowed. When a platform finds unlicensed music, the usual result is muted audio or a removed video; rights holders can also make claims of their own.",
      ],
    },
    {
      heading: "Which music can a practice use on each platform?",
      paragraphs: ["Each platform offers a library cleared for business posts. Add the track inside the app when you post, so the platform knows which license applies."],
      table: {
        caption: "Music libraries for business accounts (read 2026-11-29)",
        columns: ["Platform", "Library for businesses", "What to know"],
        rows: [
          ["Instagram and Facebook", "Meta Sound Collection", "Meta's own library of tracks and sound effects for videos on Facebook and Instagram. Choose from it, or from a library whose license covers business posts on Meta's apps."],
          ["TikTok", "Commercial Music Library (CML)", "TikTok describes it as pre-cleared and free for businesses, for organic posts including duets and stitches, video ads and branded content. Original sounds from other users are not covered: TikTok says to consult your legal team."],
          ["YouTube and YouTube Shorts", "Audio Library in YouTube Studio", "YouTube calls these tracks copyright-safe: they will not be claimed through Content ID. Tracks under a Creative Commons license need the artist credited in the video description."],
        ],
        note: "Each library is licensed for use on its own platform. YouTube says it cannot advise on music used off the platform.",
      },
    },
    {
      heading: "Can we use the same track on Instagram, TikTok and YouTube?",
      paragraphs: [
        "Not safely by default. A track from TikTok's library is cleared for TikTok, and the YouTube Audio Library is offered for YouTube videos; neither page says the license follows the file to other apps. The simplest pattern is to export the video without music and add a track inside each app when you post it.",
        "If you want one music bed burned into the file for every platform, buy a license from a stock music service whose terms cover business use on social media on all the platforms you post to, and keep the license confirmation. Read the terms before paying: some licenses exclude paid ads or limit the number of channels.",
      ],
    },
    {
      heading: "Does a patient education video need music at all?",
      paragraphs: [
        "No. A dental explainer is about one question answered clearly, and music under a voice makes it harder to follow for people who are hard of hearing, watch on a small speaker or are listening in a second language. Many viewers watch without sound anyway, which is why captions matter more than any track.",
        "If you add music, keep it quiet under the voice and choose something calm. Leave out songs whose lyrics carry a message of their own, and any sound associated with a trend that jokes about pain, needles or nervous patients: the GDC and the ADA both remind dentists that professional standards apply on social media.",
      ],
      list: [
        "Voice first: the music bed sits well below the narration",
        "No lyrics under speech",
        "Captions on every video, so the message works on mute",
        "One sound style across the practice's videos, so they feel like one voice",
      ],
    },
    {
      heading: "What about music in the dental waiting room (US)?",
      paragraphs: [
        "Playing music to patients is a public performance, which is a separate question from social media. A personal streaming account is not the answer: Spotify's US terms, for example, grant “personal, non-commercial use”. The federal exemption in 17 U.S.C. § 110(5) is narrow. It covers radio or TV broadcasts played in a small establishment (under 2,000 gross square feet for businesses other than restaurants and bars, or within limits on speakers and screens), with no charge to listen and no retransmission. It does not cover streamed playlists.",
        "Outside the exemption, a practice usually needs licenses from the performing rights organizations or a background music service for businesses that includes them. A screen that shows your own captioned education videos with no music needs none of this. Our [dental waiting room TV](guide:dental-waiting-room-tv-videos) guide covers the screen itself, and the UK license (TheMusicLicence).",
      ],
    },
    {
      heading: "A music checklist before a dental practice posts",
      paragraphs: [],
      list: [
        "Is the track from the platform's business library, or covered by a license we hold for this platform?",
        "Did we add it inside the app, rather than burn a song from somewhere else into the file?",
        "Does a Creative Commons track need credit in the description?",
        "Is the voice clearly audible over the music, and are captions on?",
        "Does the sound or trend suit a health professional?",
      ],
      after: [
        "Then check the caption itself with the free [“Is my post allowed?” checker](checker:), and see [Instagram videos for dentists](guide:instagram-videos-for-dentists) and [TikTok for dentists](guide:tiktok-for-dentists) for format and posting rhythm.",
      ],
    },
    {
      heading: "How does DentVideo fit in?",
      paragraphs: [
        "[DentVideo](landing:) makes five narrated, captioned patient education videos every Monday in your clinic's colors, built to work with the narration alone, so there is no song in the file whose license you would need to check. If you want music, add it from the platform's business library when you post, as above. Every script is software-checked for clinical accuracy and advertising rules, and you approve and post each video yourself. [See a live preview with your logo](start:) before choosing a plan.",
      ],
    },
  ],
  faq: [
    { q: "Can a dental office use popular songs in Instagram Reels?", a: "Generally not. Meta's Music Guidelines prohibit commercial or non-personal use of music without the licenses for it, and a practice's posts promote a business. Use the Meta Sound Collection or a track licensed for business use on Instagram." },
    { q: "Why is the music on our Reel muted?", a: "Usually because the track is not licensed for the account's use, or because a license changed after you posted. Replace the audio with a track from the business library, or post the video without music." },
    { q: "Can businesses use music on TikTok?", a: "Yes, from the Commercial Music Library. TikTok says businesses cannot use the general music library for commercial usage, including organic posts, ads and branded content." },
    { q: "Is “royalty-free” music always safe?", a: "No. Royalty-free means no per-use payment, not no license. YouTube notes it is not responsible for “royalty-free” music from other channels or libraries. Read the license and keep a copy." },
    { q: "Can we play the radio in the waiting room?", a: "Sometimes without a license, under the narrow federal exemption for small establishments in 17 U.S.C. § 110(5). Streaming playlists are not covered. Otherwise a license from the performing rights organizations or a business music service is usually needed." },
    { q: "Is this legal advice?", a: "No. It is a general overview of platform terms and US copyright rules as read on 29 November 2026. For your situation, ask an intellectual property attorney." },
  ],
  sources: [META_MUSIC, META_SOUND, TIKTOK_CML, YT_AUDIO, USC_110, SPOTIFY_TERMS],
};

const FREE_VIDEOS: Guide = {
  locale: "en",
  slug: "free-dental-patient-education-videos",
  category: "tools",
  published: DATE,
  updated: "2026-12-05",
  reviewed: DATE,
  title: "Free dental patient education videos: what a practice can legally share, embed or reuse",
  seoTitle: "Free dental patient education videos: what's allowed",
  seoDescription: "Where a dental practice can find free patient education videos (NIDCR, MedlinePlus, YouTube), and when it may share, embed, download or brand them.",
  description:
    "Where a US dental practice can find free patient education videos and what it may do with them: YouTube links and embeds, public-domain NIDCR and MedlinePlus material, and ADA content.",
  h1: "Free dental patient education videos: what a practice can legally share",
  intro:
    "Free to watch is not free to repost. A dental practice can usually link to or embed public YouTube videos, and can reuse most material from NIDCR and MedlinePlus's own videos, which are largely in the public domain. Downloading someone else's video, re-uploading it or adding your logo usually needs the owner's written permission.",
  takeaways: [
    "Linking to or embedding a public YouTube video is allowed; downloading and re-uploading it is not, without permission.",
    "Most NIDCR website material is in the public domain unless noted otherwise; credit NIDCR and do not use the NIH logo.",
    "MedlinePlus's own videos are public domain, but its A.D.A.M. encyclopedia videos are copyrighted.",
    "ADA and MouthHealthy content needs the ADA's written permission to republish.",
  ],
  sections: [
    {
      heading: "What can a dental practice do with free videos?",
      paragraphs: [
        "Four things are often confused: watching a video, linking to it, embedding it with the original player, and downloading it to post as your own file. The first three are usually fine for public videos. The fourth is copying, and it needs either a public-domain source or the owner's permission.",
      ],
      table: {
        caption: "Free dental video sources and what a US practice may usually do (terms read 2026-11-29)",
        columns: ["Source", "Link or embed", "Download, re-upload or brand", "Conditions"],
        rows: [
          ["Other channels' YouTube videos", "Yes, through YouTube's share link or embeddable player", "No, unless YouTube's service allows it or the owner gives written permission", "YouTube's Terms of Service"],
          ["NIDCR (part of NIH)", "Yes", "Mostly yes: most website material is in the public domain unless otherwise noted", "Credit NIDCR with the publication name, URL and date; some images are copyrighted; NIH and HHS logos are not public domain"],
          ["MedlinePlus (National Library of Medicine)", "Yes", "Yes for MedlinePlus's own videos and tutorials; no for A.D.A.M. Medical Encyclopedia articles and videos", "Credit “Courtesy of MedlinePlus from the National Library of Medicine”; copyrighted items are labeled near the bottom of the page"],
          ["ADA and MouthHealthy", "Links are allowed if they do not use ADA marks or imply endorsement", "No, without the ADA's prior written permission", "ADA terms of use"],
          ["Other US federal agencies", "Yes", "Often: works of the US government are not subject to copyright", "Check each page; agencies may include licensed third-party material"],
        ],
        note: "Terms change and individual items can be exceptions. Check the notice on the page you take a video from.",
      },
    },
    {
      heading: "Can a practice post someone else's YouTube video on Instagram or TikTok?",
      paragraphs: [
        "Not as a downloaded file. YouTube's Terms of Service let you show videos through the embeddable YouTube player and forbid downloading, reproducing or redistributing content except as the service expressly allows or with written permission from YouTube and the rights holders. Re-uploading a dental video from another channel to your practice's Reels is that kind of redistribution.",
        "What you can do is share the link, for example as a link in a Story or in your bio, or embed the video on your website with YouTube's own player. If you want a specific video as your own post, ask the channel owner for written permission, and keep it.",
      ],
    },
    {
      heading: "Can we use NIDCR or MedlinePlus videos with our logo?",
      paragraphs: [
        "Public-domain material can generally be copied and adapted, and works of the US government are not subject to copyright under 17 U.S.C. § 105. NIDCR says most information on its website is in the public domain and may be freely downloaded and reproduced unless otherwise noted, and asks you to credit NIDCR, the publication name, the URL and the date. MedlinePlus lists its own videos and tutorials among its public-domain content.",
        "Three cautions. First, “unless otherwise noted” matters: both sites include copyrighted items, and MedlinePlus's A.D.A.M. encyclopedia videos are licensed only for MedlinePlus. Second, the NIH and HHS logos are not in the public domain, and nothing you post should suggest the agency endorses your practice. Third, a video made years ago may not match current guidance; watch it in full before you share it, as you would any advice you put your name to.",
      ],
    },
    {
      heading: "What about the ADA, MouthHealthy and manufacturers' videos?",
      paragraphs: [
        "The ADA's terms of use for its websites, including MouthHealthy, say that items on the sites are protected by the ADA's copyright and that reproduction or republication is prohibited without prior written permission. Links are allowed if they do not use ADA marks or suggest that the ADA endorses your practice. Linking a patient to a MouthHealthy page is fine; re-posting its video as your own is not, without permission.",
        "Some product manufacturers give practices patient-education videos about their products. Those come with their own terms, often limited to practices that offer the product, and they may count as promoting that brand. Read the terms, and remember that the practice is responsible for every claim in what it posts.",
      ],
    },
    {
      heading: "Do free videos work on a practice's social media?",
      paragraphs: [
        "They work well as links: a public agency video is a trustworthy answer to send a patient who asked a question. As posts in your own feed they fit less well. Most public libraries were made for websites and waiting rooms, so they are often horizontal, longer than a short vertical feed favors, and carry another organization's name rather than your practice's. People also tend to trust the practice they will visit when the answer comes from that practice.",
        "For the waiting room, public-domain videos are a reasonable starting loop if they are accurate and captioned; see the [dental waiting room TV](guide:dental-waiting-room-tv-videos) guide. Be wary of “free download” sites that offer other companies' videos with no license: free to download is not the same as licensed to show.",
      ],
    },
    {
      heading: "What about fair use?",
      paragraphs: [
        "US copyright law allows limited use of a work for purposes such as commentary, criticism and news reporting, and the US Copyright Office explains that whether a use is fair depends on all the circumstances, with no set amount that is always allowed. Reposting a whole educational video to promote a practice is a poor fit for it. Do not plan a social media routine around fair use; plan it around sources you may use.",
      ],
    },
    {
      heading: "When does making or buying videos make more sense?",
      paragraphs: [
        "When you want to post regularly in your own feed, under your own name, on the treatments you offer. The honest options are filming short answers yourself, licensing a chairside video library, hiring an agency or using software; [the four ways to get patient education videos](guide:best-way-to-get-patient-education-videos) compares them, and [dental videos without being on camera](guide:dental-videos-without-being-on-camera) covers the no-filming routes. For a side-by-side look at the tools, see [DentVideo, an agency, Canva or ChatGPT](video:dentvideo-vs-agency-canva-chatgpt).",
        "[DentVideo](landing:) is one of those options: every Monday it makes five narrated, captioned vertical videos in your clinic's colors, only on treatments you offer, each software-checked for clinical accuracy and advertising rules. The videos are yours to post once you approve them. It is a paid plan, not a free library; you can [see a live preview with your logo](start:) before choosing one.",
      ],
    },
  ],
  faq: [
    { q: "Where can I find free dental patient education videos?", a: "Public sources include NIDCR, part of the National Institutes of Health, and MedlinePlus from the National Library of Medicine. Many dental organizations and practices also publish videos on YouTube, which you can link to or embed but not download and re-upload without permission." },
    { q: "Can I download free dental videos and post them on our page?", a: "Only if they are in the public domain or the owner allows it in writing. Most NIDCR material and MedlinePlus's own videos are public domain; YouTube's terms forbid downloading other channels' videos." },
    { q: "Can I add our practice logo to a public-domain video?", a: "Generally yes for truly public-domain material, but do not use the NIH or HHS logos or suggest the agency endorses you, credit the source as it asks, and check that the content is current." },
    { q: "Are free waiting room videos licensed for public display?", a: "Only the ones whose terms say so, or public-domain material. A video being free to download from a website does not mean it is licensed for display in a business." },
    { q: "Is this legal advice?", a: "No. It is a general overview of the terms these sources published on 29 November 2026. For a specific video, read its notice or ask the owner." },
    { q: "What if the free videos are not enough?", a: "Paid libraries license finished explainer videos for the chair and the website. [dental patient education video libraries compared](video:dental-patient-education-video-libraries-compared) sets four of them side by side from their own pages, with dates." },
  ],
  sources: [YT_TERMS, NIDCR_POLICIES, MEDLINEPLUS_USE, USC_105, ADA_TERMS, COPYRIGHT_FAIR_USE],
};

/** In hub order: the rules question first, then the two how-to guides. */
export const SOCIAL_VIDEO_EN: Guide[] = [AI_LABELS, MUSIC, FREE_VIDEOS];
