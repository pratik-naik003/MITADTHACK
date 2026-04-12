import "./globals.css";

export const metadata = {
  title: "AI Smart Farming Platform",
  description: "Real-time farm insights, irrigation control, and crop intelligence dashboard.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
