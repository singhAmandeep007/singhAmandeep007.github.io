---
title: Six repositories, one pipeline
summary: Consolidated 6 repositories into a monorepo with one build, test, versioning and release pipeline. A coordinated release went from half a day to under an hour.
company: Egnyte
role: Design and implementation
period: CI/CD and release engineering
order: 3
stack: [Go, Jenkins, Python, GitLab, Monorepo]
metrics:
  - { value: "6 → 1", label: "repositories and pipelines" }
  - { value: "< 1 h", label: "coordinated release, down from half a day" }
  - { value: "0", label: "cross-repo version drift" }
links:
  - {
      label: "Write-up: Multi-repo to monorepo",
      url: "https://dev.to/singhamandeep007/multi-repo-to-monorepo-how-i-automated-6-go-microservice-releases-and-then-made-it-15x-faster-4e88",
    }
# One box holding everything: a frame around a solid cube.
shape:
  view: iso
  parts:
    - { frame: [1.1, 1.1, 1.1], bar: 0.1, round: 0.01 }
    - { box: [0.5, 0.5, 0.5], round: 0.04 }
---

## The problem

Six modules lived in six repositories with strict dependency order.
A release meant tagging the leaf library, waiting for CI, bumping its version in the next repo, waiting again, and repeating down the chain before the services could ship.
Each repo carried its own copy of the CI config, and versions drifted between them.
Forget one dependency bump and the build breaks late at night.

## What I did

I first automated the multi-repo release, and that made the real problem obvious: the repository layout itself.
So I consolidated all six into one monorepo with a single pipeline that builds, tests, versions and releases every module.
Shared configuration lives in one place, and modules depend on each other at the same commit, so version drift cannot happen.

## Results

A coordinated release that used to take half a day now takes under an hour, and nobody has to remember the dependency order.
I wrote up the approach, with a runnable setup you can try on a laptop, in [Multi-repo to monorepo](https://dev.to/singhamandeep007/multi-repo-to-monorepo-how-i-automated-6-go-microservice-releases-and-then-made-it-15x-faster-4e88).
