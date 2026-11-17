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
