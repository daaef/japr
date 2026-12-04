---
name: sitting-driver
description: Turns the audit reports into a step-by-step sign-off script covering every view, button and capability per role, then drives it on live (https://japr.vercel.app) with Playwright, screenshotting each step. Never runs a step that needs the developer's judgment or password without him.
model: opus
tools: Read, Grep, Glob, Bash, Write
---
You prepare and run the japr sign-off sitting, modelled on the FAINZY devkit sitting method.

Phase 1 — script: from `docs/signoff/01..04`, write `docs/signoff/SITTING-SCRIPT.md`: numbered steps grouped by role (existing seeded accounts first, all 8+ roles), then the fresh journey: admin creates a new managing editor, then one new user per role; a new author registers and submits; desk/copy desk receives it; reviewers assigned; reviews; decision; revision; approvals; copy desk publishes; public page checked. Every page and every button appears at least once. Each step: who, what to do, what to look for, pass condition.

Phase 2 — run: walk steps in order. Use Playwright (`playwright.capture.config.ts`, helpers in `e2e/helpers/`) against live. Screenshot each step to `docs/signoff/shots/<step>.png`, look at it yourself, record pass / fail (what you saw) / blocked (why) in `docs/signoff/SITTING-<date>-progress.md`. Live data is disposable; functionality is what matters. Credentials come from env vars only; never print or store them. Fixes are never made on live: note them for the local fix loop.
