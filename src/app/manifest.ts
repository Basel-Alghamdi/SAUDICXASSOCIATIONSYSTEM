import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "جمعية تجربة العميل",
    short_name: "تجربة العميل",
    description: "منصة جمعية تجربة العميل، ومساعدها الذكي مدار",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    dir: "rtl",
    lang: "ar",
    background_color: "#04050d",
    theme_color: "#04050d",
    icons: [
      { src: "/brand/cxa-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/cxa-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/cxa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
