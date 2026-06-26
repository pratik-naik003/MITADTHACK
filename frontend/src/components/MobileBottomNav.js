'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Droplets, House, MessageSquareText, ScanLine, Waves } from 'lucide-react';

const navItems = [
  { href: '/dashboard', label: 'Home', icon: House },
  { href: '/smart-irrigation', label: 'Irrigation', icon: Droplets },
  { href: '/voice-agent', label: 'Voice', icon: Waves },
  { href: '/pest-disease-detection', label: 'Scan', icon: ScanLine },
  { href: '/ai-chatbot', label: 'Chat', icon: MessageSquareText },
];

const hiddenExactRoutes = new Set(['/', '/voice-agent', '/smart-irrigation/zone-map']);

function isActivePath(pathname, href) {
  if (pathname === href) {
    return true;
  }
  if (href === '/dashboard') {
    return false;
  }
  return pathname.startsWith(`${href}/`);
}

export default function MobileBottomNav() {
  const pathname = usePathname();

  if (!pathname || hiddenExactRoutes.has(pathname)) {
    return null;
  }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-emerald-200/80 bg-white/95 shadow-[0_-6px_30px_rgba(22,101,52,0.14)] backdrop-blur md:hidden"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.4rem)' }}
      aria-label="Mobile navigation"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5 gap-1 px-2 pt-2">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = isActivePath(pathname, href);

          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                <Icon size={17} />
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
