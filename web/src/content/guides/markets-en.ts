import type { Guide } from "../dentvideo";

// Four English rules guides for markets where DentVideo's English ads run but
// no guide existed yet (2026-12-11): Australia (Ahpra and the National Law)
// and Canada (provincial regulators, with Ontario's RCDSO in detail), then
// New Zealand (Dental Council, Fair Trading Act, ASA) and Ireland (Dental
// Council, CCPC, ASA).
//
// Every rule below was read on the official text on 2026-12-11:
// - ahpra.gov.au: Guidelines for advertising a regulated health service
//   (issued 14 December 2020; page reviewed 2 September 2025), sections 3.1,
//   3.2, 4.2, 4.3, 4.4, 4.4.1, 4.1.4 and 4.5, Appendix 1 (s 133 in full) and
//   the note on the 2022 penalty increase (all jurisdictions from July 2024);
//   the Ahpra summary of advertising requirements; the Guidelines for
//   practitioners who advertise higher risk non-surgical cosmetic procedures
//   (issued 2 September 2025), which name dental veneers; and the Dental Board
//   of Australia's 3 June 2025 news item.
// - rcdso.org: the Advertising Guidelines page, the Professional Advertising
//   practice advisory (November 2012) with its excerpt of O. Reg. 853/93,
//   s. 2, paras 60 and 61, "Advertising with Integrity", "Pause. Think. Post."
//   and "Advice on the Use of Patient Images" (RCDSO Connect, Winter 2024);
//   ontario.ca for the regulation itself; cdraf.org for the list of
//   provincial regulators.
// New Zealand and Ireland were added the same day (2026-12-11), each read on
// the official text that day:
// - dcnz.org.nz: Advertising practice standard (1 September 2020), all six
//   standards with guidance; the Standards framework page (new framework in
//   effect 14 December 2026, which keeps Advertising as a practice standard).
// - asa.co.nz: Therapeutic and Health Advertising Code (effective 1 April 2026
//   for new ads, 1 July 2026 for all ads), Principles 1 and 2, rules 1(b),
//   1(c), 2(a), 2(d), 2(e), 2(f); Guidance Note on Advertising Health Services
//   (titles, testimonials, Medicines Act s 58(1)(c)(ii) and (iii)).
// - comcom.govt.nz: Making accurate claims and the Fair Trading Act fact
//   sheet "Unsubstantiated representations" (July 2018). legislation.govt.nz
//   refused automated requests, so the Acts are cited through these pages.
// - dentalcouncil.ie: Code of Practice relating to Professional Behaviour and
//   Ethical Conduct (March 2022), paragraphs 6.1, 10.1, 15.4 to 15.6, 16.2,
//   16.3, 16.6 and 16.16; Code of Practice relating to the Display of Private
//   Fees (April 2011); the Dental Specialists page (oral surgery and
//   orthodontics).
// - adstandards.ie: the ASA Code, 7th edition (revision 2021), 3.31, 4.1, 4.3,
//   4.9, 4.10, 4.15 to 4.17 and Section 11 (11.4 to 11.10, 11.16).
// - ccpc.ie: Advertising standards for businesses (reviews, prices, social
//   media, enforcement).
// The TGA's site did not answer this session, so the guide says only what the
// Ahpra cosmetic guideline says about TGA requirements and links the TGA's own
// FAQ for the detail. No penalty amounts (the guides state no money figures),
// no statistics, no claim that a rule says more than its text.

const AHPRA_GUIDELINES = {
  label: "Ahpra and National Boards: Guidelines for advertising a regulated health service (issued 14 December 2020), including section 133 of the National Law in Appendix 1",
  url: "https://www.ahpra.gov.au/Publications/Advertising-resources/Legislation-guidelines/Advertising-guidelines.aspx",
};
const AHPRA_SUMMARY = {
  label: "Ahpra: Summary of the advertising requirements (page reviewed 2 September 2025)",
  url: "https://www.ahpra.gov.au/Publications/Advertising-resources/Legislation-guidelines/Summary-of-advertising-obligations.aspx",
};
const AHPRA_TESTIMONIALS = {
  label: "Ahpra advertising hub: Testimonials, understand the requirements",
  url: "https://www.ahpra.gov.au/resources/advertising-hub/resources-for-advertisers/testimonial-tool.aspx",
};
const AHPRA_COSMETIC_ADS = {
  label: "Ahpra and National Boards: Guidelines for practitioners who advertise higher risk non-surgical cosmetic procedures (issued 2 September 2025)",
  url: "https://www.ahpra.gov.au/Resources/Cosmetic-surgery-hub/Cosmetic-procedure-advertising-guidelines.aspx",
};
const DBA_COSMETIC = {
  label: "Dental Board of Australia: New cosmetic procedure guidelines published (3 June 2025)",
  url: "https://www.dentalboard.gov.au/News/2025-06-03-New-cosmetic-procedure-guidelines.aspx",
};
const TGA_FAQ = {
  label: "Therapeutic Goods Administration: Advertising health services and cosmetic injections, frequently asked questions",
  url: "https://www.tga.gov.au/products/regulations-all-products/advertising/specialised-advertising-issues-and-topics/advertising-health-services-and-cosmetic-injections-frequently-asked-questions-and-answers",
};

const RCDSO_GUIDELINES = { label: "Royal College of Dental Surgeons of Ontario: Advertising Guidelines", url: "https://rcdso.org/standards-guidelines-resources/standards-guidelines-advisories/advertising-guidelines" };
const RCDSO_ADVISORY = {
  label: "RCDSO: Practice Advisory, Professional Advertising (November 2012, PDF), with the excerpt of Ontario Regulation 853/93",
  url: "https://cdn.agilitycms.com/rcdso/pdf/practice-advisories/RCDSO_Practice_Advisory_Professional_Advertising.pdf",
};
const ONT_853 = { label: "Ontario Regulation 853/93 under the Dentistry Act, 1991: Professional Misconduct, section 2, paragraphs 60 and 61 (e-Laws)", url: "https://www.ontario.ca/laws/regulation/930853" };
const RCDSO_INTEGRITY = { label: "RCDSO: Advertising with Integrity (PDF)", url: "https://cdn.agilitycms.com/rcdso/pdf/standards-of-practice/RCDSO_Advertising_with_Integrity.pdf" };
const RCDSO_POST = { label: "RCDSO: Pause. Think. Post. Social media guidance for dentists (PDF)", url: "https://cdn.agilitycms.com/rcdso/pdf/social-media/Pause.Think.Post.pdf" };
const RCDSO_IMAGES = { label: "RCDSO: Advice on the Use of Patient Images (RCDSO Connect, Winter 2024, PDF)", url: "https://cdn.agilitycms.com/rcdso/pdf/Advice%20on%20the%20Use%20of%20Patient%20Images.pdf" };
const CDRAF_MEMBERS = { label: "Canadian Dental Regulatory Authorities Federation: member regulators by province", url: "https://www.cdraf.org/members/" };

const DATE = "2026-12-11";

