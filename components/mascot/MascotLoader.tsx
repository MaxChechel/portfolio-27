"use client";

import dynamic from "next/dynamic";

// Loaded after first paint, in its own chunk.
const Mascot = dynamic(() => import("./Mascot"), { ssr: false });
const TuningPanel = dynamic(() => import("./TuningPanel"), { ssr: false });

/** The tuning panel exists in development and on Vercel preview deployments only. */
const tuningEnabled =
  process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";

export function MascotLoader() {
  return (
    <>
      <Mascot />
      {tuningEnabled ? <TuningPanel /> : null}
    </>
  );
}
