import type { Guide } from "../dentvideo";

// Three US-first English guides (2026-12-03) for the questions a US practice
// asks once it publishes patient-education video: captions and disability law,
// Spanish-language videos, and using a general AI chatbot for posts. Each was
// picked for a buyer who would otherwise do the work by hand, and each answers
// one question completely.
//
// Every legal fact was read on the official text on 2026-12-03: Cornell LII
// (45 CFR 84.84, 84.85, 92.201, 92.204, 160.103, 164.502, 164.508, 164.514;
// 16 CFR 14.9 and 465.2; 42 U.S.C. 12181), govinfo.gov (the 2024 Section 1557
// rule's Medicare Part B interpretation and the 2 June 2026 vacatur notice),
// ADA.gov (DOJ web guidance), W3C (WCAG 2.1 Understanding 1.2.2 and 1.2.5),
// YouTube Help, the CDA and AGD articles, the Census Bureau, MedlinePlus, NIDCR,
// the ADA's Toothflix page, the FTC's 2024 AI release and the ADA Code PDF.
// hhs.gov refused this session's requests, so no hhs.gov page is cited; the
// same facts are cited from the regulation text and the Federal Register.
// No statistics beyond the one Census figure quoted with its year, no prices,
// no percentages, no claim that a law requires more than its text says.

const DOJ_WEB = {
  label: "U.S. Department of Justice, ADA.gov: Guidance on Web Accessibility and the ADA (18 March 2022)",
  url: "https://www.ada.gov/resources/web-guidance/",
};
const USC_12181 = {
  label: "42 U.S.C. § 12181(7)(F): a professional office of a health care provider is a public accommodation (Cornell LII)",
  url: "https://www.law.cornell.edu/uscode/text/42/12181",
};
const CFR_84_84 = {
  label: "45 CFR § 84.84: Section 504 requirements for web and mobile accessibility (WCAG 2.1 Level AA; dates as extended by the May 2026 interim final rule) (Cornell LII)",
  url: "https://www.law.cornell.edu/cfr/text/45/84.84",
};
const CFR_84_85 = {
  label: "45 CFR § 84.85: exceptions, including archived content and social media posts made before the compliance date (Cornell LII)",
  url: "https://www.law.cornell.edu/cfr/text/45/84.85",
};
const CFR_92_204 = {
  label: "45 CFR § 92.204: Section 1557, accessibility of information and communication technology (Cornell LII)",
  url: "https://www.law.cornell.edu/cfr/text/45/92.204",
};
const FR_1557_2024 = {
  label: "Federal Register, 6 May 2024, Nondiscrimination in Health Programs and Activities final rule, part III: Medicare Part B funding meets the definition of federal financial assistance (govinfo)",
  url: "https://www.govinfo.gov/content/pkg/FR-2024-05-06/html/2024-08711.htm",
};
const FR_IFR_2026 = {
  label: "Federal Register, 11 May 2026: HHS interim final rule extending the Section 504 web and mobile accessibility compliance dates (govinfo)",
  url: "https://www.govinfo.gov/content/pkg/FR-2026-05-11/html/2026-09266.htm",
};
const FR_VACATUR_2026 = {
  label: "Federal Register, 2 June 2026: Notice of vacatur regarding certain provisions of the 2024 Section 1557 rule (the other provisions remain in force) (govinfo)",
  url: "https://www.govinfo.gov/content/pkg/FR-2026-06-02/html/2026-11015.htm",
};
const WCAG_122 = { label: "W3C: Understanding WCAG 2.1 Success Criterion 1.2.2, Captions (Prerecorded), Level A", url: "https://www.w3.org/WAI/WCAG21/Understanding/captions-prerecorded.html" };
const WCAG_125 = { label: "W3C: Understanding WCAG 2.1 Success Criterion 1.2.5, Audio Description (Prerecorded), Level AA", url: "https://www.w3.org/WAI/WCAG21/Understanding/audio-description-prerecorded.html" };
const YT_AUTO = { label: "YouTube Help: Use automatic captioning (quality may vary; review captions)", url: "https://support.google.com/youtube/answer/6373554" };
const CDA_AWDA = {
  label: "California Dental Association: Digital accessibility lawsuits are on the rise. Is your website AwDA compliant? (6 December 2022)",
  url: "https://www.cda.org/newsroom/newsroom-archives/digital-accessibility-lawsuits-are-on-the-rise-is-your-website-awda-compliant/",
};
const AGD_PRIMER = { label: "Academy of General Dentistry, AGD Impact: Website accessibility for dentists, a primer (28 November 2022)", url: "https://agd.org/constituent/news/2022/11/28/website-accessibility-for-dentists-a-primer" };

