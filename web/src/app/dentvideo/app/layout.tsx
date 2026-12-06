import { ArabicFont } from "@/components/dentvid/font-ar";
import { JapaneseFont } from "@/components/dentvid/font-ja";
import { AssistantEntry } from "@/components/dentvid/assistant-entry";

// The app speaks the clinic's language, which may be Japanese or Arabic: both faces are declared
// here (only the glyph slices a page uses are ever downloaded).
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JapaneseFont />
      <ArabicFont />
      {children}
      {/* The "Ask" button: nothing unless DENTVID_ASSISTANT=1 and the visitor has a clinic. */}
      <AssistantEntry />
    </>
  );
}