const AUSTRALIA: Guide = {
  locale: "en",
  slug: "dental-advertising-rules-australia-ahpra",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Ahpra advertising rules for dental social media: testimonials, before-and-after photos and veneers",
  seoTitle: "Ahpra advertising rules for dental social media",
  seoDescription: "What Australian dental practices may post under section 133 of the National Law and Ahpra's guidelines: testimonials, reviews, before-and-after, offers.",
  description:
    "What an Australian dental practice may post on social media under section 133 of the National Law and Ahpra's guidelines: testimonials, reviews, before-and-after photos, offers and veneers.",
  h1: "Ahpra advertising rules for dental social media",
  intro:
    "In Australia, a dental practice's social media is advertising under the National Law, and section 133 sets five limits: nothing false or misleading, no gift or discount without its terms and conditions, no testimonials, no unreasonable expectation of benefit, and nothing that encourages unnecessary treatment. Since 2 September 2025, posts about veneers also follow Ahpra's cosmetic advertising guidelines.",
  takeaways: [
    "Section 133 of the National Law bans testimonials in health advertising; Ahpra reads a testimonial as a positive statement about a clinical aspect: the symptom, the treatment or the outcome.",
    "The practice answers for reviews on pages it controls, including its own social media, but not for reviews on sites it does not control.",
    "Words such as “safe”, “risk-free” or “pain-free” without the possible adverse effects, and urgency such as “don't delay”, are named by Ahpra as likely breaches.",
    "Dental veneers are a higher risk cosmetic procedure under Ahpra guidelines in force since 2 September 2025: no advertising aimed at under-18s, and social media posts identified as adult content.",
  ],
  sections: [
    {
      heading: "Is a dental practice's Instagram post advertising under the National Law?",
      paragraphs: [
        "Usually, yes. Ahpra's guidelines define advertising as any verbal, printed or electronic communication that promotes a regulated health service and seeks to attract people to it, and they name social media as a common way of advertising. Dentistry is a regulated health service, so a practice's Instagram, Facebook, TikTok or YouTube account, its website and its Google profile are all in scope when they promote the practice.",
        "Two things are outside the definition. Information a dentist gives a patient in a consultation, in person, by phone or by video, is not advertising. Nor is public health material from a government health program, such as a national campaign poster in the waiting room. An educational post on the practice's own account is not a public health program, so the cautious reading is to treat it as advertising and write it to the same standard.",
        "The guidelines say who is responsible: whoever controls the content. That includes the practice when a staff member, an agency or software drafts the post, and when the practice can edit or remove what someone else published on its page. Ahpra and the Dental Board cannot approve an ad in advance; the guidelines tell advertisers to seek their own advice, for example from a lawyer or indemnity insurer.",
      ],
    },
    {
      heading: "What does section 133 prohibit?",
      paragraphs: [
        "Section 133(1) of the Health Practitioner Regulation National Law says a person must not advertise a regulated health service, or a business that provides one, in a way that does any of the five things in the table. The middle column is the law's wording; the right-hand column is our reading of what each limit means for a dental post, based on Ahpra's guidelines.",
      ],
      table: {
        caption: "Section 133(1) of the National Law and dental social media (read 2026-12-11)",
        columns: ["Limb", "What the law prohibits", "What it means for a dental post"],
        rows: [
          ["(a)", "Advertising that is false, misleading or deceptive or likely to be misleading or deceptive", "Every claim about a treatment, a qualification or the practice has to be accurate and complete. Leaving out what a patient needs to know can mislead too."],
          ["(b)", "Offering a gift, discount or other inducement unless the advertisement also states the terms and conditions", "An offer is not banned outright, but its terms have to be stated, or the post has to point clearly to where they are. Ahpra notes the public reads “free” as free of any cost."],
          ["(c)", "Using testimonials or purported testimonials about the service or business", "No patient stories, success stories or quoted praise about treatment in the practice's posts, website or ads."],
          ["(d)", "Creating an unreasonable expectation of beneficial treatment", "No promised outcomes, no “risk-free”, no implied certainty, and no images of results most patients would not get."],
          ["(e)", "Directly or indirectly encouraging the indiscriminate or unnecessary use of regulated health services", "No urgency tied to health suffering without a clinical reason, no prizes that outweigh the treatment, and no push for regular visits that are not clinically indicated."],
        ],
        note: "Not legal advice. The penalties for advertising offences were raised in 2022 and, according to Ahpra, have applied in every state and territory, including Western Australia, since July 2024. Check the current text and figures on the Ahpra website.",
      },
    },
    {
      heading: "Can an Australian dental practice post patient reviews or testimonials?",
      paragraphs: [
        "Not testimonials about treatment. Ahpra uses the ordinary meaning of the word, a positive statement, and applies the ban to recommendations or positive statements about the clinical aspects of a regulated health service. A clinical aspect is present when the statement mentions one of three things: the symptom or reason for seeking treatment, the diagnosis or treatment the dentist provided, or the outcome, including the dentist's skill or experience.",
        "Comments that are only about customer service or communication style are not testimonials under this definition. “The reception team made booking easy” has no clinical aspect; “My implant feels like a real tooth” does.",
      ],
      table: {
        caption: "Where reviews appear and who is responsible, as Ahpra's guidelines set it out",
        columns: ["Where the review appears", "Who is responsible", "What to do"],
        rows: [
          ["The practice's own website, including reviews it republishes", "The practice", "Do not publish clinical testimonials; non-clinical comments may stay"],
          ["The practice's business social media with a reviews or recommendations function", "The practice, even where the platform does not let it edit reviews", "Ahpra suggests disabling the reviews function"],
          ["A booking site or review platform that advertises the service, where the practice cannot control reviews", "The site's owner", "The practice remains responsible for the other content it controls there"],
          ["Independent review sites, forums and social media the practice does not control", "Not the practice", "No duty to remove or try to remove them; take care when engaging, because replying can turn a review into advertising"],
        ],
      },
      after: [
        "The ban does not stop patients from posting their own reviews or sharing their experience. It stops the practice from using clinical testimonials to advertise. Reposting a patient's story, pinning a glowing comment or sharing a five-star screenshot on the practice's page is using it. Replies to reviews also raise privacy questions; [how to respond to a negative dental review](guide:how-to-respond-to-negative-dental-reviews-hipaa) covers what a reply should never confirm.",
      ],
    },
    {
      heading: "Are before-and-after photos allowed?",
      paragraphs: [
        "They are not banned, but Ahpra warns that they can mislead and cause unreasonable expectations of a successful outcome. Its general guidelines say before-and-after images are less likely to be misleading when the conditions below are met, and that advertising may breach the law where it is not clear that the treatment caused the change shown, or where images are not genuine or have been edited or enhanced.",
      ],
      list: [
        "Both images are as similar as possible in content, camera angle, background, framing and exposure",
        "Posture, clothing and make-up are the same",
        "Lighting and contrast are the same",
        "Any alteration of the images is explained",
        "The treatment shown is the only visible change to the person",
      ],
      after: [
        "For veneers and other higher risk cosmetic procedures the cosmetic guidelines go further: the images must be of actual patients treated by that practitioner, the after image should say how long after the procedure it was taken, and images of people under 18 must not be used. The patient's written consent to use any image is a separate requirement under privacy law and professional obligations; see [patient consent on dental social media](guide:patient-consent-dental-social-media).",
      ],
    },
    {
      heading: "Which words and offers are risky?",
      paragraphs: [
        "Ahpra's guidelines give examples of wording that may create an unreasonable expectation of beneficial treatment or encourage unnecessary use. The left column comes from the guidelines; the right column is a calmer way to give the same information.",
      ],
      table: {
        caption: "Wording Ahpra names as likely to breach section 133, and a safer alternative",
        columns: ["Risky wording or practice", "Why, according to the guidelines", "Safer wording"],
        rows: [
          ["“Safe”, “effective”, “risk-free”, “pain-free”", "Minimises risk without acknowledging possible adverse reactions", "“Done under local anaesthetic. Most people feel some tenderness for a few days, and your dentist will talk you through the risks.”"],
          ["“Guaranteed”, “a sure cure”, “miraculous”", "Implies the treatment is infallible or certain", "“Results vary from person to person. We'll check first whether this suits you.”"],
          ["“Our unique technique”", "Claims an exclusive or unique skill", "Describe what the treatment involves, step by step"],
          ["“Don't delay”, “act now before it's too late”, “for a limited time only”", "Creates urgency linked to health suffering without a clinical indication", "“If you notice bleeding gums, mention it at your next check-up.”"],
          ["A prize draw for every appointment booked", "An incentive that can encourage treatment regardless of clinical need", "No prize. Explain who the treatment is for and who it is not for"],
          ["“Specialist in implants” for a general dentist", "Only dentists with specialist registration may use specialist titles; Ahpra says “specialises in” is likely to mislead", "Ahpra suggests wording such as “substantial experience in” or “working primarily in”"],
        ],
        note: "Examples adapted from Ahpra's guidelines, sections 4.1.4, 4.4 and 4.5. A word is not unlawful on its own; what matters is the impression the whole post gives.",
      },
    },
    {
      heading: "What changed for veneers and other cosmetic procedures in 2025?",
      paragraphs: [
        "On 2 September 2025 two new sets of Ahpra guidelines came into effect for practitioners who perform and who advertise non-surgical cosmetic procedures. The Dental Board of Australia published them with the other National Boards. The advertising guidelines name dental veneers as an example of a higher risk cosmetic procedure, alongside cosmetic injectables such as botulinum toxin and dermal fillers.",
        "For a practice that posts about veneers or facial aesthetics, the main additions are these:",
      ],
      list: [
        "Advertising must not be targeted or directed at people under 18, and social media advertising of these procedures must be identified as adult content",
        "No influencer or ambassador testimonials: the practitioner is responsible for what those people publish for them",
        "No phrases that imply any desired outcome can be obtained, and a clear statement that individual results vary",
        "No claims of psychological or social benefit, such as boosting confidence, without acceptable evidence",
        "No automated apps or tools in advertising that predict how a person will look after the procedure",
        "Practitioners should consider how often they post, because excessive posting can make the procedures seem normal",
      ],
      after: [
        "If a procedure uses a prescription-only medicine, such as botulinum toxin for facial aesthetics, the guidelines say the Therapeutic Goods Administration's advertising requirements apply as well. Read the TGA's guidance, linked below, before a post names any such medicine.",
      ],
    },
    {
      heading: "What can an Australian practice post with confidence?",
      paragraphs: [
        "The National Law does not stop a practice from informing the public about its services, and Ahpra's guidelines say so in their first section. Plain education is the safest ground: what a treatment involves, how to look after teeth and gums, what to expect at a check-up, aftercare, and introductions to the team. For a year of topics in that spirit, see [dental social media post ideas](guide:dental-social-media-post-ideas).",
      ],
      list: [
        "Is every claim accurate, and would a patient have the full picture?",
        "Does anything promise a result, minimise risk or suggest certainty?",
        "Is there any patient praise about treatment, including in images, comments or screenshots?",
        "If there is an offer, are its terms and conditions in the post or one clear step away?",
        "Is a specialist title used only by a dentist with specialist registration?",
        "If the post is about veneers or injectables, is it marked as adult content and kept away from under-18s?",
        "Is every person shown a consenting adult, with written consent on file?",
      ],
    },
    {
      heading: "How DentVideo helps",
      paragraphs: [
        "[DentVideo](landing:) delivers five short patient education videos every Monday, written in Australian English, narrated and captioned in the practice's colors and logo, on treatments the practice offers. Every script is software-checked before the dentist sees it for the claims section 133 targets: guarantees, “painless” and risk-free wording, superlatives, prices and discounts, before-and-after promises and testimonials. It makes no testimonial, price or before-and-after posts, and nothing is published until the dentist approves it.",
        "It does not apply Ahpra's cosmetic guideline as a separate rule set, so a post about veneers still needs the practice's own check for the adult-content setting and age targeting. It is a careful filter, not legal advice. For a caption you wrote yourself, the free [“Is my post allowed?” ad checker](checker:) flags commonly restricted wording when you choose “Another country (general rules)”. Other markets are compared in [advertising rules by country](guide:dental-social-media-advertising-rules), and you can [see a live preview with your logo](start:).",
      ],
    },
  ],
  faq: [
    { q: "Can Australian dentists use patient testimonials?", a: "Not in advertising when the testimonial mentions a clinical aspect: the symptom, the treatment or the outcome. Comments only about customer service or communication style are not testimonials under Ahpra's guidelines." },
    { q: "Do I have to delete Google reviews about my practice?", a: "Ahpra's guidelines say advertisers are not responsible for removing reviews on platforms they do not control. Do not republish clinical reviews in your own advertising, and take care when replying." },
    { q: "Can I turn off reviews on the practice's Facebook page?", a: "Yes. Ahpra says the practice is responsible for testimonials on business social media it controls, and suggests disabling the reviews function as one way to comply." },
    { q: "Can an Australian dental practice advertise a discount?", a: "Section 133 allows a gift or discount only if the advertisement states the terms and conditions, or points clearly to them. It must also not encourage treatment people do not need." },
    { q: "Is this legal advice?", a: "No. It is a general overview of section 133 and Ahpra's guidelines as read on 11 December 2026. Ahpra cannot approve advertising; ask your indemnity insurer or a lawyer about a specific post." },
  ],
  sources: [AHPRA_GUIDELINES, AHPRA_SUMMARY, AHPRA_TESTIMONIALS, AHPRA_COSMETIC_ADS, DBA_COSMETIC, TGA_FAQ],
};

