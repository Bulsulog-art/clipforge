import type { Guide } from "../dentvideo";

// Two English rules guides for questions dentists search before they post
// (2026-12-12, organic-only phase): before-and-after photos across the six
// English-speaking markets, and patient testimonials and reviews in the US.
//
// Every rule below was read on the official text on 2026-12-12:
// - FTC: 16 CFR Part 465 (eCFR, current text: 465.1(m), 465.2(a) to (d),
//   465.4, 465.5, 465.7) and 16 CFR Part 255 (255.1(a) to (d), 255.2(a), (b),
//   (d) and Examples 9 to 11, 255.5(a)); the FTC's 14 August 2024 press release
//   on the final rule (civil penalties against knowing violators, in force 60
//   days after publication: published 22 August 2024, so 21 October 2024);
//   "FTC's Endorsement Guides: What People Are Asking".
// - HHS: 45 CFR 164.508(a)(1), (a)(3), (b)(4), (c)(1), (c)(2) and
//   164.514(b)(2)(i)(Q) (eCFR, current text).
// - Texas: 22 Tex. Admin. Code § 108.57(c)(7), (c)(8) and (d), via Cornell LII.
// - ADA Code of Ethics, 2025 edition (PDF): 5.F, 5.F.2 and 5.F.7. The Code's
//   advisory opinions do not mention testimonials or before-and-after images
//   by name, so the guides do not say they do.
// - Google: Maps user generated content policy, "Prohibited and restricted
//   content" (fake engagement, conflict of interest).
// - UK: GDC Guidance on advertising (effective 30 September 2013) and Guidance
//   on using social media (explicit consent; how, why and where); CAP Code
//   rules 3.47 to 3.50 (current numbering) and 3.7; ASA AdviceOnline "Before
//   and after photos" (5 June 2025) and "Dental: General" (16 March 2022).
// - Australia: Ahpra Guidelines for advertising a regulated health service,
//   section 4.4.1; Guidelines for practitioners who advertise higher risk
//   non-surgical cosmetic procedures, section 5 (veneers named).
// - New Zealand: Dental Council Advertising practice standard (2020), guidance
//   on before and after images. Ireland: Dental Council Code of Practice
//   (March 2022) 10.1 and 15.5; ASA Code (7th edition, revision 2021) 11.7(b).
// - Ontario: RCDSO "Advice on the Use of Patient Images" (Winter 2024); O. Reg.
//   853/93 s. 2 para 60 as summarized in the Canada guide (read 2026-12-11).
// California's Business and Professions Code § 651 has an image clause, but the
// official text could not be fetched this session, so it is not described.
// No money figures (the content tests forbid them), no statistics.

const DATE = "2026-12-12";

