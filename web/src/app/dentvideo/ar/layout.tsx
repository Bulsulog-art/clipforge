import { ArabicPageFont } from "@/components/dentvid/font-ar-page";

// The Arabic pages have their own folder (not [locale]) so that only they, of all the landings,
// load the Arabic web font (with its Latin files preloaded: font-ar-page).
export default function ArabicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ArabicPageFont />
      {children}
    </>
  );
}
