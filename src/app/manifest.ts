import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NóiĐi – Luyện nghe và nói tiếng Anh",
    short_name: "NóiĐi",
    start_url: "/library",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1857f0",
    lang: "vi",
    icons: [192, 512].map((n) => ({
      src: `/icons/icon-${n}.png`,
      sizes: `${n}x${n}`,
      type: "image/png",
    })),
  };
}
