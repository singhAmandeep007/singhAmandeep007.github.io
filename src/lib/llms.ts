/**
 * Builds the Markdown served at /llms.txt (summary) and /llms-full.txt (with project details).
 * Follows the llms.txt convention: H1 name, blockquote summary, then link sections.
 *
 * @example
 *   const text = await buildLlmsText({ full: false });
 */
import { education, experience, formatMonth, profile, skills } from "@/data/profile";
import { site as show } from "@/data/site";
import { tags } from "@/data/tags";
import { getArticles, getBadges, getOpenSourceContributions, getProjects } from "@/lib/portfolio";

export async function buildLlmsText({ full }: { full: boolean }): Promise<string> {
  const site = profile.site;
  const projects = await getProjects();
  const { certifications } = getBadges();
  const lines: string[] = [];
  const push = (...items: string[]) => lines.push(...items);

  // llms.txt is Markdown, so the rich text goes in as written.
  push(`# ${profile.name}`, "", `> ${profile.tagline}`, "", profile.intro, "");
  push(...profile.about, "");

  push("## Contact", "");
  push(`- Contact: ${profile.email}`);
  if (show.resume.url) push(`- Resume (PDF): ${show.resume.url}`);
  push("");

  push("## Pages", "");
  push(`- [Home: work experience, projects and certifications](${site}/)`);
  push(`- [Writing](${site}/writing)`, "");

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

  push("## Skills", "");
  for (const group of skills) push(`- ${group.name}: ${group.items.join(", ")}`);
  push("");

  push("## Open source", "");
  for (const project of projects) {
    push(`- ${project.url ? `[${project.title}](${project.url})` : project.title}: ${project.summary}`);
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
    push("", "## Project details", "");
    for (const project of projects) {
      push(`### ${project.title}`, "", project.summary, "");
      push(`- Built with: ${project.stack.join(", ")}`);
      push(`- Topics: ${project.tags.map((tag) => tags[tag].label).join(", ")}`);
      if (project.article) push(`- Write-up: ${project.article}`);
      if (project.demo) push(`- Demo: ${project.demo}`);
      push("");
    }
  } else {
    push("", "## Optional", "", `- [Full profile with project details](${site}/llms-full.txt)`);
  }

  return `${lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}