const CANADA: Guide = {
  locale: "en",
  slug: "dental-advertising-rules-canada",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Dental advertising rules in Canada: what Ontario's RCDSO and the provincial regulators expect on social media",
  seoTitle: "Dental advertising rules in Canada and Ontario",
  seoDescription: "What Canadian dentists may post on social media: provincial regulators, Ontario's RCDSO rules on testimonials, superlatives, fees and patient images.",
  description:
    "What a Canadian dental practice may post on social media: who regulates advertising in each province, and Ontario's RCDSO rules on testimonials, superlatives, fees, titles and patient images.",
  h1: "Dental advertising rules in Canada for social media",
  intro:
    "In Canada, each province regulates its own dentists. In Ontario, the RCDSO treats a practice's website and social media as advertising: no testimonials, no superiority claims such as “state of the art”, no promised results or giveaways, and every post about a treatment says whether the dentist is a general practitioner or a specialist.",
  takeaways: [
    "Dental advertising in Canada is regulated province by province, by the dental regulator where the dentist is registered.",
    "In Ontario, Regulation 853/93 makes misleading, unverifiable, comparative or fear-based advertising professional misconduct.",
    "The RCDSO rules out testimonials, “state of the art” or “cutting edge” claims, giveaways, contests and free services in a practice's advertising.",
    "Any Ontario post that refers to a procedure or treatment must say whether the dentist is a general practitioner or a specialist, and in which specialty.",
  ],
  sections: [
    {
      heading: "Who regulates dental advertising in Canada?",
      paragraphs: [
        "Dentistry is regulated by the provinces and territories, not by one national body. Each has a dental regulator that registers dentists and sets the standards they must meet, including for advertising. The Canadian Dental Regulatory Authorities Federation lists them; the main ones are below.",
      ],
      table: {
        caption: "Dental regulators in the larger provinces (from the CDRAF member list, read 2026-12-11)",
        columns: ["Province", "Regulator", "Where the advertising rules are"],
        rows: [
          ["Ontario", "Royal College of Dental Surgeons of Ontario (RCDSO)", "Ontario Regulation 853/93 and the RCDSO's practice advisory on professional advertising, covered in this guide"],
          ["British Columbia", "British Columbia College of Oral Health Professionals", "The college's bylaws and standards for the oral health team"],
          ["Alberta", "College of Dental Surgeons of Alberta", "The college's standards of practice"],
          ["Quebec", "Ordre des dentistes du Québec", "The dentists' code of ethics and the Ordre's guidance, in French"],
          ["Other provinces and territories", "Each has its own regulator", "See the CDRAF member list linked under Sources"],
        ],
        note: "Only Ontario's rules are set out in detail here. For any other province, read your regulator's current bylaws and standards before relying on this page.",
      },
      after: [
        "Federal law adds to the provincial rules. It is beyond the scope of this guide, but the same principle runs through it: advertising must not mislead.",
      ],
    },
    {
      heading: "Is a dental practice's Instagram account advertising in Ontario?",
      paragraphs: [
        "Yes. The RCDSO defines a professional advertisement as any material related to a dental practice that is published, displayed, distributed or used, whether by the dentist directly or by someone on the practice's behalf. Its list names websites, newsletters, logos, signage and announcements, and ends with any other information about the dentist or practice, regardless of the form or manner of distribution. Its social media guidance, “Pause. Think. Post.”, says all marketing, advertising and communication must comply with the practice advisory.",
        "The advisory adds a point that matters when someone else makes the content: the dentist should personally control all printed and electronic material about the practice that is made available to the public. If an agency, a staff member or software drafts a post, the dentist is still the one answerable for it.",
      ],
    },
    {
      heading: "What does Ontario Regulation 853/93 say?",
      paragraphs: [
        "The rules come from the professional misconduct regulation made under the Dentistry Act, 1991. Section 2, paragraph 60, makes it professional misconduct to publish or use, directly or indirectly, any advertisement, announcement or information about a dentist's practice that:",
      ],
      list: [
        "as a result of its content, or how or how often it is disseminated, may reasonably be regarded by dentists as likely to demean the integrity or dignity of the profession or bring it into disrepute",
        "includes information that is false, misleading, fraudulent, deceptive, ambiguous or confusing, or likely to mislead because it discloses only part of the relevant facts",
        "includes information that is not relevant to the public's ability to make an informed choice",
        "includes information that is not verifiable by facts, or can only be verified by a person's personal feelings, beliefs, opinions or interpretations",
        "makes comparisons with another practice or dentist, or would reasonably be regarded as suggesting uniqueness or superiority",
        "is likely to create expectations of favorable results or to appeal to the public's fears",
      ],
      after: [
        "Paragraph 61 adds that any advertisement or information that refers to an area of practice, a procedure or a treatment must disclose whether the dentist is a specialist or a general practitioner, and, if a specialist, in which specialty. For a social media video about implants or aligners, that means the caption or the profile it sits on should say “general dentist” or name the specialty.",
      ],
    },
    {
      heading: "What does the RCDSO say to leave out?",
      paragraphs: [
        "The RCDSO's practice advisory on professional advertising and its one-page summary, “Advertising with Integrity”, turn the regulation into a list. The table shows each item and a way to give the same information without it.",
      ],
      table: {
        caption: "What the RCDSO lists as not allowed in advertising, and a safer alternative",
        columns: ["Not allowed in advertising", "Example of the risk", "Safer approach"],
        rows: [
          ["Unclear, untrue or misleading statements", "“Same-day implants for everyone”", "Explain who a treatment may suit and that an assessment comes first"],
          ["Statements of superiority or uniqueness, and superlatives or comparatives", "“State of the art”, “cutting edge”, “the most advanced clinic”", "Describe the equipment or treatment plainly, without ranking it"],
          ["Statements that create an expectation of favorable results or appeal to fear", "“Perfect teeth in one visit”, “Don't lose your teeth”", "Say what the treatment involves and that results vary"],
          ["Testimonials, or any statement verifiable only by personal feelings or views", "A reposted patient review or a patient's story", "An educational video answering the question that patient asked"],
          ["Incentive programs: giveaways, contests, draws, free products or services", "A whitening giveaway for followers", "No giveaway. Invite questions instead"],
          ["References to continuing education, or to memberships or positions in the College, societies, associations or academies", "“Member of the Academy of …” in a caption", "State only the registration category and the degrees required for it"],
        ],
        note: "Summarised from the RCDSO's Advertising Guidelines page and practice advisory (read 2026-12-11). Not legal advice.",
      },
      after: [
        "Fees are allowed. The advisory says an advertised fee must be clearly stated; unless the ad says otherwise, it is the maximum fee for everything involved, laboratory costs included, and it applies to every patient, whether or not they saw the ad or have insurance.",
      ],
    },
    {
      heading: "Can an Ontario dentist show patients in a video?",
      paragraphs: [
        "Only with consent, and the RCDSO sets a high bar for it. Its advice on the use of patient images says an image is personal health information and needs the same consent and confidentiality safeguards as the rest of the record. “Pause. Think. Post.” says dentists must not post patient information online, including pictures or videos, without the patient's explicit consent.",
      ],
      list: [
        "Explain every way the image or video will be used, especially online, where it reaches a wider audience than print",
        "Get consent in advance, then confirm it in writing after the patient has seen and approved the images",
        "Consent is needed even when the patient cannot be identified",
        "Record the consent in the patient's chart with the date and the patient's signature",
        "Tell the patient that consent can be withdrawn, that refusing will not affect their care, and that an image online may not be removable later",
        "Use practice devices rather than personal phones, and remove personal identifiers",
      ],
      after: [
        "Because testimonials are not allowed in Ontario advertising, a patient video that praises the treatment is a problem even with perfect consent. The consent rules in other countries are compared in [patient consent on dental social media](guide:patient-consent-dental-social-media).",
      ],
    },
    {
      heading: "What is safe to post in Ontario?",
      paragraphs: [
        "Education that helps people make informed choices fits the regulation's own test: information relevant to the public's ability to choose, verifiable by facts. How a crown is placed, what to do after an extraction, how to brush around braces, when a child's first visit should be, and who the team are. For a year of such topics, see [dental social media post ideas](guide:dental-social-media-post-ideas); for how often to post, see [how often a dental practice should post](guide:how-often-should-a-dental-practice-post).",
      ],
      list: [
        "Does any line praise the practice, rank it or compare it with others?",
        "Does it promise a result or play on fear?",
        "Is any patient praise or story included, in words, images or comments the practice pinned?",
        "Does a post about a treatment say “general dentist” or name the specialty?",
        "Is there a giveaway, contest, draw or free service?",
        "If a fee appears, is it the full fee for every patient, laboratory costs included?",
        "Is every patient shown there with written consent recorded in the chart?",
      ],
    },
    {
      heading: "How DentVideo helps",
      paragraphs: [
        "[DentVideo](landing:) delivers five short patient education videos every Monday, narrated and captioned in the practice's language and colors, on treatments the practice offers. Every script is software-checked before the dentist sees it for the claims these rules target: superlatives, guarantees and “painless”, prices and discounts, before-and-after promises and testimonials. It makes no testimonial, giveaway, price or before-and-after posts, and nothing is published until the dentist approves it.",
        "It does not add Ontario's general practitioner or specialist statement for you, so add it to the caption or keep it in the profile the posts sit on. It is a careful filter, not legal advice. For a caption you wrote yourself, the free [“Is my post allowed?” ad checker](checker:) flags commonly restricted wording when you choose “Another country (general rules)”. Rules in the US and UK are in [US dental advertising rules](guide:dental-advertising-rules-us) and [UK dental advertising rules](guide:dental-advertising-rules-uk-gdc-asa), and you can [see a live preview with your logo](start:).",
      ],
    },
  ],
  faq: [
    { q: "Can Ontario dentists post patient testimonials or reviews?", a: "No. The RCDSO lists testimonials, and any statement that can only be verified by a person's feelings or views, among things not to include in advertising, and that covers a practice's website and social media." },
    { q: "Can I say “state of the art” in a dental ad in Ontario?", a: "The RCDSO gives “state of the art” and “cutting edge” as examples of superlative or comparative terms not to use. Describe the equipment or treatment plainly instead." },
    { q: "Can an Ontario dental practice run an Instagram giveaway?", a: "No. The RCDSO lists incentive programs, including giveaways, contests, draws and free products or services, among things not to include in advertising." },
    { q: "Are the rules the same in every province?", a: "No. Each province has its own dental regulator and rules. The principles overlap, but read the current standards of the regulator you are registered with." },
    { q: "Is this legal advice?", a: "No. It is a general overview of Ontario Regulation 853/93 and RCDSO guidance as read on 11 December 2026. Ask your regulator's practice advisory service or a lawyer about a specific post." },
  ],
  sources: [RCDSO_GUIDELINES, RCDSO_ADVISORY, ONT_853, RCDSO_INTEGRITY, RCDSO_POST, RCDSO_IMAGES, CDRAF_MEMBERS],
};

