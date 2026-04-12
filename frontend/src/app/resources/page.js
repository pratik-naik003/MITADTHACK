'use client';

import { useMemo, useState } from 'react';
import { BookOpen, FileText, PlayCircle, Search } from 'lucide-react';
import FarmSidebar from '@/components/FarmSidebar';
import FarmTopHeader from '@/components/FarmTopHeader';

const categoryCards = [
  {
    title: 'Crop Guides',
    description: 'Stage-wise guides for sowing, nutrient management, and harvest planning.',
    items: ['Tomato cultivation guide', 'Maize growth stage checklist', 'Soil prep quick reference'],
  },
  {
    title: 'Disease Prevention',
    description: 'Preventive practices and early warning actions for major crop diseases.',
    items: ['Leaf spot prevention', 'Blight risk mitigation', 'Humidity control playbook'],
  },
  {
    title: 'Smart Irrigation Tips',
    description: 'Water-saving methods with sensor-based irrigation best practices.',
    items: ['Zone-based irrigation timing', 'Drip system maintenance', 'Rain-adjusted scheduling'],
  },
  {
    title: 'Fertilizer Management',
    description: 'NPK planning, dosage timing, and safe application techniques.',
    items: ['Nutrient deficiency symptoms', 'Fertilizer mix planning', 'Soil pH correction tips'],
  },
];

const videoTutorials = [
  {
    title: 'How to treat tomato blight',
    source: 'YouTube',
    embedUrl: 'https://www.youtube.com/embed/JN3KPFbWCy8',
  },
  {
    title: 'Efficient irrigation methods',
    source: 'YouTube',
    embedUrl: 'https://www.youtube.com/embed/AbA-hoC7fHQ',
  },
];

const pdfResources = [
  {
    title: 'Tomato Crop Guide',
    type: 'Crop Guide',
    link: 'https://www.fao.org/3/t0459e/t0459e00.htm',
  },
  {
    title: 'Integrated Pest Management Manual',
    type: 'Pest Manual',
    link: 'https://www.aces.edu/wp-content/uploads/2018/12/ANR-0500.pdf',
  },
  {
    title: 'Soil Health Management Guide',
    type: 'Soil Health',
    link: 'https://www.nrcs.usda.gov/sites/default/files/2022-09/Soil%20Health%20Assessment%20Guide.pdf',
  },
];

export default function ResourcesPage() {
  const [query, setQuery] = useState('');

  const filteredCategories = useMemo(() => {
    if (!query.trim()) {
      return categoryCards;
    }

    const term = query.toLowerCase();
    return categoryCards.filter(
      (category) =>
        category.title.toLowerCase().includes(term) ||
        category.description.toLowerCase().includes(term) ||
        category.items.some((item) => item.toLowerCase().includes(term)),
    );
  }, [query]);

  const filteredPdfs = useMemo(() => {
    if (!query.trim()) {
      return pdfResources;
    }

    const term = query.toLowerCase();
    return pdfResources.filter(
      (item) => item.title.toLowerCase().includes(term) || item.type.toLowerCase().includes(term),
    );
  }, [query]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f3fbf0,_#e4f4e0_45%,_#d6e9d2)] text-emerald-950">
      <div className="mx-auto flex w-full max-w-[1600px] gap-5 p-4 md:p-6 lg:p-8">
        <FarmSidebar />

        <main className="flex-1 space-y-5">
          <FarmTopHeader
            title="Resources"
            subtitle="Search practical learning materials on crop care, pest control, irrigation, and fertilizer usage."
          />

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">Search Knowledge Base</h3>
            <p className="text-sm text-emerald-700">Find crop problems, fertilizer use guides, and pest control resources.</p>
            <div className="mt-4 relative">
              <Search size={16} className="absolute left-3 top-3 text-emerald-700" />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search crop problems, fertilizer use, pest control..."
                className="w-full rounded-xl border border-emerald-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none ring-emerald-200 transition focus:ring"
              />
            </div>
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">Learning Categories</h3>
            <p className="mb-4 text-sm text-emerald-700">Browse topic-wise educational material for day-to-day farming decisions.</p>

            {filteredCategories.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredCategories.map((category) => (
                  <article key={category.title} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-base font-semibold text-emerald-900">
                      <BookOpen size={16} />
                      {category.title}
                    </p>
                    <p className="mt-2 text-sm text-emerald-800">{category.description}</p>
                    <div className="mt-3 space-y-2">
                      {category.items.map((item) => (
                        <p key={item} className="rounded-lg bg-white px-3 py-2 text-sm text-emerald-900">
                          {item}
                        </p>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                No category matched your search.
              </div>
            )}
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">Video Tutorials</h3>
            <p className="mb-4 text-sm text-emerald-700">Watch visual guides for disease treatment and efficient irrigation methods.</p>

            <div className="grid gap-4 xl:grid-cols-2">
              {videoTutorials.map((video) => (
                <article key={video.title} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="inline-flex items-center gap-2 text-base font-semibold text-emerald-900">
                    <PlayCircle size={16} />
                    {video.title}
                  </p>
                  <p className="mt-1 text-sm text-emerald-700">{video.source}</p>
                  <div className="mt-3 overflow-hidden rounded-xl border border-emerald-200 bg-white">
                    <iframe
                      title={video.title}
                      src={video.embedUrl}
                      className="h-60 w-full"
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-emerald-200/70 bg-white/90 p-5 shadow-sm">
            <h3 className="text-lg font-semibold">PDF Library</h3>
            <p className="mb-4 text-sm text-emerald-700">Download crop guides, pest manuals, and soil health references.</p>

            {filteredPdfs.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredPdfs.map((pdf) => (
                  <article key={pdf.title} className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="inline-flex items-center gap-2 text-base font-semibold text-emerald-900">
                      <FileText size={16} />
                      {pdf.title}
                    </p>
                    <p className="mt-1 text-sm text-emerald-700">{pdf.type}</p>
                    <a
                      href={pdf.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                    >
                      Download PDF
                    </a>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
                No PDF resource matched your search.
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
