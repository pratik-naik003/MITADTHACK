import Link from 'next/link';
import { MessageSquareText, Radar, Sprout, Waves } from 'lucide-react';

const cards = [
  {
    title: 'Farm Voice Assistant',
    description: 'Talk to one AI farm assistant for irrigation, fertilizer, crop, and pest guidance.',
    href: '/voice-agent',
    icon: Waves,
  },
  {
    title: 'Irrigation Agent Lab',
    description: 'Inspect the event stream and decision trace for your irrigation agent flows.',
    href: '/irrigation-agent',
    icon: Radar,
  },
  {
    title: 'Crop Advisor',
    description: 'Review crop-stage recommendations and practical agronomy suggestions.',
    href: '/crop-advisor',
    icon: Sprout,
  },
  {
    title: 'AI Chatbot',
    description: 'Use the text-based assistant when voice is not convenient in the field.',
    href: '/ai-chatbot',
    icon: MessageSquareText,
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#eef9ef,_#dff0de_42%,_#cde2cc)] px-6 py-10 text-emerald-950 md:px-10">
      <main className="mx-auto flex max-w-6xl flex-col gap-10">
        <section className="rounded-[2rem] border border-emerald-200/70 bg-white/85 p-8 shadow-sm backdrop-blur md:p-10">
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-emerald-700">
            AI Smart Farming Platform
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight md:text-6xl">
            One place for smart irrigation, crop intelligence, and voice-first field support.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-emerald-800 md:text-lg">
            The new farm voice assistant lets you ask questions naturally while inspecting crops,
            irrigation lines, fertilizer timing, or disease symptoms in the field.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/voice-agent"
              className="rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Open Voice Assistant
            </Link>
            <Link
              href="/dashboard"
              className="rounded-2xl border border-emerald-200 bg-white px-5 py-3 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50"
            >
              View Dashboard
            </Link>
          </div>
        </section>

        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ title, description, href, icon: Icon }) => (
            <Link
              key={title}
              href={href}
              className="group rounded-[1.75rem] border border-emerald-200/70 bg-white/90 p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
            >
              <div className="inline-flex rounded-2xl bg-emerald-50 p-3 text-emerald-700 ring-1 ring-emerald-100">
                <Icon size={22} />
              </div>
              <h2 className="mt-5 text-xl font-semibold tracking-tight">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-emerald-800">{description}</p>
              <p className="mt-5 text-sm font-semibold text-emerald-700">Open module</p>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