const DCNZ_STANDARD = {
  label: "Dental Council of New Zealand: Advertising practice standard (1 September 2020, PDF)",
  url: "https://dcnz.org.nz/assets/Uploads/Practice-standards/Advertising-practice-standard.pdf",
};
const DCNZ_FRAMEWORK = {
  label: "Dental Council of New Zealand: Standards framework for oral health practitioners (updated framework in effect 14 December 2026)",
  url: "https://dcnz.org.nz/i-practise-in-new-zealand/standards-framework",
};
const ASA_NZ_THAC = {
  label: "Advertising Standards Authority (New Zealand): Therapeutic and Health Advertising Code (effective 1 April 2026 for new ads, 1 July 2026 for all ads)",
  url: "https://asa.co.nz/codes/codes/therapeutic-and-health-advertising-code-new/",
};
const ASA_NZ_HEALTH_SERVICES = {
  label: "Advertising Standards Authority (New Zealand): Guidance Note on Advertising Health Services",
  url: "https://asa.co.nz/codes/guidance-notes/guidance-note-on-advertising-health-services/",
};
const COMCOM_CLAIMS = {
  label: "Commerce Commission: Making accurate claims (Fair Trading Act 1986)",
  url: "https://www.comcom.govt.nz/business/dealing-with-typical-situations/making-accurate-claims/",
};
const COMCOM_UNSUBSTANTIATED = {
  label: "Commerce Commission: Fair Trading Act fact sheet, Unsubstantiated representations (July 2018, PDF)",
  url: "https://www.comcom.govt.nz/assets/pdf_file/0030/89850/Unsubstantiated-representations-Fact-sheet-July-2018.pdf",
};

