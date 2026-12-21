# Managing content

How to add and update projects, your profile and synced data.
Everything the site says comes from the files below, so the pages, `llms.txt` and the (private) resume never disagree.

## Where everything lives

| What                                                   | Where                                          | How it changes                             |
| ------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------ |
| Projects (text, tags, stack, links, shape)             | `src/content/projects/<slug>/index.md`         | `npm run new -- project <repo>`, then edit |
| Project card art                                       | `src/content/projects/<slug>/art.webp`         | `npm run art`                              |
| Resume link                                            | `src/data/site.ts`                             | Edit by hand                               |
| Identity, experience, education, skills, marquee words | `src/data/profile.ts`                          | Edit by hand                               |
| Project tags and their order                           | `src/data/tags.ts`                             | Edit by hand                               |
| Colour themes                                          | `src/data/themes.ts` + `src/styles/global.css` | Edit by hand (both files)                  |
| Home page shapes and the headline for each             | `src/content/hero.md`                          | Edit by hand                               |
| Named 3D shapes for reuse                              | `src/data/shapes.ts`                           | Edit by hand; try them at `/dev/shapes`    |
| Tech logos and their spellings                         | `src/data/techLogos.ts` + `public/logos/*.svg` | Edit by hand                               |
| GitHub stars, dates and merged PRs                     | `src/data/synced/github.json`                  | `npm run sync -- github`                   |
| dev.to articles                                        | `src/data/synced/devto.json`                   | `npm run sync -- devto`                    |
| Credly certifications                                  | `src/data/synced/credly.json`                  | `npm run sync -- credly`                   |

Never edit the files in `src/data/synced/` by hand; the next sync overwrites them.

## Projects

Each project is one folder: `src/content/projects/<slug>/index.md`, with its shape's SVG and its card art next to it.
The folder name is the card's address: `src/content/projects/onenote-mcp/` is `/#project-onenote-mcp`.
A card is deliberately short; the repository's README and the write-up hold the rest.

### Add a project

```sh
npm run new -- project my-repo
```

This looks up `github.com/singhAmandeep007/my-repo` and pre-fills the title, summary, languages (as stack) and homepage (as the demo link).
For something that is not on GitHub:

```sh
npm run new -- project my-app --no-repo
```

The command refuses to overwrite an existing folder, and puts the new project at the end of the list (`order` is the current highest plus 10).
The template, `scripts/templates/project.md`, has a comment on every field.
Then:

