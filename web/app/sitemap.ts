import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/explore", "/boxes", "/city", "/privacy", "/terms"].map((path) => ({ url: siteUrl + path }));
}
