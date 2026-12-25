import type { MetadataRoute } from "next";
// Ícone e nome do sistema quando ele é adicionado à tela de início do celular.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Alta OS · Alta Captura",
    short_name: "Alta Captura",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