const CENSUS_LANG = {
  label: "U.S. Census Bureau: What languages do we speak in the United States? (6 December 2022, 2019 American Community Survey)",
  url: "https://www.census.gov/library/stories/2022/12/languages-we-speak-in-united-states.html",
};
const MEDLINEPLUS_ES = { label: "MedlinePlus en español (National Library of Medicine): Salud dental", url: "https://medlineplus.gov/spanish/dentalhealth.html" };
const NIDCR_ES = { label: "National Institute of Dental and Craniofacial Research (NIDCR): información en español", url: "https://www.nidcr.nih.gov/espanol" };
const ADA_TOOTHFLIX = { label: "American Dental Association: Toothflix patient education videos, English and Spanish voiceovers (product page)", url: "https://engage.ada.org/page/toothflix" };
const CFR_92_201 = {
  label: "45 CFR § 92.201: Section 1557, meaningful access for individuals with limited English proficiency, including review of machine translation (Cornell LII)",
  url: "https://www.law.cornell.edu/cfr/text/45/92.201",
};
const CFR_14_9 = {
  label: "16 CFR § 14.9: FTC policy on clear and conspicuous disclosures in foreign language advertising (Cornell LII)",
  url: "https://www.law.cornell.edu/cfr/text/16/14.9",
};
const DOJ_LEP = { label: "U.S. Department of Justice, Civil Rights Division: Limited English Proficiency (LEP.gov)", url: "https://www.justice.gov/crt/limited-english-proficiency" };

const CFR_160_103 = { label: "45 CFR § 160.103: HIPAA definitions, including business associate and protected health information (Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/160.103" };
const CFR_164_501 = { label: "45 CFR § 164.501: HIPAA definitions, including marketing (Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.501" };
const CFR_164_502 = { label: "45 CFR § 164.502(e): disclosures to business associates need a written agreement (Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.502" };
const CFR_164_508 = { label: "45 CFR § 164.508(a)(3): an authorization is required to use protected health information for marketing (Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.508" };
const CFR_164_514 = { label: "45 CFR § 164.514(b): de-identification, including the list of identifiers to remove (Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.514" };
const CDA_AI = {
  label: "California Dental Association: AI in dentistry, what are the HIPAA violation risks? (27 August 2025)",
  url: "https://www.cda.org/newsroom/endorsed-services/ai-in-dentistry-what-are-the-hipaa-violation-risks/",
};
const FTC_AI_COMPLY = {
  label: "Federal Trade Commission: FTC announces crackdown on deceptive AI claims and schemes (25 September 2024)",
  url: "https://www.ftc.gov/news-events/news/press-releases/2024/09/ftc-announces-crackdown-deceptive-ai-claims-schemes",
};
const FTC_465 = {
  label: "FTC Trade Regulation Rule on the Use of Consumer Reviews and Testimonials, 16 CFR § 465.2: fake or false reviews and testimonials (Cornell LII)",
  url: "https://www.law.cornell.edu/cfr/text/16/465.2",
};
const ADA_CODE_2025 = {
  label: "American Dental Association: Principles of Ethics and Code of Professional Conduct, 2025 edition, Section 5.F and advisory opinion 5.F.1 (PDF)",
  url: "https://www.ada.org/-/media/project/ada-organization/ada/ada-org/files/about/2025_code_of_ethics_full.pdf",
};

const DATE = "2026-12-03";

