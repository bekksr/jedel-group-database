# AI usage disclosure

This file records AI use relevant to the Jedel.Group project. Team members should review the entries and add any tools or uses not recorded here before submission.

| Tool | Use | Human review or changes |
| --- | --- | --- |
| OpenAI Codex / Claude | Assisted with code review, documentation and report preparation; suggested implementation changes. Codex also drafted the competitor/SWOT comparison and final exam demo checklist from the official vendor pages and this repository. | Project changes and competitor claims were reviewed against the linked vendor sources and repository files. A focused rewards test run was attempted, but the Windows sandbox blocked PostgreSQL `initdb` before tests started; no passing result is claimed for that run. |
| Groq API (Jedel AI feature) | Optional runtime language model for general chat and procurement assistance. | Application tool access and permission checks are implemented server-side; provider availability and answers still need normal human review. |

No passwords, API keys, or other private credentials are included in this disclosure. Each team member should confirm their own development-time AI use and make this record specific before submission.
