export default function manifest() {
  return {
    name: 'AI Smart Farming Platform',
    short_name: 'Smart Farm',
    description:
      'Real-time farm insights, irrigation control, crop intelligence, and voice-first field support.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#eef6ea',
    theme_color: '#116530',
    categories: ['productivity', 'utilities', 'education'],
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    screenshots: [
      {
        src: '/farm-voice-guide.jpg',
        sizes: '6720x4480',
        type: 'image/jpeg',
        form_factor: 'wide',
      },
    ],
  };
}
