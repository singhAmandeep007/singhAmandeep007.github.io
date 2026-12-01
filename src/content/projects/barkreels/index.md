---
title: BarkReels
summary: Upload a dog photo, get a talking short-form video. Segmentation, lip sync, WebGL warping and MP4 encoding all run in the browser, with no backend.
group: ai
order: 20
featured: true
repo: barkreels
tags:
  - ai
  - webgl
  - webcodecs
  - client-only
stack:
  - TypeScript
  - WebGL
  - WebCodecs
  - ONNX
  - Gemini
  - ElevenLabs
highlights:
  - ONNX segmentation in the browser
  - WebGL warp driven by the audio envelope
  - WebCodecs H.264 export
metrics:
  - value: "0"
    label: backend servers
links:
  article: https://dev.to/singhamandeep007/making-a-dog-talk-with-zero-backend-in-browser-segmentation-webgl-lip-sync-and-real-mp4-export-1i4o
media:
  - src: ./pipeline.webp
    caption: Client-only video pipeline
# A paw print, from the SVG file in this folder.
shape:
  view: front
  parts:
    - { svg: ./paw.svg, size: 1.5, depth: 0.34, round: 0.03 }
---
