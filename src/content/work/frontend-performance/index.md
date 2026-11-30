---
title: Making a petabyte-scale migration app fast to build and ship
summary: Rebuilt the frontend toolchain of Egnyte's data migration app. Cold builds 90% faster, hot reload 95% faster, tests 75% faster, bundle 28% smaller.
company: Egnyte
role: Sole frontend engineer
period: Frontend architecture
order: 2
stack: [React, TypeScript, Node.js, Jenkins, Docker]
metrics:
  - { value: "-90%", label: "cold build time, now under 10 s" }
  - { value: "-95%", label: "hot reload, now under 500 ms" }
  - { value: "-75%", label: "test run time" }
  - { value: "-28%", label: "bundle size" }
# A lightning bolt, from inline SVG.
shape:
  view: front
  parts:
    - svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M13.5 1 4 13.5h6L8.5 23 20 9.5h-6.5z"/></svg>'
      depth: 0.34
      round: 0.01
---

## Context

Egnyte's migration app moves customer data into Egnyte at petabyte scale, across more than a thousand customer domains.
I am the only frontend engineer on the team that owns it, so every slow build and flaky test lands on my desk first.

## The problem

The frontend toolchain had grown slow enough to shape how people worked.
A cold build took long enough that people avoided restarting the dev server.
Changes took seconds to show up, the test suite was slow enough to skip locally, and the bundle shipped more code than users needed.
CI inherited all of it.

## What I did

- Replaced the build tooling and bundling strategy, and split the bundle along real usage instead of shipping one large payload.
- Reworked the test setup so the suite runs fast enough to keep running locally.
- Rebuilt the Jenkins pipeline around the new toolchain with automated quality gates, faster cached stages and multi-stage Docker builds.
- Audited dependencies for known vulnerabilities while I was in there, and removed what nothing used.

## Results

| Metric            | Change                       |
| ----------------- | ---------------------------- |
| Cold build        | 90% faster, under 10 seconds |
| Hot module reload | 95% faster, under 500 ms     |
| Test execution    | 75% faster                   |
| Bundle size       | 28% smaller                  |

I later turned the patterns into an open-source starter, [crvb](https://github.com/singhAmandeep007/react-vite-boilerplate).
