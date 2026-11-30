# Managing content

How to add and update projects, case studies, your profile and synced data.
Everything the site says comes from the files below, so the pages, the resume PDF, `llms.txt` and `resume.json` never disagree.

## Where everything lives

| What                                                      | Where                                                          | How it changes                             |
| --------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------ |
| Projects (text, tags, stack, metrics, links, media)       | `src/content/projects/<slug>/index.md` + media files beside it | `npm run new -- project <repo>`, then edit |
| Case studies                                              | `src/content/work/<slug>/index.md` + media files beside it     | `npm run new -- work <slug>`, then edit    |
| Which sections and pages the site shows                   | `src/data/site.ts`                                             | Edit by hand                               |
| Identity, experience, education, skills, marquee words    | `src/data/profile.ts`                                          | Edit by hand                               |
| Project groups                                            | `src/data/groups.ts`                                           | Edit by hand                               |
| Colour themes                                             | `src/data/themes.ts` + `src/styles/global.css`                 | Edit by hand (both files)                  |
| Home page shapes and the headline for each                | `src/content/hero.md`                                          | Edit by hand                               |
| Named 3D shapes for reuse                                 | `src/data/shapes.ts`                                           | Edit by hand; try them at `/dev/shapes`    |
| Tech logos and their spellings                            | `src/data/techLogos.ts` + `public/logos/*.svg`                 | Edit by hand                               |
| GitHub stars, languages, merged PRs, yearly contributions | `src/data/synced/github.json`                                  | `npm run sync -- github`                   |
| dev.to articles                                           | `src/data/synced/devto.json`                                   | `npm run sync -- devto`                    |
| Credly certifications                                     | `src/data/synced/credly.json`                                  | `npm run sync -- credly`                   |

Never edit the files in `src/data/synced/` by hand; the next sync overwrites them.

## Projects

Each project is one folder: `src/content/projects/<slug>/index.md`, with its screenshots and videos next to it.
The folder name is the URL, so `src/content/projects/onenote-mcp/` becomes `/projects/onenote-mcp`.

### Add a project

```sh
npm run new -- project my-repo
```

This looks up `github.com/singhAmandeep007/my-repo` and pre-fills the title, summary, topics (as tags), languages (as stack) and homepage (as the demo link).
For something that is not on GitHub:

```sh
npm run new -- project my-app --no-repo
```

The command refuses to overwrite an existing folder, and puts the new project at the end of the list (`order` is the current highest plus 10).
The template, `scripts/templates/project.md`, has a comment on every field.
Then:

