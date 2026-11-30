/**
 * Builds the Markdown served at /llms.txt (summary) and /llms-full.txt (with case studies).
 * Follows the llms.txt convention: H1 name, blockquote summary, then link sections.
 *
 * @example
 *   const text = await buildLlmsText({ full: false });
 */
import { getCollection } from "astro:content";

import { education, experience, formatMonth, profile, skills } from "@/data/profile";
import { shows, site as show } from "@/data/site";
import { getArticles, getBadges, getOpenSourceContributions, getProjects } from "@/lib/portfolio";

export async function buildLlmsText({ full }: { full: boolean }): Promise<string> {
  const site = profile.site;
  const studies = (await getCollection("work")).sort((a, b) => a.data.order - b.data.order);
  const { certifications } = getBadges();
  const lines: string[] = [];
  const push = (...items: string[]) => lines.push(...items);

  push(`# ${profile.name}`, "", `> ${profile.tagline}`, "", profile.intro, "");
  push(...profile.about, "");

  push("## Contact", "");
  push(`- Contact: ${profile.email}`);
  if (show.resume.page) push(`- Resume: ${site}/resume (PDF: ${site}${profile.resumePdf}, JSON: ${site}/resume.json)`);
  else if (show.resume.home) push(`- Resume (PDF): ${site}${profile.resumePdf}`);
  push("");

  // Every page that is built (src/data/site.ts), so tools can read each one directly.
  const pages: [boolean, string, string][] = [
    [true, "/", "Home"],
    [shows("about", "page"), "/about", "About: story and quick facts"],
    [shows("work", "page"), "/work", "Case studies from my work at Egnyte"],
    [shows("projects", "page"), "/projects", "Every project, grouped by kind"],
    [shows("github", "page"), "/github", "GitHub contributions, pinned repositories and merged upstream pull requests"],
    [shows("writing", "page"), "/writing", "Articles"],
    [shows("certifications", "page"), "/certifications", "Certifications, verified on Credly"],
    [show.resume.page, "/resume", "One-page resume"],
  ];
  push("## Pages", "");
  for (const [on, path, title] of pages) if (on) push(`- [${title}](${site}${path})`);
  push("");

  push("## Experience", "");
  for (const role of experience) {
    push(
      `### ${role.title}, ${role.company} (${formatMonth(role.start)} to ${formatMonth(role.end)})`,
      "",
      role.summary,
      ""
    );
    for (const item of role.highlights) push(`- ${item}`);
    push("");
  }

  push("## Case studies", "");
  // Links only where the pages exist (src/data/site.ts); the facts stay either way.
  const workLink = (id: string) => (show.work.page ? `${site}/work/${id}` : null);
  for (const study of studies) {
    const link = workLink(study.id);
    push(`- ${link ? `[${study.data.title}](${link})` : study.data.title}: ${study.data.summary}`);
  }
  push("");

  push("## Skills", "");
  for (const group of skills) push(`- ${group.name}: ${group.items.join(", ")}`);
  push("");

  push("## Open source", "");
  for (const project of await getProjects()) {
    const link = show.projects.page ? `${site}/projects/${project.slug}` : project.url;
    push(`- ${link ? `[${project.title}](${link})` : project.title}: ${project.summary}`);
  }
  for (const row of getOpenSourceContributions()) {
    push(`- Merged ${row.prs.length} PR(s) into [${row.repo}](${row.repoUrl}) (${row.stars} stars)`);
  }
  push("");

  push("## Certifications", "");
  for (const badge of certifications)
    push(`- ${badge.name}, ${badge.issuer} (${badge.issuedAt.slice(0, 7)}): ${badge.url}`);
  push("");

  push("## Education", "");
  for (const entry of education) push(`- ${entry.degree}, ${entry.school} (${entry.start} to ${entry.end})`);
  push("");

  push("## Writing", "");
  for (const article of getArticles())
    push(`- [${article.title}](${article.url}) (${article.publishedAt.slice(0, 10)})`);
  push("");

  push("## Profiles", "");
  for (const link of Object.values(profile.links)) push(`- ${link.label}: ${link.url}`);

  if (full) {
    push("", "## Case study details", "");
    for (const study of studies) {
      push(`### ${study.data.title}`, "", study.data.summary, "");
      push(...study.data.metrics.map((m) => `- ${m.value}: ${m.label}`), "");
      push((study.body ?? "").trim(), "");
    }
  } else {
    push("", "## Optional", "", `- [Full profile with case study text](${site}/llms-full.txt)`);
  }

  return `${lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}
