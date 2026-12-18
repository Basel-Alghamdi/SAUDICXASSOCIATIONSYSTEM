import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "@/components/ThemeToggle";
import { PublicMadar } from "@/features/member-madar/MemberMadar";

// Madar design system type: ABC Favorit Arabic (Arabic) and Coco Gothic Pro (Latin), regular + ultra/fat.
const favorit = localFont({
  src: [
    { path: "./fonts/FavoritArabic-400.woff2", weight: "400" },
    { path: "./fonts/FavoritArabic-900.woff2", weight: "900" },
  ],
  variable: "--font-favorit",
  display: "swap",
});
const coco = localFont({
  src: [
    { path: "./fonts/CocoGothic-400.woff2", weight: "400" },
    { path: "./fonts/CocoGothic-900.woff2", weight: "900" },
  ],
  variable: "--font-coco",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "جمعية تجربة العميل", template: "%s · جمعية تجربة العميل" },
  description: "منصة جمعية تجربة العميل، ومساعدها الذكي مدار",
  applicationName: "جمعية تجربة العميل",
  appleWebApp: { capable: true, title: "تجربة العميل", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/brand/cxa-icon-32.png", sizes: "32x32" }, { url: "/brand/cxa-icon-192.png", sizes: "192x192" }], apple: "/brand/cxa-icon-180.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0e14" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" className={`${favorit.variable} ${coco.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        {children}
        {/* «مدار» for members and visitors on the public site (one instance, so it survives moving between pages). */}
        <PublicMadar />
      </body>
    </html>
  );
}
