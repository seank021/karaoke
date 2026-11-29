"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import type { Song } from "@/core/types";
import { loadFixture } from "@/modes/loadFixture";
import { useVariants } from "@/modes/variants";

function RiffContent() {
  const [song, setSong] = useState<Song | null>(null);
  const [error, setError] = useState(false);
  const variants = useVariants();

  useEffect(() => {
    loadFixture("fixture-riff", "riff").then(setSong).catch(() => setError(true));
  }, []);

  const riffs = song?.annotations?.riffs ?? [];
  const chunks = song?.annotations?.chunks ?? [];

  return (
    <main className="mx-auto min-h-dvh w-full max-w-4xl px-6 py-12 sm:px-10">
      <Link className="text-sm text-muted-foreground hover:text-foreground" href="/">← All modes</Link>
      <p className="mt-10 text-sm font-medium tracking-[0.2em] text-primary uppercase">Riff mode</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">{song?.title ?? (error ? "Fixture unavailable" : "Loading riff chart…")}</h1>
      <p className="mt-3 text-muted-foreground">Variants: {variants.length ? variants.join(", ") : "default"}</p>
      <section className="mt-8 rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
        <h2 className="text-lg font-semibold">Riffs</h2>
        {song ? <ul className="mt-4 divide-y divide-border">{riffs.map((riff) => <li key={riff.id} className="flex items-center justify-between gap-4 py-3"><span>{riff.label}</span><span className="text-sm text-muted-foreground">{chunks.find((chunk) => chunk.id === riff.chunkIds?.[0])?.label ?? "Unassigned chunk"}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted-foreground">Loading chart details.</p>}
      </section>
    </main>
  );
}

export default function RiffMode() {
  return <Suspense fallback={<main className="p-10 text-muted-foreground">Loading variants…</main>}><RiffContent /></Suspense>;
}