const DCI_CODE_2022 = {
  label: "Dental Council of Ireland: Code of Practice relating to Professional Behaviour and Ethical Conduct (March 2022, PDF), paragraphs 6.1, 10.1, 15.4 to 15.6 and 16",
  url: "https://www.dentalcouncil.ie/wp-content/uploads/2023/06/Code-of-Practice-Professional-Behaviour-and-Ethical-Conduct-20220301.pdf",
};
const DCI_FEES = {
  label: "Dental Council of Ireland: Code of Practice relating to the Display of Private Fees in Dental Practices (April 2011, PDF)",
  url: "https://www.dentalcouncil.ie/wp-content/uploads/2022/08/Display-of-Private-Fees-Code-of-Practice-Feb-2011-20110330.pdf",
};
const DCI_SPECIALISTS = {
  label: "Dental Council of Ireland: Register of Dental Specialists (recognised specialties: oral surgery and orthodontics)",
  url: "https://www.dentalcouncil.ie/registration/dental-specialists",
};
const ASA_IE_CODE = {
  label: "Advertising Standards Authority (Ireland): Code of Standards for Advertising and Marketing Communications, 7th edition (revision 2021, PDF), Sections 3, 4 and 11",
  url: "https://adstandards.ie/wp-content/uploads/2024/03/ASAI-CODE_7th-Edition_Revision_2021.pdf",
};
const CCPC_ADVERTISING = {
  label: "Competition and Consumer Protection Commission: Advertising standards for businesses in Ireland",
  url: "https://www.ccpc.ie/information-for-businesses/selling-goods-and-services/advertising",
};