1. Write the `summary`, in one short sentence, and pick the `tags`.
2. Give it a `shape` (see [Shapes](#shapes)).
   A simple SVG is enough.
3. Run `npm run art -- my-repo` to draw the card art, and commit `art.webp`.
   The build fails while it is missing.
4. Run `npm run sync -- github` to pick up stars and the last update, then `npm run dev` to check.

### Project fields

The schema is `projects` in `src/content.config.ts`.

| Field     | Required | What it does                                                                                                        |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `title`   | yes      | Shown on the card.                                                                                                  |
| `summary` | yes      | One short sentence, up to 140 characters.                                                                           |
| `order`   | yes      | Lower numbers come first.                                                                                           |
| `earlier` | no       | `true` keeps it behind the carousel's "Earlier work" card.                                                          |
| `repo`    | no       | Repository name under `github.com/singhAmandeep007`. Stars, date and the code link come from the sync.              |
| `tags`    | yes      | One or more tags from `src/data/tags.ts`. See [Tags](#tags).                                                        |
| `stack`   | yes      | One to six technologies. Names with a logo (see [Tech logos](#tech-logos)) show the logo.                           |
| `links`   | no       | `demo`, `article` and `code` (for code outside GitHub), all full URLs. Without `demo`, the repo's homepage is used. |
| `shape`   | yes      | The 3D shape drawn on the card. See [Shapes](#shapes).                                                              |

A repository that is private, or missing from the synced GitHub data, shows "Private repository" instead of a code link.

### Reorder, hide or remove a project

- Reorder: change `order` values.
  Gaps of 10 leave room to slot new projects in between.
- Move it behind "Earlier work": set `earlier: true`.
- Remove it: delete its folder.

## Tags

`src/data/tags.ts` is the only place tags are defined.
The filter above the carousel shows them in that file's order, with the number of projects for each.

- **Use a tag:** list it in a project's `tags`.
  A tag that is not in the file fails the build, naming the project.
- **Add a tag:** add a key and a `label`.
  Its chip appears as soon as a project that is not `earlier` uses it.
- **Rename a tag:** change its `label`; to change the key, change it in the projects too, and the build lists any you missed.
- **Remove a tag:** delete its key; the build lists the projects still using it.
- **Let a tag match others:** `includes` makes a tag show under other filters as well.
  `fullstack` includes `frontend` and `backend`, so full-stack projects do not list all three.

The resume selects its own projects, in `SELECTED` in `src/local/resume.astro`.

### For search engines and AI tools

Every page is plain HTML at first paint, listed in the sitemap, and allowed in `robots.txt` (including GPTBot, ClaudeBot and PerplexityBot).
`/llms.txt` summarises the whole profile; `/llms-full.txt` adds each project's stack, topics and links.

## Home page hero

`src/content/hero.md` lists the hero's moments: each pairs a 3D shape with the headline shown while that shape is on screen.
The shapes cycle in the file's order, on a click or every few seconds.

```yaml
moments:
  - shape: mark # the first one is what loads
  - shape: agents
    text: I code with **Claude**, and build agents that help run production.
  - shape: bars
    label: speed # optional: the name under the scene
    text: I love **performance**. Builds 90% faster, bundles 28% smaller.
```

- `shape` is a name from `src/data/shapes.ts`, or a shape written out (see [Shapes](#shapes)).
- `text` is the headline; `**bold**` marks the phrase shown in the theme colour.
  Leave it out to use `headline` from `src/data/profile.ts`, which is also what search engines and the resume see; the first moment does this.
- `label` overrides the name shown under the scene.
- Keep the headlines about the same length: the hero reserves room for the longest one.

Up to 12 moments.
A wrong shape name or a typo fails the build, naming the file.

## Shapes

Each project has a 3D shape, drawn on its card as glyph art.
It is the `shape` in its frontmatter: the name of a shape from `src/data/shapes.ts`, or a shape written out as a list of parts.

```yaml
shape: agents
```

```yaml
shape:
  view: front
  parts:
    - { svg: ./paw.svg, size: 1.5, depth: 0.34, round: 0.03 }
```

A part can be an SVG file next to `index.md`, a tech logo, a few characters of text, or a simple solid such as a box or a ring.
Design it live at `/dev/shapes` while `npm run dev` is running, then press "Copy for frontmatter".
The same page hands you a prompt that lets any LLM write the shape for you.
[Shapes](shapes.md) has the full format.

After changing a shape, run `npm run art -- <slug>` and commit the new `art.webp`.
An invalid shape fails that command, naming the project and what is wrong.

## Profile, experience and skills

`src/data/profile.ts` holds:

- `profile`: name, title, email, location, headline, intro, a longer narrative (`about`, for `llms.txt`) and profile links.
- `experience`: roles, newest first, each with a one-line `summary`, its `stack` and the full `highlights`.
  The work section shows the summary and stack; the resume and `llms.txt` also use the highlights.
  The current employer is also in the structured data.
- `education`.
- `skills`: grouped skills for the resume.
- `marqueeSkills`: the two rows of words that scroll across the home page.

After changing anything that appears on the resume, run `npm run resume:pdf` and upload the new PDF (see [The resume](#the-resume)).

## Rich text

Content strings (the hero headlines in `src/content/hero.md`, and `intro` and `about` in `src/data/profile.ts`) take Markdown's inline syntax:

| Write                                       | Get                                  |
| ------------------------------------------- | ------------------------------------ |
| `**enterprise apps**`                       | Bold; in headlines, the theme colour |
| `_carefully_`                               | Italic                               |
| `[dev.to](https://dev.to/singhamandeep007)` | A link                               |
| `` `npm run sync` ``                        | Code                                 |

`richText` in `src/lib/richText.ts` turns a string into HTML for the page, and `plainText` strips the syntax for meta descriptions, link previews and structured data.
Both run at build time on [marked](https://marked.js.org), so nothing ships to the browser.
Raw HTML in a string is always escaped.
To support something new, add a marked extension to `markdown` in that file.

## The resume

The resume is private: it is not part of the site and never committed.

1. Preview it with `npm run dev` at `http://localhost:4321/resume` (the dev server only; see `localResume` in `astro.config.mjs`).
2. Run `npm run resume:pdf`.
   It writes `.private/Amandeep-Singh-Resume.pdf`; `.private/` is gitignored.
3. Upload the PDF wherever you share it, for example Google Drive, with link sharing on.
4. Put the share link in `site.resume.url` in `src/data/site.ts`.

Until `url` is set, the resume section and its menu link are left out.
To publish a new version, upload a replacement under the same link (Google Drive: Manage versions), or change `url`.

## Tech logos

`src/data/techLogos.ts` lists the SVGs in `public/logos/`, their display labels and extra spellings (for example "Go" and "Redux Toolkit").
`logoFor(name)` turns a stack name into a logo, and `src/components/StackList.astro` draws the list, so the work section and project cards show logos wherever one exists.
The same files drift in the background.
Logos in a single dark colour are listed in `MONO`: stack lists draw them in the text colour, and the background leaves them out, so nothing vanishes on a dark theme.

To add a logo:

1. Put the SVG in `public/logos/<name>.svg`, from [techicons.dev](https://techicons.dev) or, when it has none, [Simple Icons](https://simpleicons.org) (set the brand colour as its `fill`).
2. Add `<name>` to `techLogoFiles` and a label to `LABELS`.
3. Optionally add spellings to `ALIASES`, and add it to `MONO` if it is a single dark colour.
4. Shrink it with `npx svgo --multipass public/logos/<name>.svg`.

## Themes

The five colour themes are listed in `src/data/themes.ts` (for the palette panel) and defined in `src/styles/global.css` (as `:root[data-theme="<id>"]` blocks).
Each theme sets three colours: `--signal`, `--bg` and `--text`.
Every other colour is derived from those, so a new theme only needs those three, in both files.

## Synced data

GitHub, dev.to and Credly data is pulled once a week by a GitHub Action, or whenever you run the sync, never at build time.
See [Operations: syncing data](operations.md#syncing-data).

What each source drives:

- **GitHub:** stars and the last update on projects, and merged pull requests for `llms.txt` (only for repositories with at least 100 stars).
- **dev.to:** `/writing` and the RSS feed.
  Each card shows its views, reactions and comments, leaving out any that are zero.
  Comments include your own replies, as on dev.to.
  Views need a key ([Operations: page views](operations.md#page-views)).
  Only articles with a reading time of 3 minutes or more are listed.
- **Credly:** the Certifications section.
  Only badges with "Certif" in the name are shown; skill and course badges are left out.
  Each certification links to its badge on Credly.
