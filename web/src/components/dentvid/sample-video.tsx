"use client";

import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { trackDv } from "@/lib/dentvid/events-client";

/** Fired on window when a sample starts; the other samples pause, so two narrations never overlap. */
const PLAY_EVENT = "dv-sample-play";

/**
 * One video of the sample week: the poster with a single play button (no
 * browser control bar over the poster), the native controls once it plays.
 * Nothing is downloaded before the visitor asks for it (preload="none"); the
 * poster once its row nears the screen (in the page, a phone fetched it with
 * the first screen, ~4,000 px above the row).
 */
export function SampleVideo({ src, poster, title, playLabel, locale, slug }: { src: string; poster: string; title: string; playLabel: string; locale: string; slug: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    // The row's section: on a phone the row scrolls sideways, and the video peeking in at its edge counts as off screen.
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: "2500px 0px" });
    io.observe(v.closest("section") ?? v);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== src) ref.current?.pause();
    };
    window.addEventListener(PLAY_EVENT, onOther);
    return () => window.removeEventListener(PLAY_EVENT, onOther);
  }, [src]);

  function start() {
    setStarted(true);
    ref.current?.play().catch(() => {});
  }

  return (
    <>
      <video
        ref={ref}
        src={src}
        poster={near ? poster : undefined}
        controls={started}
        controlsList="nodownload noremoteplayback"
        disablePictureInPicture
        playsInline
        preload="none"
        aria-label={title}
        onPlay={() => {
          window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: src }));
          trackDv("sample_played", { locale, props: { where: "landing", video: slug }, once: `sample:${locale}:${slug}` });
        }}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {!started && (
        <button
          type="button"
          onClick={start}
          aria-label={`${playLabel}: ${title}`}
          className="group absolute inset-0 z-10 flex items-end justify-center bg-gradient-to-t from-black/35 via-transparent to-transparent pb-8"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-dv-teal-900 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.5)] ring-1 ring-white/60 backdrop-blur transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
            <Play className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden="true" />
          </span>
        </button>
      )}
    </>
  );
}
