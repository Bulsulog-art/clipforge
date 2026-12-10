import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Plus_Jakarta_Sans } from "next/font/google";
import { GUIDES, LOCALES, type Locale } from "@/content/dentvideo";
import { SOLUTIONS, solutionPath, solutionsFor } from "@/content/solutions";
import { DvFooter, DvHeader, type CommercialNav } from "@/components/dentvid/chrome";
import { chromeText } from "@/lib/dentvid/chrome-text";
import { AdCapture } from "@/components/dentvid/ad-consent";
import { MetaPixel } from "@/components/dentvid/meta-pixel";
import { metaPixelId } from "@/lib/dentvid/meta-ads";
import { DV_OPEN_GRAPH, DV_TWITTER, shareImage } from "@/lib/dentvid/site-share";
import { SAME_AS } from "@/content/guides/entity";
import "./dentvideo.css";

// `subsets` decides what is preloaded; every unicode-range slice is declared either way. Only Latin is
// preloaded: Latin Extended (Turkish ş ğ ı, Polish ł ą ę …) is fetched by the pages whose text has those
// letters, instead of by every visitor ahead of the page's own scripts and styles.
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--dv-font-sans", display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--dv-font-serif", display: "swap" });

export const metadata: Metadata = {
  // Share images and other relative URLs resolve on dentvideo.com, not the ClipForge host.
  ...(process.env.NEXT_PUBLIC_DENTVIDEO_URL ? { metadataBase: new URL(process.env.NEXT_PUBLIC_DENTVIDEO_URL) } : {}),
  // Without this, DentVideo pages inherited ClipForge's Twitter/X card text.
  // The English landing's card at its public address, for pages that name none (the app, sign-in, reset):
  // the file-based card would be announced at its in-app /dentvideo/opengraph-image address (lib/dentvid/site-share).
  twitter: { ...DV_TWITTER, images: [shareImage("/dentvideo")] },
  // The root layout's ClipForge canonical and share card must not leak onto
  // DentVideo pages that set none of their own (sign-up, app, 404): pages
  // with a canonical set it themselves.
  alternates: {},
  // ClipForge's keywords ("AI video clipping", "OpusClip alternative" …) are not DentVideo's.
  keywords: null,
  openGraph: { ...DV_OPEN_GRAPH, images: [shareImage("/dentvideo")] },
  title: { absolute: "DentVideo: patient-education videos for dental clinics", template: "%s · DentVideo" },
  description:
    "Five narrated, captioned patient-education videos for your dental clinic every Monday, with your logo. Every script is software-checked; you approve and post.",
  applicationName: "DentVideo",
  // Optional search-console verification by meta tag (DNS TXT records are the preferred route; see docs/SEO_PLAN.md).
  ...(process.env.DENTVIDEO_GOOGLE_SITE_VERIFICATION || process.env.DENTVIDEO_BING_SITE_VERIFICATION
    ? {
        verification: {
          ...(process.env.DENTVIDEO_GOOGLE_SITE_VERIFICATION ? { google: process.env.DENTVIDEO_GOOGLE_SITE_VERIFICATION } : {}),
          ...(process.env.DENTVIDEO_BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.DENTVIDEO_BING_SITE_VERIFICATION } } : {}),
        },
      }
    : {}),
  icons: {
    icon: [
      { url: "/dentvideo/icon.svg", type: "image/svg+xml" },
      { url: "/dentvideo/icon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/dentvideo/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

// The site has one, light design and no dark theme. "only light" asks browsers that would repaint
// it dark on their own to leave it as designed: their repaint turned the wordmark's dark-teal "Dent"
// nearly invisible. Measured in Chromium: with the browser theme dark (how Android Chrome's
// "Darken websites" runs) the page stays light; forced dark under a light theme ignores every page
// declaration. Samsung Internet was not tested.
export const viewport: Viewport = { themeColor: "#faf7f2", colorScheme: "only light" };

// Each guide and each commercial page is written in one language; the header and footer follow it.
const GUIDE_LOCALES: Record<string, Locale> = Object.fromEntries([...GUIDES, ...SOLUTIONS].map((g) => [g.slug, g.locale]));

// The header's and footer's words in every language: passed down, so the content modules they come from stay on the server.
const CHROME_TEXT = chromeText();

// DentVideo's Instagram, the one profile that exists (the structured data's sameAs too): linked from the footer.
const INSTAGRAM = SAME_AS.find((u) => /^https:\/\/(www\.)?instagram\.com\//.test(u));

// The footer links every language's commercial pages (only their paths and short labels reach the browser).
const COMMERCIAL: CommercialNav = Object.fromEntries(LOCALES.map((l) => [l, solutionsFor(l).map((p) => ({ href: solutionPath(p), label: p.nav }))]));

export default function DentVideoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`dv ${sans.variable} ${serif.variable} flex min-h-screen flex-col bg-dv-paper text-dv-ink antialiased`}>
      <DvHeader guideLocales={GUIDE_LOCALES} text={CHROME_TEXT} />
      <div className="flex-1">{children}</div>
      <DvFooter guideLocales={GUIDE_LOCALES} text={CHROME_TEXT} commercial={COMMERCIAL} instagram={INSTAGRAM} />
      {/* First-touch source on every entry page, and the ad-click consent prompt (paid EU visitors only). */}
      <AdCapture />
      {/* Meta ad measurement: only when NEXT_PUBLIC_META_PIXEL_ID is set, and then nothing loads before consent (docs/ADS_TRACKING.md §9). */}
      {metaPixelId() && <MetaPixel />}
    </div>
  );
}
