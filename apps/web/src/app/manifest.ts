import type { MetadataRoute } from "next";

/** Lets a phone or a computer keep the game as an app, with its own icon and window. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Empire Group",
    short_name: "Empire Group",
    description: "Online property trading board game",
    start_url: "/",
    display: "standalone",
    background_color: "#e9ebe6",
    theme_color: "#e9ebe6",
    categories: ["games"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
