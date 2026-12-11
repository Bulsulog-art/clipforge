import type { Guide } from "../dentvideo";

// Two English rules guides for markets where DentVideo's English ads run but
// no guide existed yet (2026-12-11): Australia (Ahpra and the National Law)
// and Canada (provincial regulators, with Ontario's RCDSO in detail).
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

/** In hub order: Australia, then Canada. */
export const MARKETS_EN: Guide[] = [AUSTRALIA, CANADA];
