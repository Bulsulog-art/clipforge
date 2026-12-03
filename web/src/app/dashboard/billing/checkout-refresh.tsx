"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * After a Dodo payment the webhook usually lands within seconds, but the page
 * the person returns to was rendered before it. Re-read the profile every 3 s
 * for up to about a minute, then say so honestly instead of spinning forever.
 */
export function CheckoutRefresh({ everyMs = 3000, forMs = 60_000 }: { everyMs?: number; forMs?: number }) {
  const router = useRouter();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => {
      if (Date.now() - started >= forMs) {
        clearInterval(t);
        setGaveUp(true);
        return;
      }
      router.refresh();
    }, everyMs);
    return () => clearInterval(t);
  }, [router, everyMs, forMs]);

  if (!gaveUp) return null;
  return (
    <p className="mt-1 text-sm">
      Still processing. Refresh in a minute or contact support.
    </p>
  );
}
