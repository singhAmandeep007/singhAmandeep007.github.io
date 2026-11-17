---
title: OneNote MCP server
summary: Gives Claude, Cursor and other MCP clients read and write access to OneNote. I rewrote it in TypeScript after tracking down a silent 401 that broke every personal Microsoft account.
group: ai
order: 10
featured: true
repo: onenote-mcp
tags:
  - mcp
  - ai-tooling
  - oauth
stack:
  - TypeScript
  - Node.js
  - MCP
  - Microsoft Graph
  - OAuth 2.0
highlights:
  - Device-code OAuth in about 180 lines, no MSAL, silent token refresh
  - Zod-typed tools, so agents get real parameter schemas
  - Works with personal and work accounts
metrics:
  - value: ~180
    label: lines of OAuth, no MSAL
links:
  article: https://dev.to/singhamandeep007/i-rewrote-a-onenote-mcp-server-in-typescript-heres-what-i-learned-about-microsoft-graph-auth-5933
media:
  - src: https://raw.githubusercontent.com/singhAmandeep007/onenote-mcp/main/request%20lifecycle.png
    caption: Request lifecycle
  - src: https://raw.githubusercontent.com/singhAmandeep007/onenote-mcp/main/OAuth%20device-code%20flow.png
    caption: OAuth device-code flow
---
