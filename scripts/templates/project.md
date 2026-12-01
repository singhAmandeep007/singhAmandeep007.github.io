---
# Shown on cards, this project's page and link previews.
title: {{title}}
# One or two sentences: what it does and why it is interesting.
summary: {{summary}}
# ai | devtools | product | earlier
group: {{group}}
# Lower numbers come first wherever projects are listed.
order: {{order}}
# true = also shown on the home page.
featured: false
# Repository under github.com/singhAmandeep007. Stars, language and the code link come from `npm run sync`.
{{repo}}
tags: {{tags}}
# Names with a logo in src/data/techLogos.ts show the logo.
stack: {{stack}}
highlights:
  - A concrete detail a reviewer would care about
# Up to four headline numbers, e.g. { value: "-90%", label: "build time" }
metrics: []
# demo, article and code (for repos outside GitHub) are all optional.
links: {{links}}
# Screenshots and videos: drop files in this folder and list them, or use full URLs.
#   - { src: ./home.png, caption: Home page }
#   - { src: ./demo.mp4, caption: Demo }
media: []
# Optional 3D shape beside the title: a name from src/data/shapes.ts, or parts (docs/shapes.md).
# Try it live at /dev/shapes while `npm run dev` is running.
#   shape: stack
#   shape:
#     view: iso
#     parts:
#       - { box: [0.9, 0.2, 0.9], round: 0.03 }
---

<!--
Optional: a longer write-up shown on /projects/{{slug}}.
For example: why I built it, how it works, what I learned.
-->
