/**
 * Single source of truth for who Amandeep is: identity, experience, education and skills.
 *
 * Every surface reads from here: pages, the printable resume (local only), `llms.txt`
 * and the JSON-LD graph. Edit this file, rebuild, and they all stay consistent.
 *
 * @example
 *   import { profile, experience } from "@/data/profile";
 *   profile.name; // "Amandeep Singh"
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Link = { label: string; url: string; handle?: string };

export type Role = {
  company: string;
  companyUrl?: string;
  title: string;
  /** Earlier titles held at the same company, oldest first. */
  previousTitles?: string[];
  start: string; // YYYY-MM
  end: string | null; // null = present
  location: string;
  summary: string;
  /** Up to four headline numbers, taken from the highlights. */
  metrics: { value: string; label: string }[];
  highlights: string[];
  stack: string[];
};

export type Education = { school: string; degree: string; start: string; end: string; note?: string };

export type SkillGroup = { name: string; items: string[] };

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

export const profile = {
  name: "Amandeep Singh",
  givenName: "Amandeep",
  familyName: "Singh",
  title: "Full-stack engineer",
  site: "https://singhamandeep007.github.io",
  email: "amandeep.singh.fsd@gmail.com",
  location: { city: "New Delhi", country: "India", countryCode: "IN" },
  /** One line used in titles, meta descriptions and link previews. */
  tagline: "Full-stack engineer building fast web apps, data tooling and AI agents.",
  /** Hero statement. Keep it specific; it is the first thing a reader sees. */
  headline: "Shipping enterprise web apps used by thousands of customers every day.",
  /** Rich text (src/lib/richText.ts): Markdown links, **bold** and _italic_ work here. */
  intro:
    "Full-stack engineer with 5+ years in TypeScript, React, Next.js, Node.js, Go, Python and Google Cloud. Ships faster with agentic AI workflows, without trading away performance, clean code or long-term maintainability. Self-taught, always learning, and writing about it on [dev.to](https://dev.to/singhamandeep007).",
  /** Longer narrative, for llms.txt. Rich text, like `intro`. */
  about: [
    "The work covers every phase: research, design, build, deploy, then improving on real feedback. Most of it happens alongside product managers, designers, backend engineers and customers, from the first brainstorm to the demo.",
    "Day to day that means enterprise products used by thousands of customers, data pipelines and analytics tooling, automation that removes repetitive engineering chores, and AI agents grounded in live data. Performance, clean code, testing, security and good developer tooling run through all of it, along with customer queries and feedback, and agile delivery across several projects at once.",
    "Outside the day job: open source, technical writing on [dev.to](https://dev.to/singhamandeep007), tech sessions for other engineers, plenty of exploring and hacking on new ideas, and travel and sports.",
  ],
  links: {
    github: { label: "GitHub", url: "https://github.com/singhAmandeep007", handle: "singhAmandeep007" },
    linkedin: { label: "LinkedIn", url: "https://www.linkedin.com/in/singhamandeep007/", handle: "singhamandeep007" },
    devto: { label: "dev.to", url: "https://dev.to/singhamandeep007", handle: "singhamandeep007" },
    credly: { label: "Credly", url: "https://www.credly.com/users/amandeep-singh.4de3948f" },
  } satisfies Record<string, Link>,
} as const;

// ---------------------------------------------------------------------------
// Experience
// ---------------------------------------------------------------------------