1. Write the `summary` and `highlights`, and pick the `group`.
2. Set `featured: true` to also show it on the home page.
3. Add up to four `metrics`.
4. Add `media` (see [Media](#media)).
5. Optionally write a longer story below the frontmatter.
   It appears on the project page under the highlights.
6. Run `npm run sync -- github` to pick up stars and language, then `npm run dev` to check.

### Project fields

The schema is `projects` in `src/content.config.ts`.

| Field        | Required | What it does                                                                                                        |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `title`      | yes      | Shown on cards, the project page and link previews.                                                                 |
| `summary`    | yes      | One or two sentences: what it does and why it is interesting.                                                       |
| `group`      | yes      | `ai`, `devtools`, `product` or `earlier`. Groups the list on `/projects`.                                           |
| `order`      | yes      | Lower numbers come first everywhere projects are listed.                                                            |
| `featured`   | no       | `true` also shows it on the home page. The resume shows the first three featured projects.                          |
| `repo`       | no       | Repository name under `github.com/singhAmandeep007`. Stars, language and the code link come from the sync.          |
| `tags`       | no       | Short lowercase words. Tags used by more than one project become filters on `/projects`.                            |
| `stack`      | no       | Technologies. Names with a logo (see [Tech logos](#tech-logos)) show the logo.                                      |
| `highlights` | no       | Bullet points: concrete details a reviewer would care about.                                                        |
| `metrics`    | no       | Up to four `{ value, label }` pairs, for example `{ value: "-90%", label: "build time" }`.                          |
| `links`      | no       | `demo`, `article` and `code` (for code outside GitHub), all full URLs. Without `demo`, the repo's homepage is used. |
| `media`      | no       | Slides for the media slider. See [Media](#media).                                                                   |
| `shape`      | no       | The 3D shape beside the title on the project page. See [Shapes](#shapes).                                           |

A repository that is private, or missing from the synced GitHub data, shows "Private repository" instead of a code link.

### Reorder, hide or remove a project

- Reorder: change `order` values.
  Gaps of 10 leave room to slot new projects in between.
- Take it off the home page: set `featured: false`.
- Remove it: delete its folder.

## Case studies

Case studies describe work at an employer, at `/work/<slug>`.
They live in `src/content/work/<slug>/index.md`, with media beside them, just like projects.

```sh
npm run new -- work release-pipeline
```

The template, `scripts/templates/work.md`, has "The problem", "What I did" and "Results" sections to fill in.

| Field     | Required | What it does                                                             |
| --------- | -------- | ------------------------------------------------------------------------ |
| `title`   | yes      | The outcome, not the activity.                                           |
| `summary` | yes      | One sentence for lists and link previews.                                |
| `company` | yes      | Employer name.                                                           |
| `role`    | yes      | Your part, for example "Design and implementation".                      |
| `period`  | yes      | The area or time span.                                                   |
| `order`   | yes      | Lower numbers come first.                                                |
| `stack`   | yes      | Technologies used.                                                       |
| `metrics` | yes      | Up to four `{ value, label }` pairs, shown large at the top of the page. |
| `tags`    | no       | Short lowercase words.                                                   |
| `links`   | no       | `{ label, url }` pairs, for example a write-up.                          |
| `media`   | no       | Same as for projects.                                                    |
| `shape`   | no       | Same as for projects. See [Shapes](#shapes).                             |

Every case study page ends with a note that details are shared at the level the employer allows.
Keep internal numbers rounded and soft ("petabyte-scale", "1,000+ customer domains").

## Media

`media` is a list of slides for the browser-window slider on project rows and detail pages.
Each slide has a `src` and a `caption`.

```yaml
media:
  - { src: ./home.png, caption: Home page }
  - { src: ./demo.mp4, caption: Demo }
  - { src: https://res.cloudinary.com/..., caption: Long demo }
```

- A `./file` path points at a file in the same folder as `index.md`.
  Images (`png`, `jpg`, `jpeg`, `webp`, `gif`, `avif`) are optimised into responsive WebP at build time.
  Videos (`mp4`, `webm`, `mov`, `m4v`) are copied as they are.
- Anything else is used as a URL as it is.
- Images and videos are told apart by the file extension.
- A local path that does not exist fails the build, naming the file and the missing media.

Prefer local images over links: they are optimised at build time and served from the site.
Keep local videos small (a few MB).
Host long ones on Cloudinary and link them.
Cloudinary images are resized and converted to WebP or AVIF automatically, and Cloudinary videos get a poster frame, so linking those costs little.
Images from anywhere else are loaded as they are, often several megabytes: download them into the entry's folder instead.
The caption is also the image's alt text, so describe what the slide shows.

The slider is `src/components/MediaSlider.astro`; local paths are resolved by `resolveMedia` in `src/lib/portfolio.ts`.

## What the site shows

`src/data/site.ts` turns sections and pages on and off.
Set a value to `false` and that part disappears, together with every link to it: the navigation, buttons, `llms.txt`, the sitemap and the link-preview images.

| Setting                          | Home page                                           | Page                               |
| -------------------------------- | --------------------------------------------------- | ---------------------------------- |
| `resume.home`, `resume.page`     | The envelope resume in About                        | `/resume` and `/resume.json`       |
| `work.home`, `work.page`         | Selected work                                       | `/work` and a page per case study  |
| `projects.home`, `projects.page` | Projects I've built                                 | `/projects` and a page per project |
| `projects.count`                 | "See all 16 projects" instead of "See all projects" |                                    |
| `writing.home`, `writing.page`   | Writing                                             | `/writing` and `/rss.xml`          |
| `certifications.home`            | Certifications                                      |                                    |
| `github.profile`                 | The GitHub profile card                             |                                    |
| `github.tiles`                   | The numbers (stars, repos, pull requests)           |                                    |
| `github.languages`               | The language mix bar                                |                                    |
| `github.repos`                   | Pinned repositories                                 |                                    |
| `github.calendar`                | The contributions calendar                          | Also on `/projects`                |
| `github.upstream`                | Merged upstream                                     | Also on `/projects`                |

Links pick whatever is still on.
For example, with `writing.page` off and `writing.home` on, "Writing" in the navigation goes to the home page's Writing section; with both off, there is no "Writing" link at all.
The GitHub section disappears when every `github` part is off.

`page` values decide which pages are built, so restart `npm run dev` after changing one; everything else updates on save.
With `resume.page` off, `npm run resume:pdf` cannot run, since it prints the `/resume` page.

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

A project or case study can have a 3D shape beside its title, drawn by the same glyph scene as the home page.
Add `shape` to its frontmatter: the name of a shape from `src/data/shapes.ts`, or a shape written out as a list of parts.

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

An invalid shape fails the build, naming the entry and what is wrong.

## Profile, experience and skills

`src/data/profile.ts` holds:

- `profile`: name, title, email, location, headline, intro, the About text, profile links and the resume PDF path.
- `experience`: roles, newest first, with highlights.
  Used by `/resume`, `resume.json` and `llms-full.txt`.
- `education`.
- `skills`: grouped skills for the resume.
- `marqueeSkills`: the two rows of words that scroll across the home page.

After changing anything that appears on the resume, run `npm run resume:pdf` so the PDF matches.

## Project groups

`src/data/groups.ts` maps each group key to its heading on `/projects`.
To add a group, add a key and heading there; the schema picks it up automatically.
Groups are shown in the order they appear in that file.

## Tech logos

`src/data/techLogos.ts` lists the SVGs in `public/logos/`, their display labels and extra spellings (for example "Go" and "Redux Toolkit").
`logoFor(name)` turns a stack name into a logo, so stack lists show logos wherever one exists.
The same list feeds the drifting logos in the background.

To add a logo:

1. Put the SVG in `public/logos/<name>.svg`.
2. Add `<name>` to `techLogoFiles` and a label to `LABELS`.
3. Optionally add spellings to `ALIASES`.

## Themes

The five colour themes are listed in `src/data/themes.ts` (for the palette panel) and defined in `src/styles/global.css` (as `:root[data-theme="<id>"]` blocks).
Each theme sets three colours: `--signal`, `--bg` and `--text`.
Every other colour is derived from those, so a new theme only needs those three, in both files.

## Synced data

GitHub, dev.to and Credly data is pulled on demand, never on a schedule and never at build time.
See [Operations: syncing data](operations.md#syncing-data).

What each source drives:

- **GitHub:** stars, language and "updated" date on projects, the showcase stats, the contributions calendar, and "Merged upstream" pull requests (only for repositories with at least 100 stars).
- **dev.to:** the Writing section and `/writing`.
  Only articles with a reading time of 3 minutes or more are listed.
- **Credly:** the Certifications section.
  Only badges with "Certif" in the name are shown; skill and course badges are left out.
  Each certification links to its badge on Credly.
