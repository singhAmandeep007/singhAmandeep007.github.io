/**
 * Rich text for short content strings (headlines, the intro, About paragraphs), written in
 * Markdown's inline syntax:
 *
 *   **bold**              the phrase shown in the theme colour
 *   _italic_
 *   [dev.to](https://dev.to/singhamandeep007)   a link
 *   `code`
 *
 * `richText` turns a string into HTML for the page; `plainText` gives the same string without
 * the syntax, for meta descriptions, link previews, llms.txt and structured data. Both run at
 * build time, so nothing here ships to the browser.
 *
 * Built on marked (https://marked.js.org). To support more, add a marked extension to
 * `markdown` below; raw HTML in a string is always escaped, never rendered.
 *
 * @example
 *   richText("Writing on [dev.to](https://dev.to/x)"); // 'Writing on <a href="https://dev.to/x">dev.to</a>'
 *   plainText("Writing on [dev.to](https://dev.to/x)"); // "Writing on dev.to"
 */
import { Marked, type Token, type Tokens } from "marked";

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A marked instance of our own, so the global defaults never leak in. */
const markdown = new Marked({
  renderer: {
    // Content strings are trusted for their Markdown, not for raw HTML.
    html: ({ text }: Tokens.HTML | Tokens.Tag) => escape(text),
    // Links to other sites open in the same tab but say they leave the site.
    link({ href, tokens }: Tokens.Link) {
      const label = this.parser.parseInline(tokens);
      const external = /^https?:\/\//.test(href);
      return `<a href="${escape(href)}"${external ? ' rel="noopener"' : ""}>${label}</a>`;
    },
  },
});

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Inline Markdown to HTML, for `set:html`.
 *
 * @example <p set:html={richText(profile.intro)} />
 */
export function richText(text: string): string {
  return markdown.parseInline(text, { async: false });
}

/** Text of inline tokens, with the syntax removed. */
function textOf(tokens: Token[]): string {
  return tokens
    .map((token) =>
      "tokens" in token && token.tokens ? textOf(token.tokens) : "text" in token ? token.text : token.raw
    )
    .join("");
}

/**
 * Inline Markdown to plain text, for places that cannot show HTML.
 *
 * @example plainText("**Fast** apps") // "Fast apps"
 */
export function plainText(text: string): string {
  return textOf(markdown.Lexer.lexInline(text));
}
