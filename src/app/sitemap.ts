import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "");
  const publicRoutes = [
    "",
    "/teacherspublic",
    "/nonteacherspublic",
    "/coaching",
    "/schools",
    "/consultants",
    "/vacancies",
    "/hometuition",
    "/discussion",
    "/library",
    "/contact",
    "/terms",
    "/register",
  ];

  return publicRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" || route === "/vacancies" ? "daily" : "weekly",
    priority: route === "" ? 1 : 0.8,
  }));
}