const NEW_ZEALAND: Guide = {
  locale: "en",
  slug: "dental-advertising-rules-new-zealand",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Dental advertising rules in New Zealand: the Dental Council standard, Fair Trading Act and ASA code",
  seoTitle: "Dental advertising rules in New Zealand",
  seoDescription: "What NZ dental practices may post on social media under the Dental Council advertising standard, the Fair Trading Act and the ASA health code.",
  description:
    "What a New Zealand dental practice may post on social media under the Dental Council's advertising standard, the Fair Trading Act and the ASA health code: claims, testimonials, photos, titles.",
  h1: "Dental advertising rules in New Zealand for social media",
  intro:
    "In New Zealand, a dental practice's social media posts are advertising, and three sets of rules apply together: the Dental Council's Advertising practice standard, binding on every registered practitioner; the Fair Trading Act 1986, which outlaws claims without reasonable grounds; and the ASA's Therapeutic and Health Advertising Code. None bans advertising; all rule out claims that mislead.",
  takeaways: [
    "The Dental Council's Advertising practice standard has six standards every registered oral health practitioner must meet, and the practitioner answers for what an agency or tool publishes.",
    "Every claim needs evidence before the post goes up: the Fair Trading Act outlaws unsubstantiated claims, and the standard asks for “the best available evidence” on treatment outcomes.",
    "The ASA health code rules out implying a treatment is safe, works in every case or is guaranteed; testimonials in health service ads must not make therapeutic purpose claims.",
    "Only a practitioner registered in a specialist scope may suggest being a specialist; the Dental Council says to avoid “specialist in” for implantology or cosmetic dentistry, neither a specialist scope.",
  ],
  sections: [
    {
      heading: "Is a dental practice's Instagram post advertising in New Zealand?",
      paragraphs: [
        "Yes, when it promotes the practice. The Dental Council's Advertising practice standard takes its definition from the Fair Trading Act: any form of communication made to the public, or a section of the public, to promote the supply of goods or services. The ASA's definition is wider still: any message whose content the advertiser controls, in any medium, meant to influence the choice, opinion or behavior of the people it reaches. The ASA's guidance on health services lists websites, landing pages and social media content among its examples.",
        "The Council's guidance adds a point that matters on social media: make it clear to the public that they are engaging with an advertisement, whatever form it takes and wherever it appears. A patient education video on the practice's own account is promotion of the practice, so the cautious reading is to write it to advertising standards.",
        "The standard is mandatory. The Council's updated standards framework, in effect from 14 December 2026, keeps Advertising as a practice standard every practitioner must comply with, and its guidance says any health claims or images in communications with the public, including social media, must be accurate, factual and not misleading.",
      ],
    },
    {
      heading: "What does the Dental Council's advertising standard require?",
      paragraphs: [
        "The Advertising practice standard of 1 September 2020 sets six standards. Its stated purpose is to protect the public from advertising that is false, deceptive or misleading. The middle column is the standard's own wording; the right-hand column is our reading for a dental post, based on the Council's guidance under each standard.",
      ],
      table: {
        caption: "The Dental Council's six advertising standards and what they mean for a dental post (read 2026-12-11)",
        columns: ["Standard", "What it says", "What it means for a dental post"],
        rows: [
          ["1", "You must not advertise in a way that will or is likely to mislead, deceive, or confuse the public", "Communicate honestly, factually and without exaggeration; avoid emotive language and unnecessary jargon; do not glamorise or show unrealistic outcomes"],
          ["2", "You must ensure the accuracy of your messaging when advertising and not withhold important information", "You answer for every post, even one an agency or a tool wrote; the guidance says this responsibility cannot be delegated"],
          ["3", "Claims, implied or explicit, must be supported by “the best available evidence”, particularly those regarding outcomes of treatment", "Hold the evidence before posting, including for claims copied from a supplier's or manufacturer's material"],
          ["4", "You must not advertise in a way which directly or by implication criticises other practitioners and the services they offer", "No digs at other practices; any comparison must be like for like, factual and fair"],
          ["5", "You must be competent to provide the services you advertise", "Only promote treatments you have the knowledge, skills and experience to provide, especially newly learned ones"],
          ["6", "You must not give the impression you are a kind of practitioner you are not registered as, or that you offer services outside your registered scope", "A general dentist describes themselves as a “dentist” or “general dentist”, not as a specialist"],
        ],
        note: "Summarized from the Dental Council's Advertising practice standard (PDF). The guidance under each standard is not mandatory, but a practitioner who does not follow it must be able to show the Council that they meet the standard. Not legal advice.",
      },
      after: [
        "The standard also reminds practitioners that a decision made in response to an advertisement is not informed consent to the advertised treatment. Consent is still obtained in the surgery, before care begins.",
      ],
    },
    {
      heading: "Can a New Zealand dental practice use patient testimonials or reviews?",
      paragraphs: [
        "Only in a narrow form, and the rules come from more than one place. The Dental Council's guidance under standard 2 says that a testimonial needs written permission and must be verifiable as genuine, current and representative of the typical, not the exceptional, result. The ASA code's rule 2(f) asks the same of patient testimonials, adds that any payment or exchange of value must be acknowledged, and says testimonials in health service advertisements must not make a therapeutic purpose claim or suggest that the service has beneficially affected a person's health.",
        "The ASA's guidance note on health services links that to the Medicines Act 1981, section 58(1)(c)(ii) and (iii), and gives examples of comments that can be used because they do not concern a treatment outcome or the person's condition: professional, kind, efficient; a calm, clean and friendly environment. In practice, “The team made me feel at ease” is about the service; “My new crown fixed my toothache” is a claim about a treatment outcome.",
      ],
      table: {
        caption: "Testimonials and reviews in New Zealand dental advertising, as the Dental Council and the ASA set them out",
        columns: ["Situation", "What the texts say", "What to do"],
        rows: [
          ["A patient's comment about the treatment result, used in a post or ad", "The ASA code: testimonials in health service ads must not make a therapeutic purpose claim", "Do not use it in advertising"],
          ["A patient's comment about the service, such as friendliness or cleanliness", "Allowed by the ASA's guidance where the professional body permits it; the Dental Council asks for written permission and a genuine, current, typical comment", "Get written permission and keep it on file"],
          ["Comments under the practice's own posts, and reviews on platforms it controls", "The ASA code says the advertiser is primarily responsible for user-generated content included in its advertising, and names comments on platforms the advertiser controls", "Moderate them; do not reply with an emoji or badge that endorses a health claim"],
          ["A patient's post that tags the practice and appears on its profile", "The ASA code says tagged content on a brand's profile is subject to the code", "Untag the practice or remove the content if it does not comply"],
        ],
        note: "From the ASA Therapeutic and Health Advertising Code, rule 2(f), the ASA Guidance Note on Advertising Health Services and the Dental Council's Advertising practice standard, standard 2 (read 2026-12-11).",
      },
      after: [
        "Replies to reviews raise privacy questions as well; [how to respond to a negative dental review](guide:how-to-respond-to-negative-dental-reviews-hipaa) covers what a reply should never confirm.",
      ],
    },
    {
      heading: "Are before-and-after photos allowed in New Zealand?",
      paragraphs: [
        "They are not banned. The Dental Council's guidance under standard 1 says that if you use before and after images, they must represent the treatment outcome honestly, be representative of the typical rather than the exceptional result, and be used only with the patient's written consent for advertising. The ASA code's rule 1(c) adds that advertisements must not portray unrealistic outcomes or promote an unrealistic sense of body image.",
        "Edited lighting, whitened “after” shots or an exceptional result shown as the norm are hard to square with the typical-not-exceptional test. For what written consent should cover, see [patient consent on dental social media](guide:patient-consent-dental-social-media).",
      ],
    },
    {
      heading: "Which words and claims are risky?",
      paragraphs: [
        "The ASA code lists claims that health advertising must not make, and the Dental Council's guidance adds points about titles and endorsements. The left column gives examples of the kind of wording each rule covers; the right column is a calmer way to give the same information.",
      ],
      table: {
        caption: "Wording the New Zealand texts rule out, and a safer alternative",
        columns: ["Risky wording or practice", "Why, according to the texts", "Safer wording"],
        rows: [
          ["“Completely safe”, “no side effects”, “risk-free”", "ASA rule 1(b): no claim that a service is safe, cannot cause harm or has no side effects or risks", "“Your dentist will explain the possible side effects and how they are managed.”"],
          ["“Works for everyone”, “guaranteed results”, “a permanent fix”", "ASA rule 1(b): no claim that a service is effective in all cases, infallible or a guaranteed cure", "“Results vary. We'll check first whether this suits you.”"],
          ["“Book now before it's too late”, “Don't lose your teeth”", "ASA rules 1(b), 1(c) and 2(a): no inappropriate urgency, no implying harm if the service is not used, no playing on fear without justifiable reason", "“If your gums bleed when you brush, mention it at your next check-up.”"],
          ["“Specialist in implants” or “cosmetic dentistry specialist” for a general dentist", "Dental Council standard 6: avoid “specialist”, “specialist in” or “specialising in” where there is no recognized specialist scope, such as implantology or cosmetic dentistry", "“General dentist with a special interest in implants”, if accurate"],
          ["A dentist recommending a named medicine or medical device to the public", "Dental Council standard 1: the Medicines Act does not permit registered health practitioners to endorse a medicine or medical device in advertisements to consumers; ASA rule 2(e) also rules out implied endorsement by health professionals", "Explain how to use a type of product, without naming or recommending a brand"],
          ["“Better results than other clinics”", "Dental Council standard 4 and ASA rule 2(d): comparisons must be factual, like for like and must not denigrate competitors", "Describe what your practice does, without ranking it"],
        ],
        note: "Examples adapted from the ASA Therapeutic and Health Advertising Code (rules 1(b), 1(c), 2(a), 2(d), 2(e)) and the Dental Council's Advertising practice standard (standards 1, 4 and 6). A word is not unlawful on its own; what matters is the impression the whole post gives.",
      },
      after: [
        "Titles need care too. The ASA's guidance on health services says only New Zealand-registered medical doctors may use the title “Doctor” on its own, and other practitioners must qualify it, as in its example “Dr [Name], Chiropractor”. For a dentist that points to “Dr [Name], Dentist” or the registered specialty.",
      ],
    },
    {
      heading: "What does the Fair Trading Act add?",
      paragraphs: [
        "The Fair Trading Act 1986 applies to every business, and the Commerce Commission enforces it. Its fact sheet on unsubstantiated representations says it is illegal to make a claim about a good or service without reasonable grounds, that this covers implied as well as express claims, and that the grounds must exist at the time the claim is made: substantiating a claim afterwards may not get a business off the hook. The Commission expects a claim that something can cure a disease to be backed by credible and reliable scientific and medical evidence.",
        "The ASA's guidance on health services follows the same line. It says claims must be substantiated before advertising, that testimonials and personal stories are not acceptable evidence, and that registered health practitioners may advertise the services covered by their scope of practice. Describing a treatment you are registered to provide is therefore on firm ground; promising what it will do for a particular person is not.",
      ],
    },
    {
      heading: "What can a New Zealand practice post with confidence?",
      paragraphs: [
        "Plain education sits comfortably with all three texts: how a treatment is done, how to care for teeth and gums, what happens at a check-up, aftercare, and who the team are. For a year of topics in that spirit, see [dental social media post ideas](guide:dental-social-media-post-ideas); for how often to post, see [how often a dental practice should post](guide:how-often-should-a-dental-practice-post).",
      ],
      list: [
        "Is it clear that the post comes from the practice and promotes it?",
        "Could you produce the evidence for every claim today, including claims taken from a supplier?",
        "Does anything say or imply that a treatment is safe, works for everyone or is guaranteed?",
        "Is there any patient comment about a treatment result, in the post, a screenshot or a pinned comment?",
        "Does any title or wording suggest a specialist scope the practitioner is not registered in?",
        "Are before-and-after images typical, unedited and used with written consent?",
        "Does the post name or recommend a medicine or medical device?",
      ],
    },
    {
      heading: "How DentVideo helps",
      paragraphs: [
        "[DentVideo](landing:) delivers five short patient education videos every Monday, written in New Zealand English, narrated and captioned in the practice's colors and logo, on treatments the practice offers. Every script is software-checked before the dentist sees it for the claims these rules target: guarantees, “painless” and risk-free wording, superlatives, prices and discounts, before-and-after promises and testimonials. It makes no testimonial, price or before-and-after posts, and nothing is published until the dentist approves it.",
        "It does not check titles or specialist wording against the Dental Council register, and it does not moderate comments or tagged posts on the practice's accounts, so those stay with the practice. It is a careful filter, not legal advice. For a caption you wrote yourself, the free [“Is my post allowed?” ad checker](checker:) flags commonly restricted wording when you choose “Another country (general rules)”. Rules in Australia are in [Ahpra advertising rules](guide:dental-advertising-rules-australia-ahpra), other markets are compared in [advertising rules by country](guide:dental-social-media-advertising-rules), and you can [see a live preview with your logo](start:).",
      ],
    },
  ],
  faq: [
    { q: "Can New Zealand dentists use patient testimonials?", a: "Only comments that do not concern a treatment outcome or the patient's condition, such as friendliness or cleanliness, with written permission. The ASA code says testimonials in health service ads must not make therapeutic purpose claims." },
    { q: "Can a general dentist in New Zealand advertise as an implant specialist?", a: "No. The Dental Council's standard 6 says not to imply a specialist scope you are not registered in, and to avoid “specialist in” for areas with no specialist scope, such as implantology." },
    { q: "Are before-and-after photos allowed in New Zealand dental advertising?", a: "Yes, if they show the outcome honestly, are typical rather than exceptional, and the patient has given written consent to their use in advertising." },
    { q: "Who enforces these rules?", a: "The Dental Council sets the standard for registered practitioners, the Commerce Commission enforces the Fair Trading Act, and the ASA's Complaints Board decides complaints under its codes." },
    { q: "Is this legal advice?", a: "No. It is a general overview of the Dental Council's Advertising practice standard, the ASA code and the Commerce Commission's guidance as read on 11 December 2026. Ask a lawyer or your professional association about a specific post." },
  ],
  sources: [DCNZ_STANDARD, DCNZ_FRAMEWORK, ASA_NZ_THAC, ASA_NZ_HEALTH_SERVICES, COMCOM_CLAIMS, COMCOM_UNSUBSTANTIATED],
};

