import "./globals.css";
import MobileBottomNav from "@/components/MobileBottomNav";
import PwaInstallPrompt from "@/components/PwaInstallPrompt";

export const metadata = {
  title: {
    default: "AI Smart Farming Platform",
    template: "%s | AI Smart Farming Platform",
  },
  description: "Real-time farm insights, irrigation control, and crop intelligence dashboard.",
  applicationName: "AI Smart Farming",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AI Smart Farming",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport = {
  themeColor: "#116530",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col pb-20 md:pb-0">
        <PwaInstallPrompt />
        <div className="flex-1">{children}</div>
        <MobileBottomNav />
      </body>
    </html>
  );
}