const FTC_465_ECFR = { label: "FTC: Rule on the Use of Consumer Reviews and Testimonials, 16 CFR Part 465 (eCFR, current text)", url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-D/part-465" };
const FTC_465_PR = { label: "FTC press release, 14 August 2024: final rule banning fake reviews and testimonials, with civil penalties for knowing violations", url: "https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials" };
const FTC_255 = { label: "FTC Endorsement Guides, 16 CFR Part 255, revised 2023 (eCFR)", url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-255" };
const FTC_FAQ = { label: "FTC: FTC's Endorsement Guides, What People Are Asking (business guidance)", url: "https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking" };
const HIPAA_508 = { label: "45 CFR § 164.508: Uses and disclosures for which an authorization is required (eCFR text via Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.508" };
const HIPAA_514 = { label: "45 CFR § 164.514: De-identification of protected health information, including full face photographs (eCFR text via Cornell LII)", url: "https://www.law.cornell.edu/cfr/text/45/164.514" };
const TX_10857 = { label: "Texas: 22 Tex. Admin. Code § 108.57, False, misleading or deceptive advertising, via Cornell LII", url: "https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-108-57" };
const ADA_2025 = { label: "American Dental Association: Principles of Ethics and Code of Professional Conduct, 2025 edition (PDF), Section 5.F", url: "https://www.ada.org/-/media/project/ada-organization/ada/ada-org/files/about/2025_code_of_ethics_full.pdf" };
const GOOGLE_UGC = { label: "Google: Maps user generated content policy, Prohibited and restricted content (fake engagement, conflict of interest)", url: "https://support.google.com/contributionpolicy/answer/7400114" };
const GDC_ADV = { label: "General Dental Council: Guidance on advertising", url: "https://www.gdc-uk.org/standards-guidance/standards-and-guidance/gdc-guidance-for-dental-professionals/guidance-on-advertising" };
const GDC_SM = { label: "General Dental Council: Guidance on using social media (in effect since 27 June 2016)", url: "https://www.gdc-uk.org/docs/default-source/guidance-documents/guidance-on-using-social-media" };
const CAP3 = { label: "CAP Code, Section 3: Misleading advertising, including rules 3.47 to 3.50 on testimonials", url: "https://www.asa.org.uk/type/non_broadcast/code_section/03.html" };
const ASA_BA = { label: "ASA and CAP AdviceOnline: Before and after photos (5 June 2025)", url: "https://www.asa.org.uk/advice-online/before-and-after-photos.html" };
const ASA_DENTAL = { label: "ASA and CAP AdviceOnline: Dental, general (16 March 2022)", url: "https://www.asa.org.uk/advice-online/dental-general.html" };
const ICO_SCD = { label: "Information Commissioner's Office: Special category data under UK GDPR", url: "https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/" };
const AHPRA_GUIDELINES = { label: "Ahpra and National Boards: Guidelines for advertising a regulated health service, section 4.4.1 (images and photographs)", url: "https://www.ahpra.gov.au/Publications/Advertising-resources/Legislation-guidelines/Advertising-guidelines.aspx" };
const AHPRA_COSMETIC = { label: "Ahpra and National Boards: Guidelines for practitioners who advertise higher risk non-surgical cosmetic procedures, section 5", url: "https://www.ahpra.gov.au/Resources/Cosmetic-surgery-hub/Cosmetic-procedure-advertising-guidelines.aspx" };
const DCNZ_ADV = { label: "New Zealand: Dental Council, Advertising practice standard (1 September 2020, PDF)", url: "https://dcnz.org.nz/assets/Uploads/Practice-standards/Advertising-practice-standard.pdf" };
const DCI_CODE = { label: "Ireland: Dental Council, Code of Practice on professional behaviour and ethical conduct (March 2022, PDF), paragraphs 10.1 and 15.5", url: "https://www.dentalcouncil.ie/wp-content/uploads/2023/06/Code-of-Practice-Professional-Behaviour-and-Ethical-Conduct-20220301.pdf" };
const ASAI_CODE = { label: "Ireland: ASA Code of Standards for Advertising and Marketing Communications, 7th edition, revision 2021 (PDF), rule 11.7", url: "https://adstandards.ie/wp-content/uploads/2024/03/ASAI-CODE_7th-Edition_Revision_2021.pdf" };
const RCDSO_IMAGES = { label: "RCDSO: Advice on the Use of Patient Images (RCDSO Connect, Winter 2024, PDF)", url: "https://cdn.agilitycms.com/rcdso/pdf/Advice%20on%20the%20Use%20of%20Patient%20Images.pdf" };
const ONT_853 = { label: "Ontario Regulation 853/93 under the Dentistry Act, 1991: Professional Misconduct, section 2, paragraph 60 (e-Laws)", url: "https://www.ontario.ca/laws/regulation/930853" };

const BEFORE_AFTER: Guide = {
  locale: "en",
  slug: "dental-before-and-after-photos-rules",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Can dentists post before-and-after photos? The rules in the US, UK, Australia, Canada, New Zealand and Ireland",
  seoTitle: "Dental before-and-after photos: the rules by country",
  seoDescription: "Can dentists post before-and-after photos? What the US (FTC, HIPAA, Texas), the UK (GDC, ASA), Australia, Canada, New Zealand and Ireland expect.",
  description:
    "When a dental practice may post before-and-after photos, under US (FTC, HIPAA, Texas), UK, Australian, Canadian, New Zealand and Irish rules. Not legal advice.",
  h1: "Can dentists post before-and-after photos on social media?",
  intro:
    "No rule read for this guide bans dental before-and-after photos in the US, the UK, Australia, New Zealand or Ireland. Each expects the patient's written consent for that use, genuine unedited images and a result most patients could expect. Texas also requires “Actual results may vary”, and Ahpra adds rules for veneers. Not legal advice.",
  takeaways: [
    "Before-and-after photos are not banned for dentists in the US, the UK, Australia, New Zealand or Ireland, but they are treated as advertising claims.",
    "Every one of these markets expects the patient's consent for that specific use, separate from consent to treatment.",
    "The images must be genuine and unedited, and must not suggest a result most patients would not get.",
    "Some places add their own rules: Texas requires “Actual results may vary”, the ASA treats the photos like testimonials, and Ahpra sets photo conditions and extra rules for veneers.",
    "In Ontario the texts do not mention before-and-after images by name, but bans on testimonials and on creating expectations of favorable results make them a higher risk.",
  ],
  sections: [
    {
      heading: "What do the rules say in each country?",
      paragraphs: [
        "The table summarizes what each market's own texts say about before-and-after images and about consent. It reflects the texts as read on 12 December 2026. Each country has its own guide with more detail, linked below the table.",
      ],
      table: {
        caption: "Dental before-and-after photos: what the official texts expect, by market (read 12 December 2026)",
        columns: ["Market", "Main texts", "What they expect of the images", "Consent"],
        rows: [
          [
            "United States (federal)",
            "FTC Act Section 5 and the FTC Endorsement Guides (16 CFR 255.2); HIPAA Privacy Rule (45 CFR 164.508)",
            "The overall impression must not mislead. When an ad features a patient's experience, people will take it as what patients generally achieve, so an exceptional result needs a clear statement of what patients can generally expect (16 CFR 255.2(b)).",
            "A written HIPAA authorization before the practice discloses the patient's images (45 CFR 164.508)",
          ],
          [
            "Texas (an example of state rules)",
            "22 Tex. Admin. Code § 108.57(c)(7) and (d)",
            "Photographs may show only actual patients of record of the dentist. The ad must include the words “Actual results may vary” and must not create unjustified expectations about results.",
            "Written patient consent before publishing anything that may identify the patient",
          ],
          [
            "United Kingdom",
            "GDC guidance on advertising and on social media; CAP Code rules 3.47 to 3.50; ASA advice on before-and-after photos",
            "The ASA and CAP treat before-and-after photos like testimonials. Hold signed and dated proof that they are genuine and not manipulated, keep material that shows whether any retouching was done, and do not exaggerate the effect. The GDC adds: no claims likely to create an unjustified expectation about results.",
            "Explicit consent, telling the patient exactly how, for what purpose and where the images will be used (GDC social media guidance)",
          ],
          [
            "Australia",
            "Section 133 of the National Law; Ahpra advertising guidelines, section 4.4.1; Ahpra cosmetic advertising guidelines, section 5",
            "Less likely to mislead when both images match in angle, background, framing, lighting and posture, any alteration is explained and the treatment is the only visible change. For veneers and other higher risk cosmetic procedures: actual patients only, the time since treatment stated, no filters or retouching, and no images of people under 18.",
            "Consent to use the image is a separate question from whether it misleads",
          ],
          [
            "Canada (Ontario)",
            "Ontario Regulation 853/93, section 2, paragraph 60; RCDSO advice on the use of patient images",
            "The texts read do not name before-and-after images. Paragraph 60 makes advertising likely to create expectations of favorable results professional misconduct, and the RCDSO rules out testimonials, so treat these images as a higher risk and ask the RCDSO first.",
            "Consent in advance, confirmed in writing after the patient has seen and approved the images, even when the patient is not identifiable. Images are removed if consent is withdrawn.",
          ],
          [
            "New Zealand",
            "Dental Council, Advertising practice standard",
            "Before and after images must represent the treatment outcome honestly and show the typical, not the exceptional, result.",
            "Written consent for use of the images in advertising",
          ],
          [
            "Ireland",
            "Dental Council Code of Practice, paragraphs 10.1 and 15.5; ASA Code rule 11.7(b)",
            "Published information must be truthful, factual and accurate and must not raise unreasonable expectations. Marketing for treatments should take care not to create unrealistic expectations, in particular in the use of photographs.",
            "Consent before disclosing information about a patient's attendance or care (paragraph 10.1)",
          ],
        ],
        note: "Summarized from the texts listed under Sources. Other US states have their own rules. Not legal advice.",
      },
      after: [
        "Country guides with the wider rules: [United States](guide:dental-advertising-rules-us), [United Kingdom](guide:dental-advertising-rules-uk-gdc-asa), [Australia](guide:dental-advertising-rules-australia-ahpra), [Canada](guide:dental-advertising-rules-canada), [New Zealand](guide:dental-advertising-rules-new-zealand) and [Ireland](guide:dental-advertising-rules-ireland).",
      ],
    },
    {
      heading: "What do all six markets have in common?",
      paragraphs: [
        "The wording differs, but a post that would pass in one of these markets usually has the same features. Before posting a before-and-after, check that:",
      ],
      list: [
        "The patient signed a consent form for this specific use (which images, which channels, for how long), separate from consent to treatment.",
        "Treatment does not depend on agreeing, and nothing is offered in exchange.",
        "Both photos are genuine and of the same patient, and you can prove it.",
        "Neither photo has been filtered, retouched or edited to flatter the result, or any change is explained.",
        "The result is typical of what patients get, not your most impressive case.",
        "The caption makes no promise, and says that results vary.",
        "Nothing else in the image identifies the patient unless they agreed to that (a name, a tag, a date, a location).",
        "You know how to take the post down quickly if the patient withdraws consent.",
      ],
    },
    {
      heading: "What does a US dental practice need before posting one?",
      paragraphs: [
        "Two sets of federal rules apply. Under the FTC Act, the net impression of an ad must not mislead. The FTC's Endorsement Guides say that when an ad relates a consumer's experience on a central attribute, people will take it as what consumers generally achieve, and that if the advertiser cannot show it is representative, the ad should clearly and conspicuously disclose the generally expected performance (16 CFR 255.2(b)). They also say that consumer endorsements are not competent and reliable scientific evidence (255.2(a)). A before-and-after that features a patient is, in our reading, that kind of message: the after photo should be a typical result, or the post should say plainly what patients can usually expect.",
        "HIPAA is the second. A practice that is a covered entity may not use or disclose protected health information without a valid authorization, unless the Privacy Rule permits it (45 CFR 164.508(a)(1)). Posting a patient's photos on social media is not a permitted purpose, so it needs a written authorization. Under 164.508(c), a valid authorization includes:",
      ],
      list: [
        "A specific description of the information, such as the two intraoral photos taken on a given date.",
        "Who may disclose it and to whom, for example the practice, on its Instagram account and website.",
        "Each purpose, such as showing other patients what the treatment involves.",
        "An expiration date or event.",
        "The patient's signature and the date.",
        "A statement of the right to revoke in writing, and that treatment does not depend on signing (164.508(b)(4) prohibits conditioning treatment on it).",
      ],
      after: [
        "A photo without the face is not automatically anonymous. HIPAA's de-identification list names full face photographs and comparable images (45 CFR 164.514(b)(2)(i)(Q)), but a name, a tag, a date or a location in the caption can identify the patient too, and the rule only counts information as de-identified when the practice has no actual knowledge that it could identify someone. Getting an authorization anyway is the simpler route.",
        "State dental boards add their own rules. Texas is a clear example: photographs may show only actual patients of record of the dentist, written consent is needed before publishing anything that may identify the patient, and the ad must include the words “Actual results may vary” (22 Tex. Admin. Code § 108.57(d)). Read your own board's rules before posting. For ADA members, Advisory Opinion 5.F.2 of the ADA Code lists statements that are likely to create an unjustified expectation about results as an example of false or misleading advertising. For the wider US picture, see [dental advertising rules in the US](guide:dental-advertising-rules-us).",
      ],
    },
    {
      heading: "How should the two photos be taken?",
      paragraphs: [
        "Australia's regulator has written the most practical test, and it suits every market. Ahpra's advertising guidelines say before-and-after images are less likely to be misleading when:",
      ],
      list: [
        "Both images are as similar as possible in content, camera angle, background, framing and exposure.",
        "Posture, clothing and make-up are consistent.",
        "Lighting and contrast are consistent.",
        "There is an explanation if the images have been altered in any way.",
        "The treatment is the only visible change to the person.",
      ],
      after: [
        "Ahpra's cosmetic guidelines, which name dental veneers as a higher risk procedure, add that the after image should say how long after the procedure it was taken, and that images must not be edited or enhanced, for example with filters or retouching. In the UK, the ASA expects you to keep material that shows whether any retouching was done. In practice: same camera, same settings, same retractors and shade guide, the date recorded with each photo, and the original files kept.",
      ],
    },
    {
      heading: "Which captions turn a fair photo into a risky post?",
      paragraphs: [
        "The caption often causes more trouble than the image. These are typical problems, the rule they run into, and calmer wording:",
      ],
      table: {
        caption: "Before-and-after captions: risky wording, why, and safer wording",
        columns: ["Risky caption", "Why it is risky", "Safer caption"],
        rows: [
          ["“Perfect smile in one visit!”", "A promise of a result: Texas § 108.57(c)(7), the ADA Code 5.F.2, GDC guidance on unjustified expectations", "“Veneers on four upper teeth, after two appointments. Results vary, and your dentist will talk through what is realistic for you.”"],
          ["“This could be you!”", "Implies the result is what everyone gets (16 CFR 255.2(b) in the US; typical, not exceptional, in New Zealand)", "“Every mouth is different. Ask us whether this treatment suits you.”"],
          ["“Sarah loves her new smile!”", "Names the patient and adds a testimonial; needs consent for both, and in Ontario testimonials are ruled out", "No name, unless the patient agreed to it in writing. Describe the treatment, not the patient's feelings."],
          ["A filter on the after photo", "Edited images can mislead (Ahpra 4.4.1; ASA advice on before-and-after photos)", "No filters. If anything was changed, such as cropping, say so."],
          ["“Book now, only this month”", "Pressure and time-limited offers attached to a result", "“Questions about whitening? Send us a message.”"],
        ],
      },
      after: [
        "You can paste a draft caption into our free [“Is my post allowed?” ad checker](checker:) to catch common restricted wording before you publish. It is a careful filter, not legal advice, and it does not look at the photos.",
      ],
    },
    {
      heading: "Are there alternatives that need no patient photos?",
      paragraphs: [
        "Yes, and they avoid most of the questions above. A short video that explains what a treatment involves, how long it takes and what recovery is like answers what patients want to know from a before-and-after, without consent forms, takedowns or a promise of a result. Diagrams, models and the dentist explaining to camera work the same way. If you do use patient images, [patient consent on dental social media](guide:patient-consent-dental-social-media) covers what the consent form should say, and [dental patient testimonials and reviews](guide:dental-patient-testimonials-reviews-ftc-rules) covers the rules when a photo comes with the patient's own words.",
        "[DentVideo](landing:) delivers five short patient education videos every Monday, narrated and captioned in the practice's colors and logo, on treatments the practice offers. It makes no before-and-after or testimonial posts, every script is software-checked for promised results and similar claims, and nothing is published until the dentist approves it. It does not review your own photos or consent forms. [See your own videos before you pay](start:).",
      ],
    },
  ],
  faq: [
    { q: "Can dentists post before-and-after photos on Instagram?", a: "In the US, UK, Australia, New Zealand and Ireland, yes, with the patient's written consent for that use, genuine unedited images and a typical result. Some places add rules, such as Texas's “Actual results may vary”. In Ontario, ask the RCDSO first." },
    { q: "Do I need a HIPAA authorization for an intraoral photo without the patient's face?", a: "Usually it is the safe route. A face is only one identifier: a name, tag, date or location in the caption can identify the patient, and the practice knows who it is. A signed authorization removes the doubt." },
    { q: "Can I edit or retouch before-and-after photos?", a: "Not to flatter the result. Ahpra says alterations must be explained and rules out filters and retouching for veneers, and the ASA expects proof that photos were not manipulated. Keep the original files." },
    { q: "Do I need to write “results may vary”?", a: "In Texas the words “Actual results may vary” are required. Elsewhere it is good practice, but it does not fix an image that shows an exceptional result as if it were typical." },
    { q: "What if the patient withdraws consent?", a: "Remove the posts you control promptly. The RCDSO says images must be removed from all uses when consent is withdrawn, and HIPAA lets patients revoke an authorization in writing." },
    { q: "Is this legal advice?", a: "No. It is a general overview of the official texts as read on 12 December 2026. Rules change and US states differ. Confirm with your regulator, state board, indemnity provider or a lawyer." },
  ],
  sources: [FTC_255, HIPAA_508, HIPAA_514, TX_10857, ADA_2025, GDC_ADV, GDC_SM, CAP3, ASA_BA, ASA_DENTAL, ICO_SCD, AHPRA_GUIDELINES, AHPRA_COSMETIC, ONT_853, RCDSO_IMAGES, DCNZ_ADV, DCI_CODE, ASAI_CODE],
};

const TESTIMONIALS: Guide = {
  locale: "en",
  slug: "dental-patient-testimonials-reviews-ftc-rules",
  category: "rules",
  published: DATE,
  updated: DATE,
  reviewed: DATE,
  title: "Dental patient testimonials and reviews: what the FTC rules allow a US practice",
  seoTitle: "Dental patient testimonials and reviews: FTC rules",
  seoDescription: "Can a US dental practice use patient testimonials, ask for Google reviews or offer a reward? The FTC review rule, Endorsement Guides, HIPAA and Texas.",
  description:
    "What a US dental practice may do with patient testimonials and online reviews under the FTC review rule, the Endorsement Guides, HIPAA, state rules and Google's policy. Not legal advice.",
  h1: "Can a dental practice use patient testimonials and ask for reviews?",
  intro:
    "A US dental practice may ask every patient for an honest review and may feature a real patient's testimonial. It may not post fake or staff reviews, reward positive reviews, ask only happy patients, present an unusual result as typical, or use a patient's identity without a written HIPAA authorization. Not legal advice.",
  takeaways: [
    "Asking every patient for an honest review is allowed; asking only the patients you expect to be happy can be deceptive.",
    "Under the FTC's rule in force since 21 October 2024, a reward that depends on a positive review is prohibited, and Google removes reviews given for any incentive.",
    "Staff, owners and their families should not review the practice, and a manager's testimonial must disclose the relationship.",
    "A testimonial in the practice's own marketing must be genuine, typical or qualified, disclose any material connection and have the patient's written HIPAA authorization.",
    "Showing only five-star reviews as if they were all of them, or threatening reviewers, can break the same rule.",
  ],
  sections: [
    {
      heading: "Which rules apply to dental reviews and testimonials?",
      paragraphs: [
        "Several sets of rules overlap. The FTC's rules apply to every business, HIPAA to practices that are covered entities, state board rules to the dentists they license, the ADA Code to ADA members, and Google's policy to anything posted on Google Maps.",
      ],
      table: {
        caption: "Rules on reviews and testimonials for US dental practices (read 12 December 2026)",
        columns: ["Rule", "What it covers", "Who enforces it"],
        rows: [
          ["FTC Rule on the Use of Consumer Reviews and Testimonials, 16 CFR Part 465 (in force since 21 October 2024)", "Fake reviews and testimonials, incentives conditioned on a positive or negative review, undisclosed insider reviews, company-controlled review sites, review suppression and fake followers", "The FTC, which said it will seek civil penalties against knowing violators"],
          ["FTC Endorsement Guides, 16 CFR Part 255 (revised 2023)", "How testimonials in advertising must reflect honest experience, be typical or qualified, and disclose material connections; how reviews are collected and displayed", "The FTC, under Section 5 of the FTC Act (the Guides are its interpretation)"],
          ["HIPAA Privacy Rule, 45 CFR 164.508", "Written authorization before a covered practice discloses a patient's name, image, story or the fact that they are a patient", "HHS Office for Civil Rights"],
          ["State dental board rules, for example 22 Tex. Admin. Code § 108.57", "In Texas: testimonials only from patients of record, with disclosures about the person's identity and credentials, and nothing false, misleading or not readily subject to verification", "The state dental board"],
          ["ADA Code of Ethics, Section 5.F (2025 edition)", "No false or misleading advertising, including statements likely to create an unjustified expectation about results (5.F.2), and disclosure of paid partnerships when endorsing on social media (5.F.7)", "The ADA, for its members"],
          ["Google Maps user generated content policy", "No reviews given for any incentive, no selectively asking for positive reviews, no reviews from people with a conflict of interest", "Google, which removes content that breaks the policy"],
        ],
      },
    },
    {
      heading: "Can a dental practice ask patients for Google reviews?",
      paragraphs: [
        "Yes, if you ask everyone. The FTC's business guidance says it is fine to invite all of your customers to post honest reviews, positive or negative, and the review rule expressly exempts generalized solicitations to purchasers from several of its provisions (16 CFR 465.2(d) and 465.5).",
        "What causes trouble is asking selectively. Example 11 of the Endorsement Guides' section on consumer endorsements describes a seller that asks for feedback and then invites only the happiest customers to post reviews: that may be unfair or deceptive if it makes the posted reviews substantially more positive than they would otherwise be. The FTC's guidance says the same about asking only customers you think are likely to be happy, and Google's policy forbids selectively soliciting positive reviews. A “How did we do?” survey that sends only five-star answers to Google is that pattern.",
      ],
      list: [
        "Use one request for every patient, sent the same way after each visit.",
        "Ask for an honest review, not a five-star one.",
        "Do not screen patients first, by survey or by staff judgment, and send only the happy ones to Google.",
        "Never ask a patient to mention a treatment or a staff member by name.",
      ],
    },
    {
      heading: "Can a practice offer a reward for a review?",
      paragraphs: [
        "Not one that depends on what the review says. 16 CFR 465.4 makes it a violation to provide compensation or other incentives in exchange for, or conditioned expressly or by implication on, a review expressing a particular sentiment, positive or negative. The rule's definition of buying a review lists money, gift certificates, products, services, discounts, coupons and contest entries as things of value. A whitening discount for a five-star review, or a prize draw open only to patients who leave a good one, falls inside it.",
        "An incentive for any honest review, whatever it says, is not banned by that section, but the FTC's Endorsement Guides say such reviews should clearly disclose the incentive (255.5). For Google reviews the question is settled anyway: Google's policy does not allow payment, discounts, goods or services in exchange for posting any review, and removes incentivized reviews. The simplest policy is no incentives at all.",
      ],
    },
    {
      heading: "Can the dentist, staff or their families review the practice?",
      paragraphs: [
        "They should not. Under 16 CFR 465.5, an officer or manager who writes a review or testimonial about the business must clearly disclose the relationship, and a manager who asks employees or relatives to post reviews is responsible if those reviews appear without a disclosure and the manager encouraged that, did not tell them to disclose, or failed to act after learning of it. A business also may not procure reviews from its own staff or their relatives that misrepresent the reviewer's experience (465.2(c)). Google's policy separately treats reviews based on a conflict of interest, including current or former employment, as prohibited.",
        "Staff can still help: they can hand every patient the same review request. They should not write the reviews.",
      ],
    },
    {
      heading: "How can a practice use a patient testimonial in its own marketing?",
      paragraphs: [
        "A testimonial on the practice's website, in a video or in an ad is the practice's own advertising, and the practice is liable for what it implies (16 CFR 255.1(d)). Before using one, check each point:",
      ],
      list: [
        "It is real: the person is a patient and the words reflect their honest experience (255.1(a) and (c)). In Texas, only a patient of record may give one (§ 108.57(c)(8)).",
        "It is not reworded or cut in a way that distorts what the patient said (255.1(b)).",
        "It is typical. If the result described is not what patients generally achieve, the ad must clearly say what they can generally expect (255.2(b)). A testimonial is not evidence that a treatment works (255.2(a)).",
        "Any material connection is disclosed: free or discounted treatment, a staff relationship, a family tie (255.5).",
        "The patient signed a HIPAA authorization that covers this use, and treatment did not depend on signing it (45 CFR 164.508).",
        "Nothing in it promises a result. For ADA members, statements likely to create an unjustified expectation about results are an example of misleading advertising (ADA Code 5.F.2).",
      ],
      after: [
        "A testimonial that comes with photos raises the questions in [can dentists post before-and-after photos?](guide:dental-before-and-after-photos-rules). The consent form itself is covered in [patient consent on dental social media](guide:patient-consent-dental-social-media).",
      ],
    },
    {
      heading: "What about showing reviews on the practice website?",
      paragraphs: [
        "The Endorsement Guides say that in procuring, suppressing, boosting, organizing, publishing or editing reviews, advertisers should not distort what consumers think (16 CFR 255.2(d)). The review rule adds that a business must not misrepresent that the reviews shown on its site are most or all of those submitted when it is suppressing reviews because of their rating or negative sentiment (465.7(b)). Filtering on neutral grounds, such as abusive content, another person's personal information or a review you reasonably believe is fake, is not suppression under that section.",
        "The FTC's guidance warns about two quieter habits: delaying only the negative reviews, even by a few days, and sorting all five-star reviews first by default. A widget that shows a selection of reviews should say it is a selection, and should not be described as “what our patients say” if it leaves out the critical ones.",
      ],
    },
    {
      heading: "How should a practice handle negative or fake reviews?",
      paragraphs: [
        "Do not threaten the reviewer. 16 CFR 465.7(a) prohibits using an unfounded legal threat, a physical threat, intimidation or certain false public accusations to stop a review or get it removed. The Endorsement Guides add that routinely flagging negative reviews as fake without a reasonable basis is itself an unfair or deceptive practice, and they point to the Consumer Review Fairness Act, which makes contract clauses that penalize honest reviews illegal (15 U.S.C. 45b). Patient forms should not contain a no-reviews clause.",
        "You can report a review you reasonably believe is fake through the platform's own process. When you reply, HIPAA still applies: never confirm that the reviewer is a patient or mention any treatment. Reply templates and the HHS cases involving dental practices are in [how to respond to a negative dental review](guide:how-to-respond-to-negative-dental-reviews-hipaa), and [Google Business Profile for dentists](guide:google-business-profile-for-dentists) covers the rest of the profile.",
      ],
    },
    {
      heading: "A quick check: allowed or not?",
      paragraphs: [],
      table: {
        caption: "Common review and testimonial practices for US dental practices, and the rule that decides them",
        columns: ["Practice", "Allowed?", "Rule"],
        rows: [
          ["Sending every patient the same request for an honest review", "Yes", "FTC guidance; 16 CFR 465.2(d)"],
          ["Sending only patients who rated you highly in a survey to Google", "No, it can be deceptive", "16 CFR 255.2, Example 11; Google policy"],
          ["A discount or prize draw for a five-star review", "No", "16 CFR 465.4"],
          ["A small gift for any review, whatever it says", "Not on Google; elsewhere only with a clear disclosure", "Google policy; 16 CFR 255.5"],
          ["The office manager reviewing the practice", "No, unless the relationship is clearly disclosed, and Google removes it anyway", "16 CFR 465.5; Google policy"],
          ["A patient's video testimonial on the website", "Yes, if genuine, typical or qualified, with a HIPAA authorization and any connection disclosed", "16 CFR 255.1, 255.2, 255.5; 45 CFR 164.508; state rules"],
          ["Hiding one-star reviews while saying the page shows all reviews", "No", "16 CFR 465.7(b)"],
          ["Threatening to sue over an honest negative review", "No", "16 CFR 465.7(a); Consumer Review Fairness Act"],
        ],
        note: "Summarized from the texts listed under Sources. State rules can add more. Not legal advice.",
      },
    },
    {
      heading: "How DentVideo fits",
      paragraphs: [
        "[DentVideo](landing:) delivers five short patient education videos every Monday, narrated and captioned in the practice's colors and logo. It makes no testimonial or review posts, every script is software-checked for testimonial-style wording and promised results, and nothing is published until the dentist approves it. It does not manage reviews or review requests. To check a caption or an ad you wrote yourself against US rules, use the free [“Is my post allowed?” ad checker](checker:). For the wider US rules, see [dental advertising rules in the US](guide:dental-advertising-rules-us). [See your own videos before you pay](start:).",
      ],
    },
  ],
  faq: [
    { q: "Can dentists use patient testimonials in the US?", a: "Yes, if the testimonial is genuine, typical or clearly qualified, discloses any material connection and the patient signed a HIPAA authorization. Some states add rules: in Texas, only patients of record may give one." },
    { q: "Can a dental office ask patients for Google reviews?", a: "Yes. Ask every patient the same way for an honest review. Do not ask only the patients you expect to be happy, and do not ask for a particular rating." },
    { q: "Can a dental practice offer a discount for a review?", a: "Not for a positive review: the FTC's rule prohibits incentives conditioned on sentiment. Google's policy forbids incentives for any review, so offer nothing for Google reviews." },
    { q: "Can employees leave reviews for the practice?", a: "They should not. Insider reviews need a clear disclosure under the FTC's rule, and Google treats reviews from employees as a conflict of interest and removes them." },
    { q: "Can we remove or hide bad reviews on our website?", a: "Only on neutral grounds applied to every review, such as abuse or a review you reasonably believe is fake. Hiding reviews for being negative while presenting the rest as all of them breaks the FTC's rule." },
    { q: "Is this legal advice?", a: "No. It is a general overview of the federal texts and one state's rules as read on 12 December 2026. Confirm with your state dental board, your malpractice carrier or a healthcare attorney." },
  ],
  sources: [FTC_465_ECFR, FTC_465_PR, FTC_255, FTC_FAQ, HIPAA_508, TX_10857, ADA_2025, GOOGLE_UGC],
};

export const PHOTOS_REVIEWS_EN: Guide[] = [BEFORE_AFTER, TESTIMONIALS];