const CAPTIONS: Guide = {
  locale: "en",
  slug: "captions-for-dental-videos-ada-accessibility",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Do dental practice videos need captions? Disability law, Section 504 and WCAG for US practices",
  seoTitle: "Do dental practice videos need captions?",
  seoDescription: "What the Americans with Disabilities Act, the HHS Section 504 web rule and WCAG 2.1 say about captions on a US dental practice's videos, with a checklist.",
  description:
    "Whether a US dental practice must caption its videos: the Americans with Disabilities Act, the HHS Section 504 rule for practices paid by Medicaid, CHIP or Medicare Part B, WCAG 2.1 and a checklist.",
  h1: "Do dental practice videos need captions?",
  intro:
    "Treat captions as required. The Justice Department lists videos without captions as a barrier under the Americans with Disabilities Act, and a dentist's insurer settled a claim over uncaptioned practice videos. Practices that receive federal funds such as Medicaid, CHIP or Medicare Part B payments generally must also meet WCAG 2.1 AA online from May 2027 or May 2028.",
  takeaways: [
    "The Justice Department lists “no captions on videos” as a web barrier under the Americans with Disabilities Act, and a dentist's office is a public accommodation.",
    "Under an HHS rule, practices paid by Medicaid, CHIP or Medicare Part B need WCAG 2.1 AA websites from 11 May 2027 (under 15 employees: 10 May 2028).",
    "WCAG requires captions for prerecorded video with sound, including who is speaking and meaningful sounds; captions burned into the picture count.",
    "Automatic captions are a draft: YouTube itself says they can misrepresent what was said and should always be reviewed.",
  ],
  sections: [
    {
      heading: "Which laws reach a dental practice's videos?",
      paragraphs: [
        "In this guide, “ADA” means the Americans with Disabilities Act, not the American Dental Association. Three federal texts matter for a US practice, plus state law. None of them names Instagram Reels or waiting room screens, but all of them reach the information a practice offers to the public, and a video is one of the main ways it now does that.",
      ],
      table: {
        caption: "Federal texts on accessible video for dental practices (read 2026-12-03)",
        columns: ["Text", "Who it covers", "What it says about video", "Status"],
        rows: [
          [
            "Americans with Disabilities Act, Title III",
            "Businesses open to the public. The statute lists the “professional office of a health care provider” as a public accommodation.",
            "The Justice Department's 2022 guidance lists “no captions on videos” among web barriers and names WCAG as helpful guidance. It says businesses have flexibility in how they comply.",
            "No detailed federal web regulation for private businesses. The guidance itself has no force of law; the statute does.",
          ],
          [
            "Section 504, HHS rule (45 CFR 84.84)",
            "Recipients of HHS federal financial assistance, which can include practices paid through Medicaid, CHIP or Medicare Part B",
            "Web content and mobile apps must meet WCAG 2.1 Level A and AA, which include captions and audio description for prerecorded video",
            "From 11 May 2027 with 15 or more employees, 10 May 2028 with fewer (extended by an HHS interim final rule published 11 May 2026; check for later changes)",
          ],
          [
            "Section 1557 of the Affordable Care Act (45 CFR 92.204)",
            "Covered entities: health programs that receive federal financial assistance",
            "Health programs offered through information and communication technology must be accessible; websites and apps follow the Section 504 standard",
            "In force. A court vacated other parts of the 2024 rule (gender identity), as recorded in a June 2026 notice; not these",
          ],
        ],
        note: "General information, not legal advice. Whether a particular practice is covered depends on its payers and facts; ask a healthcare attorney.",
      },
      after: [
        "State law can add to this. The California Dental Association describes California courts as allowing “tester” suits, in which a plaintiff visits websites to check their accessibility. Its 2022 article reports a claim against a dentist over patient review videos on the practice website that had no closed captions; according to the CDA, the website was found noncompliant as alleged and the dental insurer settled.",
      ],
    },
    {
      heading: "Does the HHS rule apply to a private dental practice?",
      paragraphs: [
        "It applies to recipients of federal financial assistance from HHS. For a dental practice, the usual route is payment through Medicaid or CHIP. In its 2024 Section 1557 rule, HHS also changed its long-standing view and now treats Medicare Part B payments as federal financial assistance, so civil rights rules apply to practices that receive them. A practice that sees only privately insured and self-paying patients is outside the HHS rule, but still inside the Americans with Disabilities Act.",
        "Section 1557 was challenged in court. A notice in the Federal Register on 2 June 2026 records that a court vacated the provisions of the 2024 rule that extended sex discrimination to gender identity, and states that the other provisions of the rule remain in force. The accessibility and language-access sections are among those other provisions.",
        "If you are unsure whether your practice is a recipient, the cautious reading is that it is: the work involved for videos is small, and it is the same work the Americans with Disabilities Act already points to.",
      ],
    },
    {
      heading: "What must captions include to meet WCAG?",
      paragraphs: [
        "WCAG 2.1 Success Criterion 1.2.2, at the basic Level A, requires captions for all prerecorded audio content in synchronized media. The W3C's explanation adds that captions carry more than dialogue: they identify who is speaking and include meaningful sounds. Captions that leave out dialogue or important sounds fail the criterion.",
        "Captions can be closed, switched on by the viewer, or open, burned into the picture. The W3C lists open captions as a sufficient technique, and for social media they are the practical choice: they show on every platform and on a phone with the sound off.",
        "Level AA adds audio description for prerecorded video (Success Criterion 1.2.5). The W3C notes that no extra audio description is needed when all the important information in the picture is already in the soundtrack. For a narrated explainer, that means the narrator should say what matters on screen: if a title card reads “Call us if the swelling grows after 48 hours”, the narration should say it too.",
      ],
      list: [
        "Every spoken word is in the captions, in sync with the voice",
        "When more than one person speaks, the captions show who is talking",
        "Meaningful sounds are captioned, for example [drill sound] when the video is about it",
        "Text that appears only on screen is also read aloud, or the video has a text alternative",
        "Captions are large enough to read on a phone and do not cover important parts of the picture",
      ],
    },
    {
      heading: "Are automatic captions good enough?",
      paragraphs: [
        "They are a draft. YouTube's own help page says its automatic captions are generated by machine learning, that their quality may vary, and that they might misrepresent what was said because of pronunciation, accents, dialects or background noise. It asks creators to review captions and edit what is wrong. The AGD's 2022 primer for dentists gives the same advice: even when software generates the captions, review them against the audio.",
        "Dental vocabulary is where automatic captions most often slip: treatment names, anatomy and brand names come out as similar-sounding everyday words. A caption that turns a treatment into a different word is not only an accessibility gap, it is a wrong health statement under the practice's name.",
      ],
      list: [
        "Read every caption once with the sound on before posting",
        "Check treatment names, numbers, times and doses word by word",
        "Fix line breaks that split a term across two caption screens",
        "Keep a corrected subtitle file (.srt) so the next upload does not start from the automatic version again",
      ],
    },
    {
      heading: "Do social media posts count, or only the website?",
      paragraphs: [
        "The HHS rule covers web content and mobile apps that a recipient provides or makes available, directly or through contracts. Its list of exceptions includes social media posts made before the date the practice must comply, which implies that posts made after that date are in scope. Content posted by third parties, such as a patient's comment, is excepted unless the third party posts on the practice's behalf.",
        "Under the Americans with Disabilities Act, the Justice Department's guidance speaks of the online goods and services a business offers. Whatever the legal reach, captions cost little to add, and they also help anyone who watches with the sound off. For the practice, the simplest rule is the same for every channel: no video goes out without accurate captions.",
        "The same applies to the waiting room screen: a video playing without sound is only useful with captions. The [dental waiting room TV](guide:dental-waiting-room-tv-videos) guide covers what else to check there, and [Instagram for dentists](guide:instagram-videos-for-dentists) covers formats for each platform.",
      ],
    },
    {
      heading: "A caption checklist for the practice",
      ordered: true,
      paragraphs: ["One routine for every video, whoever made it:"],
      list: [
        "Before posting, play the video once with sound and once without: with the sound off, can a patient follow it from the captions alone?",
        "Compare the captions with the narration word by word, especially treatment names and numbers.",
        "Make sure anything shown only as text on screen is also said aloud, or written in the post's text.",
        "On the website, use a player that shows closed captions, or upload the video with open captions; add the subtitle file where the player supports it.",
        "Read the caption text against your state's advertising rules too; our free [“Is my post allowed?” checker](checker:) gives a first pass for US rules. It is a filter, not legal advice.",
        "Keep the final video and its subtitle file together, so a correction is made once.",
      ],
      after: [
        "Captions do not replace other duties. A patient who is deaf or hard of hearing may still need an interpreter or other aid for treatment conversations, and a patient's own image in a video needs written authorization; see [patient consent on dental social media](guide:patient-consent-dental-social-media) and the [US dental advertising rules](guide:dental-advertising-rules-us).",
      ],
    },
    {
      heading: "How does DentVideo handle captions?",
      paragraphs: [
        "Every video [DentVideo](landing:) makes is narrated and carries captions of the narration in the picture, so they show on every platform and with the sound off. The clinic can also download the narration as a subtitle file (.srt) with the video, for YouTube, Facebook or a website player. Nothing is published until the dentist has watched and approved the video, which is also the moment to read the captions.",
        "For videos in Spanish as well as English, see [Spanish dental patient education videos](guide:spanish-dental-patient-education-videos). You can [see a live preview with your logo](start:) before choosing a plan.",
      ],
    },
  ],
  faq: [
    { q: "Does the Americans with Disabilities Act require captions on a dental practice's videos?", a: "No federal regulation spells it out for private businesses, but the Justice Department lists videos without captions as a web barrier under the law, a dentist's office is a public accommodation, and, according to the California Dental Association, a claim over uncaptioned practice videos has been settled. Captioning every video is the safe default." },
    { q: "When does the HHS Section 504 web rule apply to dental practices?", a: "To recipients of HHS federal financial assistance, which can include practices paid through Medicaid, CHIP or Medicare Part B: from 11 May 2027 with 15 or more employees, and from 10 May 2028 with fewer than 15, dates extended by an HHS interim final rule in May 2026; check for later changes. The standard is WCAG 2.1 Level AA." },
    { q: "Are Instagram's or YouTube's automatic captions enough?", a: "Not without review. YouTube says its automatic captions can misrepresent what was said and asks creators to review and edit them. Check treatment names and numbers word by word before posting." },
    { q: "Do burned-in captions count?", a: "Yes. The W3C lists open captions, which are always visible, as a sufficient way to meet WCAG's captions requirement. They also show on every social platform and on a muted phone." },
    { q: "Do old social media posts have to be fixed?", a: "Under the HHS rule, social media posts made before the practice's compliance date are excepted. Videos on the practice's own website are not covered by that exception, unless they qualify as archived content (84.85(a)), so caption the ones still in use." },
    { q: "Is this legal advice?", a: "No. It is a general overview of federal texts as published on 3 December 2026. State law can add requirements; ask a healthcare attorney about your practice." },
  ],
  sources: [DOJ_WEB, USC_12181, CFR_84_84, CFR_84_85, FR_IFR_2026, CFR_92_204, FR_1557_2024, FR_VACATUR_2026, WCAG_122, WCAG_125, YT_AUTO, CDA_AWDA, AGD_PRIMER],
};

