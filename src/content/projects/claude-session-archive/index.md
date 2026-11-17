---
title: Claude Code session archive
summary: A Claude Code plugin that keeps a permanent, readable copy of every session, with every version of every file the agent touched. Hooks do the work, so it costs zero model tokens.
group: ai
order: 30
featured: false
repo: claude-session-archive
tags:
  - claude-code
  - plugin
  - developer-tools
stack:
  - Python
  - Claude Code hooks
metrics:
  - value: "0"
    label: model tokens per session
  - value: ~40 ms
    label: per hook
---