const IRELAND: Guide = {
  locale: "en",
  slug: "dental-advertising-rules-ireland",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Dental advertising rules in Ireland: the Dental Council code, consumer law and the ASA code on social media",
  seoTitle: "Dental advertising rules in Ireland",
  seoDescription: "What Irish dental practices may post on social media under the Dental Council's Code of Practice, consumer law and the ASA code: reviews, titles, fees.",
  description:
    "What an Irish dental practice may post on social media under the Dental Council's Code of Practice, consumer law and the ASA code: claims, reviews, photos, specialist titles and fees.",
  h1: "Dental advertising rules in Ireland for social media",
  intro:
    "In Ireland, a dentist may promote the practice, including on social media. The Dental Council's Code of Practice (March 2022) says anything published must be truthful, decent, factual and accurate, must not mislead or raise unreasonable expectations, and must not suggest a status other than the one on the register. Consumer law and the ASA code add more.",
  takeaways: [
    "Paragraph 15.5 of the Dental Council's Code of Practice lets a dentist promote the practice, provided the information is truthful, decent, factual and accurate and raises no unreasonable expectations.",
    "Ireland recognizes two dental specialties, oral surgery and orthodontics, and paragraph 15.6 rules out content suggesting a professional status other than the one recorded on the register.",
    "The ASA code asks for evidence before a claim is published and signed, dated proof of any testimonial; consumer law requires reasonable steps to check promoted reviews are genuine.",
    "Displayed fees must be accurate, transparent and inclusive of all costs; the Dental Council's fee code does not permit a minimum price alone for the treatments it lists.",
  ],
  sections: [
    {
      heading: "Who sets the rules for dental advertising in Ireland?",
      paragraphs: [
        "Three sets of rules apply to a dental practice's posts at the same time. They overlap, but each has its own body behind it.",
      ],
      table: {
        caption: "Who sets the rules for dental advertising in Ireland (read 2026-12-11)",
        columns: ["Body", "Text", "What happens if a post breaches it"],
        rows: [
          ["Dental Council", "Code of Practice (March 2022), issued under section 66 of the Dentists Act 1985; Code of Practice relating to the Display of Private Fees", "The Code says not complying may result in Fitness to Practise proceedings under the Dentists Act 1985"],
          ["Competition and Consumer Protection Commission (CCPC)", "Consumer protection law: no false, misleading or deceptive information in advertising in any medium", "The CCPC lists prosecution, prohibition orders, compliance notices, undertakings and fixed payment notices among its actions"],
          ["Advertising Standards Authority (ASA; its code still carries the name ASAI)", "Code of Standards for Advertising and Marketing Communications in Ireland, 7th edition, including Section 11 on health and beauty", "Where a marketing communication is found to breach the Code, the advertiser is required to withdraw or amend it"],
        ],
        note: "The Dental Council says its Code is written in plain English because it expects patients to read it too. Not legal advice.",
      },
    },
    {
      heading: "Is a dental practice's Instagram post advertising in Ireland?",
      paragraphs: [
        "Yes, when it promotes the practice. The CCPC's guidance on advertising standards names online advertisements and social media, and influencer advertising, among the forms of advertising consumer law covers. The ASA code applies to all commercial marketing communications in all channels, including digital, and its rule 3.31 says a marketing communication should be designed and presented so that it is clear it is one.",
        "The Dental Council's Code has its own paragraph on social media. Paragraph 15.4 says a dentist's personal and professional use of social media should be appropriate, responsible and discreet and should not bring the dentist or the profession into disrepute. Because anything shared may become public, the dentist should act professionally at all times, respect different and alternative views, only share information they know or believe to be true, and make sure patient confidentiality is respected.",
      ],
    },
    {
      heading: "What does the Dental Council's Code of Practice say about promoting a practice?",
      paragraphs: [
        "The Code does not list banned words. It sets principles, and these are the paragraphs that bear on a practice's posts:",
      ],
      table: {
        caption: "Paragraphs of the Dental Council's Code of Practice (March 2022) that apply to a practice's posts",
        columns: ["Paragraph", "What it says", "What it means for a dental post"],
        rows: [
          ["15.5", "You may promote your practice. Anything you publish must be truthful, decent, factual and accurate, and must not be misleading, raise unreasonable expectations or bring the profession into disrepute", "No promised results, no exaggeration, nothing a patient could read as certainty about an outcome"],
          ["15.6", "Think carefully about promoting treatments that may be regarded as a special branch of dentistry; no content that may reasonably suggest a professional status other than the one on the register", "A general dentist does not call themselves a specialist in implants, aesthetics or orthodontics"],
          ["16.16", "Do not give any false impressions about your qualifications; list only the qualifications you hold and the services you are competent to offer", "Bios, captions and profile text name only qualifications actually held"],
          ["16.2 and 16.3", "No disrespectful or insulting comments about other dental professionals; do not criticise a colleague's treatment simply because you disagree with it", "No posts that mock or knock other practices' work"],
          ["16.6", "Do not canvass patients directly or try to persuade patients to leave another dentist or practice", "No “switch to us” campaigns aimed at another practice's patients"],
          ["10.1", "Disclosing information about a patient's attendance or care should only happen with the patient's consent, apart from narrow exceptions", "No patient photos, stories or replies that confirm someone is a patient, without consent"],
        ],
        note: "Summarized from the Dental Council's Code of Practice (March 2022). Not legal advice.",
      },
      after: [
        "On paragraph 15.6, the register is what decides. The Dental Council's Register of Dental Specialists recognizes two specialties: oral surgery and orthodontics. Anyone not on that register should avoid wording that suggests a specialist status, in either of those fields or in areas such as implants or cosmetic dentistry.",
      ],
    },
    {
      heading: "Can an Irish dental practice post patient reviews or testimonials?",
      paragraphs: [
        "Neither the Dental Council's Code nor the ASA code bans testimonials outright, but both set conditions, and consumer law adds one more. The ASA code's rules 4.15 to 4.17 say an advertiser using testimonials should hold signed and dated proof, may use a named or pictured person's testimonial only with their prior permission and only while that permission holds, should keep testimonials relevant to the service as currently offered, and cannot treat a testimonial as substantiation for a claim. The CCPC says a business cannot promote consumer reviews unless it has taken reasonable steps to ensure they are genuine, and must not present paid-for reviews as independent.",
        "Health adds its own limits. Under the ASA code's rule 11.10, marketing should not suggest that a treatment will succeed in every case or that the outcome is anything other than dependent on the individual, and paragraph 15.5 of the Dental Council's Code rules out unreasonable expectations. A single glowing story about a result can imply both. And under paragraph 10.1, publishing or replying to a review in a way that confirms someone is a patient discloses their attendance, which needs their consent; [how to respond to a negative dental review](guide:how-to-respond-to-negative-dental-reviews-hipaa) covers what a reply should never confirm.",
      ],
    },
    {
      heading: "Are before-and-after photos allowed in Ireland?",
      paragraphs: [
        "None of the texts read for this guide bans them. The ASA code's rule 11.7(b) says marketing for individual treatments should take care not to minimise, trivialise or create unrealistic expectations, in particular in the use of photographs. Together with paragraph 15.5 of the Dental Council's Code, that points to images that are genuine, unedited and typical of what patients can expect, with no implied promise.",
        "Photographs taken in the surgery are part of the patient's clinical record under the Code, and using them in a post discloses information about the patient's care, so consent comes first. For what that consent should cover, see [patient consent on dental social media](guide:patient-consent-dental-social-media).",
      ],
    },
    {
      heading: "Which words and claims are risky?",
      paragraphs: [
        "Section 11 of the ASA code, on health and beauty, gives most of the concrete examples. The left column shows the kind of wording each rule covers; the right column is a calmer way to give the same information.",
      ],
      table: {
        caption: "Wording the Irish texts restrict, and a safer alternative",
        columns: ["Risky wording or practice", "Why, according to the texts", "Safer wording"],
        rows: [
          ["“Guaranteed results”, “absolutely safe”, “no side effects”", "ASA rule 11.8(a): substantiation is needed before suggesting a treatment is guaranteed to work, absolutely safe or without side effects", "“Your dentist will explain what to expect, including possible side effects.”"],
          ["“Works for everyone”", "ASA rule 11.10: no suggestion that a treatment succeeds in every case", "“Results depend on the person. We'll check first whether this suits you.”"],
          ["“Cure your sensitivity for good”", "ASA rule 11.9: unqualified claims such as “cure” are not generally acceptable", "“There are several ways to reduce sensitivity. Ask us which may suit you.”"],
          ["“Don't wait until you lose your teeth”", "ASA rule 11.6: marketing for medical services should not cause unwarranted or disproportionate anxiety", "“If your gums bleed when you brush, mention it at your next check-up.”"],
          ["“Specialist in implants” for a general dentist", "Dental Council paragraph 15.6: no content suggesting a professional status other than the one on the register", "“General dentist with an interest in implants”, if accurate"],
          ["An actor in scrubs giving advice", "ASA rule 11.4: no representations of individuals that give the impression of professional advice unless they are suitably qualified", "Let the dentist or hygienist speak, or say who is speaking"],
        ],
        note: "Examples adapted from the ASA Code, 7th edition (rules 11.4, 11.6, 11.8, 11.9, 11.10) and the Dental Council's Code of Practice (paragraph 15.6). A word is not unlawful on its own; what matters is the impression the whole post gives.",
      },
      after: [
        "If a post names a medicine, for example in facial aesthetics, the ASA code's rule 11.16 adds that prescription-only medicines may not be advertised to the public, under the Medicinal Products (Control of Advertising) Regulations 2007. Check a product's status with the Health Products Regulatory Authority before naming it.",
      ],
    },
    {
      heading: "Can an Irish dental practice put prices in a post?",
      paragraphs: [
        "Prices are allowed, with conditions. Paragraph 6.1 of the Dental Council's Code says fees must be displayed openly and transparently and in line with the Council's Code of Practice relating to the Display of Private Fees. That code says the fees displayed must be accurate, transparent and inclusive of all costs, that dentists with websites must display fees in a format similar to its sample notice, and that where fees for the listed treatments are given as a range, both the minimum and maximum must be shown: a minimum price only is not permitted.",
        "The CCPC adds that prices in advertisements aimed at consumers must include VAT and any other taxes, with no hidden charges. The ASA code's rule 4.3 says claims such as “from” should not exaggerate the value consumers are likely to get. A “crowns from …” post therefore sits uneasily with the fee code; give the full range, or point to the practice's fee list.",
      ],
    },
    {
      heading: "What can an Irish practice post with confidence?",
      paragraphs: [
        "Information that helps patients decide fits paragraph 15.5 well: how a treatment is done, what to expect at a check-up, how to look after teeth and gums, aftercare, and who the team are. For a year of topics in that spirit, see [dental social media post ideas](guide:dental-social-media-post-ideas).",
      ],
      list: [
        "Is every statement truthful, factual and accurate, with evidence held for any objective claim?",
        "Does anything promise a result, suggest it works for everyone or cause unnecessary worry?",
        "Does any wording suggest a specialist status not on the register?",
        "Is any testimonial backed by signed, dated permission, and free of claims about results?",
        "Is every patient shown or mentioned there with consent?",
        "If a fee appears, is it the full, tax-inclusive fee or range, not a minimum alone?",
        "Does the post name a medicine?",
      ],
    },
    {
      heading: "How DentVideo helps",
      paragraphs: [
        "[DentVideo](landing:) delivers five short patient education videos every Monday, written with British spelling for an Irish practice, narrated and captioned in the practice's colors and logo, on treatments the practice offers. Every script is software-checked before the dentist sees it for the claims these rules target: guarantees, “painless” and risk-free wording, superlatives, prices and discounts, before-and-after promises and testimonials. It makes no testimonial, price or before-and-after posts, and nothing is published until the dentist approves it.",
        "It does not check titles against the Dental Council's registers, and it does not prepare or check the practice's fee notice, so those stay with the practice. It is a careful filter, not legal advice. For a caption you wrote yourself, the free [“Is my post allowed?” ad checker](checker:) flags commonly restricted wording when you choose “Another country (general rules)”. Rules in the UK are in [UK dental advertising rules](guide:dental-advertising-rules-uk-gdc-asa), other markets are compared in [advertising rules by country](guide:dental-social-media-advertising-rules), and you can [see a live preview with your logo](start:).",
      ],
    },
  ],
  faq: [
    { q: "Can Irish dentists advertise on social media?", a: "Yes. Paragraph 15.5 of the Dental Council's Code of Practice says a dentist may promote the practice, as long as the information is truthful, decent, factual and accurate and does not mislead or raise unreasonable expectations." },
    { q: "Can a general dentist in Ireland call themselves an implant specialist?", a: "No. Ireland recognizes two dental specialties, oral surgery and orthodontics, and paragraph 15.6 of the Code rules out content suggesting a professional status other than the one on the register." },
    { q: "Can an Irish dental practice use patient testimonials?", a: "They are not banned outright, but the ASA code asks for signed, dated proof and the person's permission, and testimonials cannot substantiate a claim. Consumer law forbids promoting reviews without reasonable steps to check they are genuine." },
    { q: "Can I advertise “from” prices?", a: "The Dental Council's fee code says a minimum price alone is not permitted for the treatments it lists; show both ends of the range. Prices must include VAT and all costs." },
    { q: "Is this legal advice?", a: "No. It is a general overview of the Dental Council's Codes of Practice, the ASA code and the CCPC's guidance as read on 11 December 2026. Ask your indemnity provider or a lawyer about a specific post." },
  ],
  sources: [DCI_CODE_2022, DCI_FEES, DCI_SPECIALISTS, ASA_IE_CODE, CCPC_ADVERTISING],
};

/** In hub order: Australia, Canada, New Zealand, Ireland. */
export const MARKETS_EN: Guide[] = [AUSTRALIA, CANADA, NEW_ZEALAND, IRELAND];
