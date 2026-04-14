'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bug,
  Droplets,
  LayoutDashboard,
  Leaf,
  MessageSquareText,
  Radar,
  Settings,
  Waves,
  Sprout,
  Tractor,
} from 'lucide-react';

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
  { label: 'Smart Irrigation', icon: Droplets, href: '/smart-irrigation' },
  { label: 'Irrigation Agent Lab', icon: Radar, href: '/irrigation-agent' },
  { label: 'Farm Voice Assistant', icon: Waves, href: '/voice-agent' },
  { label: 'Crop Advisor', icon: Sprout, href: '/crop-advisor' },
  { label: 'Pest & Disease Detection', icon: Bug, href: '/pest-disease-detection' },
  { label: 'Fertilizer Recommendation', icon: Leaf, href: '/fertilizer-recommendation' },
  { label: 'Resources', icon: Tractor, href: '/resources' },
  { label: 'AI Chatbot', icon: MessageSquareText, href: '/ai-chatbot' },
  { label: 'Settings', icon: Settings, href: '#' },
];

export default function FarmSidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-72 shrink-0 rounded-3xl border border-emerald-200/70 bg-gradient-to-b from-emerald-900 to-emerald-800 p-5 text-emerald-50 shadow-xl md:block">
      <div className="mb-8 rounded-2xl bg-white/10 p-4">
        <p className="text-sm uppercase tracking-wide text-emerald-100/80">AI Smart Farming</p>
        <h1 className="mt-1 text-xl font-semibold">Green Valley Farm</h1>
        <p className="mt-2 text-sm text-emerald-100/80">Empowering every field with live AI monitoring.</p>
      </div>

      <nav className="space-y-1">
        {navItems.map(({ label, icon: Icon, href }) => {
          const isActive =
            (href === '/dashboard' && pathname === '/dashboard') ||
            (href === '/crop-advisor' && pathname === '/crop-advisor') ||
            (href === '/smart-irrigation' && pathname === '/smart-irrigation') ||
            (href === '/irrigation-agent' && pathname === '/irrigation-agent') ||
            (href === '/voice-agent' && pathname === '/voice-agent') ||
            (href === '/pest-disease-detection' && pathname === '/pest-disease-detection') ||
            (href === '/fertilizer-recommendation' && pathname === '/fertilizer-recommendation') ||
            (href === '/resources' && pathname === '/resources') ||
            (href === '/ai-chatbot' && pathname === '/ai-chatbot');

          return (
            <Link
              key={label}
              href={href}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                isActive
                  ? 'bg-emerald-100/20 font-semibold'
                  : 'text-emerald-100/90 hover:bg-white/10'
              }`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
