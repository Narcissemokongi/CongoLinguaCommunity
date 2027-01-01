import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CongoLingua Community",
    short_name: "CongoLingua",
    description:
      "Contribuez à la collecte de données linguistiques pour construire une intelligence artificielle congolaise.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#0d6efd",
    lang: "fr",
    categories: ["education", "utilities"],
    icons: [
      {
        src: "/logo-congolingua.png",
        sizes: "any",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
