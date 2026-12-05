/**
 * Tech logos (`public/logos/*.svg`) and the names that map to them, so a stack list
 * ("Redux Toolkit", "Go") can show the matching logo. The background particles use the same
 * list. New logos come from techicons.dev, or Simple Icons when it has none.
 *
 * @example
 *   logoFor("Go"); // { file: "/logos/golang.svg", label: "Go", mono: false }
 */

export const techLogoFiles = [
  "react",
  "typescript",
  "javascript",
  "golang",
  "nodejs",
  "python",
  "nextjs",
  "redux",
  "vitejs",
  "vitest",
  "jest",
  "playwright",
  "cypress",
  "storybook",
  "msw",
  "tailwind",
  "styledcomponents",
  "sass",
  "html",
  "css",
  "d3",
  "amcharts",
  "mongodb",
  "express",
  "socketio",
  "git",
  "github",
  "postman",
  "pytest",
  "tanstack",
  "react-hook-form",
  "materialui",
  "semanticui",
  "bootstrap",
  "vuejs",
  "pwa",
  "claude",
  "mcp",
  "bigquery",
  "googlecloud",
  "docker",
  "jenkins",
  "googlemaps",
] as const;

export type TechLogoFile = (typeof techLogoFiles)[number];

const LABELS: Record<TechLogoFile, string> = {
  react: "React",
  typescript: "TypeScript",
  javascript: "JavaScript",
  golang: "Go",
  nodejs: "Node.js",
  python: "Python",
  nextjs: "Next.js",
  redux: "Redux",
  vitejs: "Vite",
  vitest: "Vitest",
  jest: "Jest",
  playwright: "Playwright",
  cypress: "Cypress",
  storybook: "Storybook",
  msw: "MSW",
  tailwind: "Tailwind CSS",
  styledcomponents: "styled-components",
  sass: "Sass",
  html: "HTML",
  css: "CSS",
  d3: "D3",
  amcharts: "amCharts",
  mongodb: "MongoDB",
  express: "Express",
  socketio: "Socket.IO",
  git: "Git",
  github: "GitHub Actions",
  postman: "Postman",
  pytest: "Pytest",
  tanstack: "TanStack",
  "react-hook-form": "React Hook Form",
  materialui: "Material UI",
  semanticui: "Semantic UI",
  bootstrap: "Bootstrap",
  vuejs: "Vue",
  pwa: "PWA",
  claude: "Claude",
  mcp: "MCP",
  bigquery: "BigQuery",
  googlecloud: "Google Cloud",
  docker: "Docker",
  jenkins: "Jenkins",
  googlemaps: "Google Maps",
};

/**
 * Logos drawn in a single dark colour. Stack lists show them in the text colour instead (see
 * src/components/StackList.astro), and the background leaves them out, or they would vanish
 * on the dark themes.
 */
const MONO = new Set<TechLogoFile>(["nextjs", "github", "express", "mcp"]);

/** Logos that read on every theme as they are: the ones the background draws. */
export const backgroundLogoFiles = techLogoFiles.filter((file) => !MONO.has(file));

/** Extra spellings used in stack lists. */
const ALIASES: Record<string, TechLogoFile> = {
  go: "golang",
  "redux toolkit": "redux",
  "rtk query": "redux",
  vite: "vitejs",
  tailwind: "tailwind",
  "node.js": "nodejs",
  node: "nodejs",
  "github actions": "github",
  github: "github",
  scss: "sass",
  gcp: "googlecloud",
  "google bigquery": "bigquery",
  "google maps sdk": "googlemaps",
  "model context protocol": "mcp",
};

const byKey = new Map<string, TechLogoFile>([
  ...techLogoFiles.map((file) => [LABELS[file].toLowerCase(), file] as const),
  ...techLogoFiles.map((file) => [file, file] as const),
  ...Object.entries(ALIASES),
]);

/** Logo for a stack item, or null when there is no logo for it. `mono` logos take the text colour. */
export function logoFor(name: string): { file: string; label: string; mono: boolean } | null {
  const file = byKey.get(name.trim().toLowerCase());
  return file ? { file: `/logos/${file}.svg`, label: LABELS[file], mono: MONO.has(file) } : null;
}
