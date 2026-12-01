/**
 * Tech logos from v1 (`public/logos/*.svg`) and the names that map to them, so a project's
 * stack list ("Redux Toolkit", "Go") can show the matching logo. The background particles
 * use the same list.
 *
 * @example
 *   logoFor("Go"); // { file: "/logos/golang.svg", label: "Go" }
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
};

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
};

const byKey = new Map<string, TechLogoFile>([
  ...techLogoFiles.map((file) => [LABELS[file].toLowerCase(), file] as const),
  ...techLogoFiles.map((file) => [file, file] as const),
  ...Object.entries(ALIASES),
]);

/** Logo for a stack item, or null when v1 has no logo for it. */
export function logoFor(name: string): { file: string; label: string } | null {
  const file = byKey.get(name.trim().toLowerCase());
  return file ? { file: `/logos/${file}.svg`, label: LABELS[file] } : null;
}
