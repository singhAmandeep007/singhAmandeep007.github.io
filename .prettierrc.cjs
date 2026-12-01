/** @type {import("prettier").Config} */
module.exports = {
  plugins: ["prettier-plugin-astro"],
  printWidth: 120,
  tabWidth: 2,
  useTabs: false,
  singleQuote: false,
  trailingComma: "es5",
  semi: true,
  bracketSpacing: true,
  overrides: [{ files: "*.astro", options: { parser: "astro" } }],
};