const SPANISH: Guide = {
  locale: "en",
  slug: "spanish-dental-patient-education-videos",
  category: "video",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Spanish dental patient education videos for US practices: where to get them and what to check",
  seoTitle: "Spanish dental patient education videos",
  seoDescription: "Where a US dental practice can get patient education videos in Spanish, which Spanish to use, what HHS and FTC rules say, and how to check a translation.",
  description:
    "Where a US dental practice can get patient education videos in Spanish (free sources, licensed libraries, made for the practice), which Spanish to use, the HHS and FTC rules, and a checklist.",
  h1: "Spanish patient education videos for US dental practices",
  intro:
    "A US dental practice can get Spanish patient education videos from free public sources such as MedlinePlus en español, from a licensed library with Spanish versions such as the ADA's Toothflix, or made for the practice. Have a Spanish-speaking clinician or qualified translator check each one, and never let a video replace an interpreter in treatment or consent conversations.",
  takeaways: [
    "In 2019, 67.8 million people in the US spoke a language other than English at home, and Spanish was the most common, according to the Census Bureau.",
    "Free Spanish dental material exists from MedlinePlus and NIDCR; the ADA sells Toothflix videos with Spanish voiceovers.",
    "Practices covered by Section 1557 must have machine translation reviewed by a qualified human translator when the text is critical, technical or accuracy is essential.",
    "Education videos never replace a qualified interpreter for treatment or consent conversations.",
  ],
  sections: [
    {
      heading: "Why offer videos in Spanish?",
      paragraphs: [
        "Because many patients follow health information more comfortably in Spanish. The Census Bureau reported that in 2019 almost one in five people in the US, 67.8 million, spoke a language other than English at home, and that Spanish was the most common of those languages. Many of them also speak English well; others speak it less than very well, and a video in their own language is easier to follow and to pass on to the family member who makes the dental decisions.",
        "Video helps where written translation does not reach: a short narrated explainer can be sent by text after a visit, played in the waiting room and posted on the practice's channels. It works for patients who read little in any language, as long as it is narrated and not just captioned.",
      ],
    },
    {
      heading: "Where can a practice get Spanish dental videos?",
      paragraphs: ["Four routes, each with its own fit. The terms below are as published by each source when this guide was reviewed."],
      table: {
        caption: "Sources of Spanish patient education video for a US practice (read 2026-12-03)",
        columns: ["Route", "Examples", "What to know"],
        rows: [
          [
            "Free public material",
            "MedlinePlus en español (National Library of Medicine), NIDCR's Spanish pages",
            "Reliable and free to link. Much US government material is public domain, but check each item's notice before reusing it; see [free dental patient education videos](guide:free-dental-patient-education-videos). Not branded to your practice.",
          ],
          [
            "Licensed library",
            "ADA Toothflix: 34 topic videos; available in English and with Spanish voiceovers",
            "A one-time purchase for one dental office, provided as links to embed on the website, show chairside or email to patients. The page does not mention social media use, so ask before posting the videos there.",
          ],
          [
            "Filmed by a bilingual team member",
            "A dentist, hygienist or assistant who speaks Spanish answers common questions on a phone",
            "Personal and trusted, but it takes time each week, and the clinical content still needs a dentist's check.",
          ],
          [
            "Made for the practice",
            "An agency, or software that makes videos in Spanish",
            "Branded and on your own treatments. Ask who checks the Spanish and the clinical content before you see it, and who approves.",
          ],
        ],
        note: "Library terms change. Read the current license before showing or posting any video you did not make.",
      },
    },
    {
      heading: "Which Spanish should the videos use?",
      paragraphs: [
        "The Spanish your patients speak. For most US practices that is Latin American Spanish: “ustedes” for more than one person rather than “vosotros”, and everyday words such as “lentes” and “celular” rather than the forms used in Spain. A video narrated with a Castilian accent, or written with Spain's vocabulary, sounds imported to many patients in the Americas even when every word is correct.",
        "Decide on a form of address and keep it. Many health materials address adults as “usted”; a younger practice voice may prefer “tú”. Mixing the two in one video reads as careless. Keep treatment names consistent too: pick one term for each treatment, use it in every video and caption, and use the same one the team uses at the chair.",
      ],
    },
    {
      heading: "What do federal rules say about Spanish-language materials?",
      paragraphs: [
        "Section 1557 of the Affordable Care Act applies to health programs that receive federal financial assistance, which can include practices paid through Medicaid, CHIP or, since HHS's 2024 rule, Medicare Part B. Its language-access section, 45 CFR 92.201, requires such a practice to take reasonable steps to give meaningful access to each patient with limited English proficiency. When translation is required it must be done by a qualified translator, and machine translation must be reviewed by a qualified human translator when the text is critical to a patient's rights or access, when accuracy is essential, or when it contains complex or technical language. The same section forbids relying on staff who are not qualified, and on minor children except as a stopgap in an emergency.",
        "A general education video is not a consent form or a treatment plan, but dental explanations are technical, and the review rule describes them well. The safe habit is the same for every Spanish video, covered practice or not: a qualified Spanish speaker watches it before it is used. A June 2026 notice in the Federal Register records a court order that vacated provisions of the 2024 rule on gender identity, and states that the provisions it does not list remain in force; the language-access section is not among those vacated.",
        "Advertising rules do not change with the language. The FTC's policy on foreign language advertising (16 CFR 14.9) says that a required disclosure must appear in the language of the target audience, ordinarily the language the ad mainly uses: a Spanish post that needs a disclaimer needs it in Spanish. State dental board advertising rules apply to a Spanish post as to an English one; the [US dental advertising rules](guide:dental-advertising-rules-us) guide sets out the Texas, Florida and California texts.",
      ],
    },
    {
      heading: "How do you check a Spanish video before using it?",
      ordered: true,
      paragraphs: ["A review routine that works whether the video was licensed, filmed or generated:"],
      list: [
        "A Spanish-speaking dentist, hygienist or qualified translator watches the whole video with sound, not only the captions.",
        "Check every clinical statement against what the practice tells patients in English: times, quantities, warning signs and when to call.",
        "Check that treatment names match the terms the team uses at the chair.",
        "Read the captions against the narration: they should say the same thing, in the same words.",
        "Look for claims that the rules restrict in any language, such as “sin dolor”, guarantees, prices and discounts. Our free [“Is my post allowed?” checker](checker:) works on Spanish text.",
        "Keep the approved video with the name of the person who checked it and the date.",
      ],
      after: [
        "Never put a patient's name, photo or story in a Spanish video without a signed HIPAA authorization, in a language the patient reads; see [patient consent on dental social media](guide:patient-consent-dental-social-media).",
      ],
    },
    {
      heading: "Where should a practice use Spanish videos?",
      paragraphs: [
        "On social media, a separate Spanish post usually reads better than one post with two languages in the caption, and it lets the platform show each version to the people who use that language. On the website, put Spanish videos on a Spanish page rather than mixing them into an English one. In the waiting room, alternate Spanish and English videos in the loop, with captions on both; see [dental waiting room TV](guide:dental-waiting-room-tv-videos).",
        "After a visit, a link to the right video sent by text is often the most useful use of all. Send only the link and a general line, with no treatment details in the message itself, and follow your practice's policy on texting patients. Every video still needs captions for patients who are deaf or hard of hearing; see [do dental practice videos need captions?](guide:captions-for-dental-videos-ada-accessibility).",
      ],
    },
    {
      heading: "How does DentVideo handle Spanish?",
      paragraphs: [
        "[DentVideo](landing:) makes patient education videos in ten languages, Spanish included. A practice can choose Spanish as its main language, and on the Practice plan every weekly video is also delivered in a second language the practice chooses, narrated and captioned in that language and checked the same way, as a separate file. For a practice in the US, the Spanish is written and narrated as Latin American Spanish.",
        "The Spanish scripts are written by software, not by a certified translator, and each one is software-checked for clinical accuracy and advertising rules. That is why the review routine above still applies: nothing is published until the dentist approves it, and a practice with patients who rely on Spanish should have a Spanish speaker on the team watch the Spanish version before approving it. You can [see a live preview with your logo](start:) before choosing a plan, and [patient education videos for US dental practices](guide:patient-education-videos-us-dental-practices) covers the US rules for the English videos.",
      ],
    },
  ],
  faq: [
    { q: "Where can I find free dental videos in Spanish?", a: "MedlinePlus en español from the National Library of Medicine and the Spanish pages of the National Institute of Dental and Craniofacial Research are public sources. Link to them freely; check each item's notice before reusing a file." },
    { q: "Does the ADA have patient education videos in Spanish?", a: "The ADA's Toothflix page says its videos are available in English and with Spanish voiceovers, with 34 topic videos. It is sold as a one-time purchase for one office." },
    { q: "Can I use machine translation for patient materials?", a: "For a practice covered by Section 1557, machine translation of critical or technical content must be reviewed by a qualified human translator. For any practice, have a qualified Spanish speaker check a translated video before using it." },
    { q: "Should our Spanish videos use usted or tú?", a: "Either can work; many health materials use “usted” with adults. Choose one for the practice and use it in every video and caption." },
    { q: "Can a Spanish video replace an interpreter?", a: "No. Education videos support a conversation; they do not replace a qualified interpreter for treatment decisions or consent." },
  ],
  sources: [CENSUS_LANG, MEDLINEPLUS_ES, NIDCR_ES, ADA_TOOTHFLIX, CFR_92_201, FR_1557_2024, FR_VACATUR_2026, CFR_14_9, DOJ_LEP],
};

