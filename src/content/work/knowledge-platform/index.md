---
title: A self-serve knowledge portal and analytics platform
summary: Built an internal knowledge base and analytics platform from scratch, so cross-functional teams answer their own data questions.
company: Egnyte
role: Architect and full-stack builder
period: Internal platforms
order: 4
stack: [React, TypeScript, Go, BigQuery, REST, Docker]
metrics:
  - { value: "From scratch", label: "architecture to deployment" }
  - { value: "Self-serve", label: "dashboards, exports and reports" }
# A magnifying glass: a ring and a handle.
shape:
  view: [12, -24]
  parts:
    - { torus: [0.42, 0.1], rotate: [90, 0, 0], at: [-0.18, 0.2, 0] }
    - { capsule: { from: [0.16, -0.14, 0], to: [0.62, -0.6, 0], radius: 0.1 } }
---

## The problem

Product, support and engineering all needed the same numbers about the migration product, but the data lived in several systems.
Every question became a request to an engineer, and answers went stale the moment they were sent.
Learning material was scattered the same way.

## What I built

**An analytics platform** that pulls metrics from several sources into one queryable place, with caching and retrieval pipelines that keep query costs down.
On top of it: interactive dashboards, data export and analytical reports.

**A knowledge portal** for learning resources with multiple content types, admin-managed content and full-text search.
I owned it end to end, including the deployment pipeline.

## Results

Cross-functional teams answer their own questions from dashboards instead of filing requests, and onboarding material lives in one searchable place.
The public, open-source cousin of the portal is [Learning Hub](https://github.com/singhAmandeep007/learning-hub).