export const experience: Role[] = [
  {
    company: "Egnyte",
    companyUrl: "https://www.egnyte.com",
    title: "Full-stack Software Engineer",
    previousTitles: ["Frontend Engineer"],
    start: "2022-08",
    end: null,
    location: "Remote, India",
    summary:
      "Sole frontend engineer on a cross-functional team that owns a data migration product, which moves petabytes of customer data across 1,000+ customer domains. The work runs from UI architecture through backend services, CI and on-call.",
    metrics: [
      { value: "90%", label: "faster cold builds" },
      { value: "75%", label: "faster tests" },
      { value: "28%", label: "smaller bundle" },
      { value: "6 to 1", label: "repositories merged" },
    ],
    highlights: [
      "Rebuilt the migration app's frontend toolchain: cold builds 90% faster (under 10 s), hot reload 95% faster (under 500 ms), tests 75% faster, and a 28% smaller bundle, behind a hardened Jenkins pipeline.",
      "Built Claude-based internal tools used daily: a Slack assistant connected to Jira, BigQuery and Grafana over MCP that diagnoses escalations against past tickets and live data, and an agent that takes a security ticket through CVE research, patching and verification to a reviewable merge request.",
      "Consolidated 6 repositories into one monorepo with a shared build, test, versioning and release pipeline, cutting a coordinated release from half a day to under an hour.",
      "Designed and built an internal knowledge base and analytics platform from scratch: unified metrics from several sources, caching to cut query cost, dashboards, exports and reports for self-serve decisions.",
      "Shipped a self-serve knowledge portal with multiple content types, admin-managed resources and full-text search, owning the deployment pipeline end to end.",
      "Designed APIs with backend peers, enforced CI quality gates, optimized multi-stage Docker builds, audited dependencies for vulnerabilities and handled customer escalations on call.",
    ],
    stack: ["TypeScript", "React", "Go", "Node.js", "Python", "Claude", "MCP", "BigQuery", "GCP", "Docker", "Jenkins"],
  },
  {
    company: "GTROPY",
    companyUrl: "https://www.gtropy.com",
    title: "Software Developer",
    start: "2021-04",
    end: "2022-08",
    location: "Delhi, India",
    summary: "Built real-time fleet and logistics dashboards for a telematics company.",
    metrics: [],
    highlights: [
      "Built interactive charts, maps and dashboards on the Google Maps SDK and D3 for fleet operators.",
      "Made dashboards noticeably faster with web storage caching and prefetching.",
      "Built a ticketing system with categories, threaded comments, dynamic labels and multiple views.",
      "Built a live public bus tracking app with real-time routes and location-based trip planning.",
    ],
    stack: ["React", "JavaScript", "D3", "Google Maps SDK", "Node.js"],
  },
];

export const education: Education[] = [
  {
    school: "Manav Rachna International Institute of Research & Studies",
    degree: "Master of Computer Applications (MCA)",
    start: "2022",
    end: "2024",
    note: "First with distinction",
  },
  {
    school: "Manav Rachna International Institute of Research & Studies",
    degree: "Bachelor of Computer Applications (BCA)",
    start: "2018",
    end: "2021",
    note: "First with distinction",
  },
];

// ---------------------------------------------------------------------------
// Skills (most relevant first)
// ---------------------------------------------------------------------------

export const skills: SkillGroup[] = [
  { name: "Languages", items: ["TypeScript", "JavaScript", "Go", "Python", "SQL"] },
  {
    name: "AI and agents",
    items: ["Claude and Anthropic API", "Model Context Protocol (MCP)", "AI agents", "Gemini API", "Crawl4AI", "n8n"],
  },
  {
    name: "Frontend",
    items: ["React", "Next.js", "Redux Toolkit", "Vite", "Astro", "WebGL", "D3", "Storybook", "Tailwind CSS"],
  },
  { name: "Backend", items: ["Node.js", "Express", "Go (Gin)", "FastAPI", "REST", "GraphQL", "OpenAPI"] },
  {
    name: "Cloud and delivery",
    items: ["Google Cloud (Cloud Run, GKE, BigQuery)", "Terraform", "Docker", "Jenkins", "GitHub Actions", "Monorepos"],
  },
  { name: "Testing", items: ["Vitest", "Jest", "Playwright", "Cypress", "Testing Library", "MSW", "Pytest"] },
];

/** Short list for the marquee: what a recruiter's search box would contain. */
export const marqueeSkills = [
  "TypeScript",
  "React",
  "Go",
  "Node.js",
  "MCP",
  "AI agents",
  "Claude",
  "Next.js",
  "Google Cloud",
  "Performance",
  "Python",
  "CI/CD",
];

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Formats a `YYYY-MM` date for display.
 *
 * @example formatMonth("2022-08") // "Aug 2022"
 */
export function formatMonth(value: string | null): string {
  if (!value) return "Present";
  const [year, month] = value.split("-");
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}
