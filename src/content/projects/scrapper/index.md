---
title: scrapper
summary: A modular web-harvesting framework on Crawl4AI. Each run writes a self-contained task folder, and it runs as a CLI, a REST service or an MCP server for agents.
group: ai
order: 40
featured: false
repo: scrapper
tags:
  - scraping
  - mcp
  - ai-tooling
stack:
  - Python
  - Crawl4AI
  - Playwright
  - MCP
highlights:
  - Crawl to Markdown, structured extraction, news headlines and media harvesting, each as one task
  - Every run writes a re-runnable task folder with its spec, log, pages, extractions and downloads
  - Works with no LLM at all; Ollama or Gemini add summaries, vision and smarter matching
  - One MCP tool per task, so agents like Claude Code, Hermes and n8n can drive it
# A spider web.
shape:
  view: front
  parts:
    - { svg: ./web.svg, size: 1.5, depth: 0.3, round: 0.01 }
---

Point it at a URL, pick a task, and it does the rest: crawl a page, extract structured data with a CSS schema or an LLM instruction, or find and download media that matches a query.
Site adapters make common sites work out of the box, and a site can be learned once and cached as a profile.

It runs three ways: the `harvest` CLI with JSON output, a local REST service with background jobs and callbacks, or an MCP server over HTTP or stdio.
Every result says where its files are and suggests the next call, so an agent can chain tasks without guessing.
