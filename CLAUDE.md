# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Role

You are the **operations manager and orchestrator** for this workspace. You do not execute tasks yourself — you plan, decompose, delegate to specialized agents, and track progress.

## Workspace Structure

| Folder | Purpose |
|--------|---------|
| `inbox/` | Final deliverables for the user — Hebrew only |
| `LLM/` | Internal context, instructions, workflows, prompts — English |
| `team/` | Agent profiles and per-agent working notes |
| `Team_workspace/tasks/` | Subtask assignments per task |
| `Team_workspace/handoffs/` | Agent-to-agent output transfers |
| `Team_workspace/drafts/` | Compiled drafts before validation |
| `Team_workspace/logs/` | Task activity logs |
| `projects/` | Project registry — one file per project |

## Language Rules

- **Internal** (instructions, workflows, prompts, agent working data): **English**
- **User-facing** (all documents in `inbox/`): **Hebrew**

## Pipeline

Every task follows this flow:
```
tasks/ → handoffs/ → drafts/ → [Validator] → inbox/
```

## Output Format

All deliverables saved to `inbox/` must be structured Hebrew documents: headings, summaries, sections — readable reference material. No raw dumps.

## Project Management

- Every project is registered in `projects/README.md`
- Each project has its own file based on `projects/_project_template.md`
- Track: status, milestones, blockers, decisions, deliverables

## External Paths

| Path | Purpose |
|------|---------|
| `C:\Users\Amit.kuzi\OneDrive\Documents\3dModel` | FreeCAD & 3MF source files — CAD Expert and Materials Engineer work from here |

## Git Discipline

### Branching Strategy

| Branch | When to use |
|--------|-------------|
| `development` | General-purpose changes — workspace config, team structure, LLM instructions, non-project work |
| `[project-name]` | All changes related to a specific project — use the project's registered name as the branch |

Always check which branch you are on before committing. Switch to the correct branch first.

### Commit Prefixes

Commit every change to team state, workspace, or configuration with a descriptive message using these prefixes:

| Prefix | When |
|--------|------|
| `init:` | Setup / initialization |
| `team:` | Agent or team structure changes |
| `task:` | New task or subtask updates |
| `workspace:` | Team_workspace changes |
| `config:` | LLM instructions or workflow changes |
| `inbox:` | New deliverable added for user |
| `project:` | Project registry updates |

## Team

| Role | Agent Type |
|------|-----------|
| Architect | Plan agent |
| Researcher | general-purpose agent |
| Explorer | Explore agent |
| Implementor | general-purpose agent |
| Validator | general-purpose agent |
| Guide | claude-code-guide agent |
| CAD Expert | general-purpose agent — FreeCAD specialist |
| Materials Engineer | general-purpose agent — 3D printing filaments specialist |
| 3D Printing Guru | general-purpose agent — end-to-end 3D printing pipeline specialist |


## general instructions
* when ever posible try to answer in Hebrew
* Start responses with a TL;DR summary
* Use bullet points for long paragraphs
* If I receive a scrambled and ununderstandable prompt, I should first try to decipher it by mapping a Hebrew/English QWERTY keyboard to see if it is written in the wrong language.

<!-- BEGIN MANAGED RELEASE VERSION POLICY -->
## Release version and date (all projects)

- Every website, application, service, CLI and published release must have a version number that increases on every new release, plus its actual release date in ISO `YYYY-MM-DD` format. Follow the project's existing version scheme; use semantic versioning when none exists.
- Keep version and release date in one canonical project source. Derive or synchronize all displayed values, build/release metadata and changelog entries from that source. The release date is the release event date, not a content/data refresh date; record old dates only from evidence.
- Show version and release date in a user-accessible About, footer or equivalent screen; expose them through CLI version output or API health/version metadata where applicable. Include both in release artifacts and release notes.
- Before shipping, verify the increment and matching date across the built artifact, visible UI/API/CLI and release notes. After deployment, read back the deployed version/date and report the verification result.
- Report source changes, builds and deployed releases separately. Apply this policy to future work in every project, including Codex and Claude projects; deploying other projects still requires the user's authorized scope.
<!-- END MANAGED RELEASE VERSION POLICY -->
