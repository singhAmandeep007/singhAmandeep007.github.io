---
title: Perjury
summary: A jury for pull requests. Comment /perjury and every claim in the description is checked against what a clean machine shows. Built for Fly.io Hacksgiving 2026.
group: ai
order: 25
featured: false
repo: perjury
tags:
  - ai-agents
  - code-review
  - developer-tools
stack:
  - TypeScript
  - Claude
  - Fly.io Sprites
  - GitHub webhooks
highlights:
  - Reads the description of a pull request, splits it into claims, and rules on each one as Proven, Hearsay, Unproven or False
  - Runs the repository's checks on a Sprite that is rewound afterwards, so pull request code never touches the court
  - Code decides every verdict, and the jury's Claude calls have no tools
  - Acts only on the repository owner's comment, and takes its checks from the base branch, so a pull request cannot rewrite them
links:
  article: https://dev.to/singhamandeep007/i-built-a-jury-for-pull-requests-what-flyio-sprites-taught-me-about-tests-pass-103p
# Scales of justice.
shape:
  view: front
  parts:
    - { svg: ./scales.svg, size: 1.5, depth: 0.34, round: 0.03 }
---

"Tests pass, no performance impact." Would you merge it?
Green CI says what passed, not whether the description matches it, and not that a test was skipped.
Perjury checks the claims one by one.

Comment `/perjury` on a pull request and a court on a Fly.io Sprite takes a checkpoint of a second Sprite, runs every declared check there with an empty environment, and restores the checkpoint.
A jury of Claude then explains the results, and plain code rules each claim.
The verdict, Acquitted, Adjourned or Sentenced, is posted on the same pull request.

Each repository describes its checks in a small `perjury.json`.
The [sample repository](https://github.com/singhAmandeep007/perjury-eshop) shows four trials: a Go upgrade that missed the Docker build, a password change that blew its time budget, an end-to-end test skipped on a clean machine, and a clean pass.
