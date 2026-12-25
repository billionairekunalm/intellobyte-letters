import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IntelloByte Office",
    short_name: "IntelloByte",
    description: "Expenses and internship letters",
    id: "/",
    start_url: "/?tab=expenses",
    display: "standalone",
    background_color: "#e6edf7",
    theme_color: "#1b3a86",
    icons: [192, 512].flatMap((n) =>
      (["any", "maskable"] as const).map((purpose) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose }))),
    // Puts this app in the phone's Share list. public/sw.js receives the picture.
    share_target: {
      action: "/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: { files: [{ name: "receipt", accept: ["image/*"] }] },
    },
  };
}
