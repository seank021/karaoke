import Link from "next/link";

const modes = [
  {
    name: "Baseline",
    href: "/baseline",
    description: "Sing the melody and get immediate feedback on your pitch.",
    tag: "Solo practice",
  },
  {
    name: "Harmony",
    href: "/harmony",
    description: "Explore a duet chart with separate vocal parts and note counts.",
    tag: "Two parts",
  },
  {
    name: "Riff",
    href: "/riff",
    description: "Break a vocal performance into riffs and practiceable chunks.",
    tag: "Phrases",
  },
  {
    name: "Technique",
    href: "/technique",
    description: "Compare a natural take with a vibrato, falsetto or other technique take, then sing along.",
    tag: "Vocal technique",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-center px-6 py-16 sm:px-10">
      <div className="mb-10 max-w-2xl">
        <p className="mb-3 text-sm font-medium tracking-[0.2em] text-primary uppercase">Karaoke studio</p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Choose your practice mode</h1>
        <p className="mt-4 text-lg text-muted-foreground">Build pitch accuracy, sing with a partner, or work through a tricky phrase.</p>
      </div>
      <section aria-label="Practice modes" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {modes.map((mode) => (
          <Link key={mode.name} href={mode.href} className="group rounded-xl border bg-card p-6 text-card-foreground shadow-sm transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{mode.tag}</p>
            <h2 className="mt-4 text-2xl font-semibold">{mode.name}</h2>
            <p className="mt-2 min-h-12 text-sm leading-6 text-muted-foreground">{mode.description}</p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-primary">Open mode <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">→</span></span>
          </Link>
        ))}
      </section>
    </main>
  );
}
