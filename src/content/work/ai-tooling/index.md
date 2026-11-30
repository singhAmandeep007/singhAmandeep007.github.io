---
title: Claude-based agents that engineers use every day
summary: A Slack assistant that diagnoses escalations over MCP, and an agent that takes a security ticket from CVE research to a reviewable merge request.
company: Egnyte
role: Full-stack engineer, design and build
period: Internal tooling
order: 1
stack: [Claude, MCP, TypeScript, Python, Jira, BigQuery, Grafana, Slack]
metrics:
  - { value: "Daily", label: "used by engineering teams" }
  - { value: "3", label: "live data sources behind one Slack thread" }
  - { value: "Ticket to MR", label: "security fixes, end to end" }
links:
  - { label: "Related: OneNote MCP server", url: "https://github.com/singhAmandeep007/onenote-mcp" }
# The 3D shape beside the title: a named shape from src/data/shapes.ts, or one written out (docs/shapes.md).
shape: agents
---

## The problem

Two kinds of work kept pulling engineers away from building.

Customer escalations arrived in Slack with little context.
Answering one meant searching old Jira tickets for something similar, querying BigQuery for the customer's data, and checking Grafana for what the system was doing at the time.
That is three tools and a lot of tab-switching before anyone writes a line of a reply.

Security tickets had the same shape.
Each one meant reading the CVE, finding where the vulnerable dependency is used, patching it, proving nothing broke, and opening a merge request.

## What I built

**An escalation assistant in Slack.**
It is built on Claude and connected to Jira, BigQuery and Grafana through the Model Context Protocol.
When someone asks about an escalation, it looks for matching historical tickets, then checks the claim against live data before it answers.
Grounding every answer in a real query is what makes engineers trust it enough to use it daily.

**A security remediation agent.**
It takes a security ticket and works it through CVE research, patching and verification, and ends with a merge request a human reviews.
The human stays in the loop at the one point that matters: approving the change.

## Design choices that mattered

- **Tools over prompts.** Each data source is an MCP tool with a typed schema, so the model calls a well-defined function instead of guessing at an API.
- **Verify before answering.** The assistant treats past tickets as hypotheses and live data as the source of truth.
- **Stop at review.** Agents prepare work for people to approve; they do not merge on their own.

I apply the same ideas in my open-source MCP work, like the [OneNote MCP server](https://github.com/singhAmandeep007/onenote-mcp) and [scrapper](https://github.com/singhAmandeep007/scrapper).