const CHATGPT: Guide = {
  locale: "en",
  slug: "chatgpt-for-dental-social-media-hipaa",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Can dentists use ChatGPT for social media posts? HIPAA, FTC and accuracy checks",
  seoTitle: "Can dentists use ChatGPT for social media posts?",
  seoDescription: "When a dental practice can use ChatGPT or another AI chatbot for posts, where HIPAA draws the line, what the FTC and ADA Code add, and a review routine.",
  description:
    "When a dental practice can use ChatGPT or another AI chatbot for social media posts, where HIPAA draws the line on patient information, what the FTC and the ADA Code add, and a review routine.",
  h1: "Can dentists use ChatGPT for social media posts?",
  intro:
    "Yes, for general posts with no patient information, such as a flossing tip or an explainer on crowns. The line is protected health information: keep names, photos, reviews, dates and chart details out of any chatbot unless the vendor has signed a business associate agreement covering that use, and have a dentist check every clinical statement.",
  takeaways: [
    "A general AI chatbot is fine for posts with no patient information, as long as a dentist checks the clinical content.",
    "A vendor that receives patient information on a practice's behalf is a business associate under HIPAA and needs a written agreement first.",
    "Removing a name does not de-identify a patient: dates, photos of the face and other identifiers count too.",
    "The FTC says there is no AI exemption from the law; AI-written fake reviews or testimonials are unlawful under 16 CFR 465.2.",
  ],
  sections: [
    {
      heading: "What can a practice use ChatGPT for?",
      paragraphs: [
        "General AI chatbots such as ChatGPT are good at first drafts of short, general text. The question is never the tool alone, it is what goes into it and who checks what comes out. The table sorts common social media tasks by that test.",
      ],
      table: {
        caption: "Common social media tasks and a general AI chatbot",
        columns: ["Task", "Fine with a general chatbot?", "Why"],
        rows: [
          ["Ideas for a month of posts on brushing, flossing and checkups", "Yes", "No patient information goes in; a person picks and edits the ideas"],
          ["A caption explaining what a crown or a filling is", "Yes, with a dentist's check", "The text is a clinical statement under the practice's name"],
          ["Office news: new hours, a new team member who agreed to be featured", "Yes", "No patient information; team members agree to their own posts"],
          ["A reply to a patient's online review, pasting the review in", "No", "The review and its author identify a patient; see the HIPAA review guide"],
          ["A post telling a patient's treatment story, with details or photos", "No", "Patient information for marketing needs a written authorization, and the vendor would need an agreement"],
          ["“Patient testimonials” written by the chatbot", "Never", "Fake testimonials are unlawful under FTC rules, whoever writes them"],
        ],
        note: "Our editorial summary of the texts in the sources below. Not legal advice.",
      },
    },
    {
      heading: "Why does patient information change the answer?",
      paragraphs: [
        "Under HIPAA, most dental practices are covered entities, and a company that creates, receives, maintains or transmits protected health information on its behalf is a business associate (45 CFR 160.103). Before disclosing patient information to a business associate, the practice must have satisfactory assurances documented in a written agreement (45 CFR 164.502(e)), the business associate agreement or BAA. Typing a patient's details into a chatbot sends them to the vendor.",
        "The California Dental Association put it plainly in 2025: dentists should never use the free, public version of ChatGPT with patient data, because what is entered there could be used to train the model. It adds that any vendor that can access patient information must sign a BAA, that a practice should confirm its BAA covers the AI features of existing software, and that patient data entered into any AI tool should be kept to the minimum.",
        "Whether a given chatbot plan comes with a BAA is a question for the vendor's current terms, not for a blog post. If you cannot point to a signed agreement that covers the plan your team uses, treat the tool as one that must never see patient information.",
      ],
    },
    {
      heading: "Is removing the patient's name enough?",
      paragraphs: [
        "No. HIPAA's safe-harbor method of de-identification lists the identifiers that must be removed (45 CFR 164.514(b)), and the name is only one of them. The list includes, among others:",
      ],
      list: [
        "All elements of dates directly related to the patient except the year, such as the date of a visit",
        "Telephone numbers, email addresses and account or record numbers",
        "Full-face photographs and comparable images",
        "Biometric identifiers, including voice prints",
        "Any other unique identifying characteristic, and anything the practice knows could identify the patient",
      ],
      after: [
        "In a small community, “a teacher in her forties who came in on Tuesday with a cracked molar” can identify a patient without any name. Write general posts from general knowledge, not from a recent case.",
        "Review replies are where practices most often run into this. [How to respond to a negative dental review under HIPAA](guide:how-to-respond-to-negative-dental-reviews-hipaa) covers what a reply may say, with the HHS cases.",
      ],
    },
    {
      heading: "Does a post about a real patient need an authorization?",
      paragraphs: [
        "Yes, whatever tool writes it. HIPAA defines marketing as a communication about a product or service that encourages people to buy or use it (45 CFR 164.501), and a covered entity must obtain the patient's written authorization for any use of protected health information for marketing (45 CFR 164.508(a)(3)). A social media post featuring a patient's smile, story or case is marketing. The authorization comes first; the chatbot does not change it, and if a chatbot is used to draft the post, the patient information must not go into a tool without a BAA. See [patient consent on dental social media](guide:patient-consent-dental-social-media) for what the form must contain.",
      ],
    },
    {
      heading: "What do the FTC and the ADA Code say about AI-written marketing?",
      paragraphs: [
        "The FTC applies the same advertising law to AI-written content as to anything else. Announcing a 2024 sweep of cases on AI, its chair said that there is no AI exemption from the laws on the books; one of the cases concerned an AI writing tool used to generate fake reviews. The FTC's rule on consumer reviews and testimonials (16 CFR 465.2) makes it unlawful for a business to write or create a review or testimonial that misrepresents that the reviewer exists or used the service. Asking a chatbot for “five patient reviews” to post is exactly that.",
        "For ADA members, Section 5.F of the Code of Ethics prohibits advertising that is false or misleading in any material respect, and advisory opinion 5.F.1 says that a dental health article or message published under a dentist's byline without truthful disclosure of its source and authorship is misleading. If software drafted a post, do not present it as the dentist's own writing. Platforms add their own AI labels for realistic video and audio; see [do AI-made dental videos need a label?](guide:do-ai-dental-videos-need-a-label).",
      ],
    },
    {
      heading: "How accurate is a chatbot on dental facts?",
      paragraphs: [
        "Accurate enough to draft, not accurate enough to post unchecked. General chatbots write fluent, confident text, and fluency hides errors: an outdated instruction, a timeline that is wrong for your practice's protocol, a home remedy presented as treatment, or a source that does not exist. The CDA's advice is the right standard: a clinician reviews every AI output against the standard of care.",
        "Chatbots also reach for the words health advertising rules restrict: “painless”, “permanent”, “guaranteed”, “the latest”, superlatives about the practice. State dental boards apply their rules to every post, however it was written; the [US dental advertising rules](guide:dental-advertising-rules-us) guide sets out the main texts.",
      ],
    },
    {
      heading: "A review routine for AI-drafted posts",
      ordered: true,
      paragraphs: ["Five steps for anything a chatbot drafted, before it is posted:"],
      list: [
        "Confirm that no patient information went into the prompt: no names, dates, photos, reviews or case details.",
        "A dentist reads every clinical statement and corrects anything that differs from what the practice tells patients at the chair.",
        "Remove promises and restricted words; our free [“Is my post allowed?” checker](checker:) flags them for US rules and suggests calmer wording. It is a filter, not legal advice.",
        "Remove any quote, review or story that is not from a real person who agreed to it in writing.",
        "Post under the practice's name, or say plainly that the text was prepared with software and reviewed by the dentist.",
      ],
    },
    {
      heading: "When is a dedicated tool a better fit than a general chatbot?",
      paragraphs: [
        "A general chatbot is a reasonable choice for a practice that posts text now and then and has someone who enjoys editing. It costs little, and with the routine above it is safe for general posts. It is a weaker fit when the goal is finished video every week: the chatbot writes a script, and filming, narration, captions, branding and checking are still the practice's work.",
        "[DentVideo](landing:) is built for that second case. Every Monday it delivers five (seven on Practice) finished, narrated and captioned patient education videos in the clinic's colors and logo, only on treatments the clinic offers, each script software-checked for clinical accuracy and advertising rules before the dentist sees it. The videos are made from the clinic's services and common patient questions, not from patient records, so no patient information is needed to get them. Nothing is posted until the dentist approves it. For a side-by-side look at the options, see [the five ways to make patient education videos, compared](video:ways-to-make-dental-patient-education-videos), or [see a live preview with your logo](start:).",
      ],
    },
  ],
  faq: [
    { q: "Is ChatGPT HIPAA compliant?", a: "HIPAA compliance depends on the use and on the agreement, not on the tool's name. If patient information goes in, the vendor is a business associate and a signed business associate agreement must cover that plan. Without one, use the tool only for text with no patient information." },
    { q: "Can I use ChatGPT to reply to Google reviews?", a: "Only for a generic reply written without pasting the review or the reviewer's details in. A reply must not confirm that the reviewer is a patient or mention any treatment." },
    { q: "Do I have to say a post was written with AI?", a: "No federal rule requires a label on AI-written text. ADA members should not present software-written health content as the dentist's own writing, and platforms ask for labels on realistic AI video and audio." },
    { q: "Can ChatGPT write patient testimonials for our website?", a: "No. The FTC's rule on reviews and testimonials makes it unlawful for a business to create testimonials that misrepresent that the person exists or used the service." },
    { q: "Is this legal advice?", a: "No. It is a general overview of HIPAA, FTC and ADA texts as published on 3 December 2026. Ask a healthcare attorney about your practice's tools and agreements." },
  ],
  sources: [CFR_160_103, CFR_164_501, CFR_164_502, CFR_164_508, CFR_164_514, CDA_AI, FTC_AI_COMPLY, FTC_465, ADA_CODE_2025],
};

/** In hub order: the two rules questions, then the Spanish how-to. */
export const US_PRACTICE_EN: Guide[] = [CAPTIONS, CHATGPT, SPANISH];
