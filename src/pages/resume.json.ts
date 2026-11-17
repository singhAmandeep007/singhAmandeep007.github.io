/**
 * Serves /resume.json in the JSON Resume format (https://jsonresume.org/schema),
 * which job boards, ATS importers and agents can parse without scraping.
 */
import type { APIRoute } from "astro";

import { education, experience, profile, skills } from "@/data/profile";
import { getBadges, getProjects } from "@/lib/portfolio";

export const GET: APIRoute = async () => {
  const { certifications } = getBadges();
  const resume = {
    $schema: "https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json",
    basics: {
      name: profile.name,
      label: profile.title,
      image: `${profile.site}/profilePic.webp`,
      email: profile.email,
      url: profile.site,
      summary: profile.intro,
      location: { city: profile.location.city, countryCode: profile.location.countryCode },
      profiles: Object.values(profile.links).map((link) => ({
        network: link.label,
        username: "handle" in link ? link.handle : undefined,
        url: link.url,
      })),
    },
    work: experience.map((role) => ({
      name: role.company,
      position: role.title,
      url: role.companyUrl,
      startDate: role.start,
      endDate: role.end ?? undefined,
      summary: role.summary,
      highlights: role.highlights,
    })),
    education: education.map((entry) => ({
      institution: entry.school,
      studyType: entry.degree,
      startDate: entry.start,
      endDate: entry.end,
      score: entry.note,
    })),
    certificates: certifications.map((badge) => ({
      name: badge.name,
      issuer: badge.issuer,
      date: badge.issuedAt,
      url: badge.url,
    })),
    skills: skills.map((group) => ({ name: group.name, keywords: group.items })),
    projects: (await getProjects()).map((project) => ({
      name: project.title,
      description: project.summary,
      highlights: project.highlights,
      keywords: project.stack,
      url: `${profile.site}/projects/${project.slug}`,
    })),
    meta: { canonical: `${profile.site}/resume.json`, version: "v1.0.0" },
  };

  return new Response(JSON.stringify(resume, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
