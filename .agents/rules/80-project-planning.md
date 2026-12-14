# Rule: evidence-first project planning

- For multi-phase, cross-module, integration or major refactor work, start with .agents/workflows/project-kickoff.md; do not jump straight to coding or new-module.md.
- Repository analysis comes before architecture: inspect applicable AGENTS, skills/rules, docs, code, schema/migrations, tests, issues, PRs and branches.
- Classify every claimed capability as implemented, partial, planned, in progress, blocked or unknown. Cite paths/symbols/issue/PR evidence.
- Search for existing work and reuse the owning module/service. Do not create duplicate tables, APIs, engines, trackers or issues.
- Keep domain/source-of-truth ownership separate from channels, App Modes and UI workspaces.
- A project plan must include SPEC, IMPLEMENTATION-PLAN, PROGRESS, TEST-PLAN, dependencies, phase gates, owner decisions and issue mapping appropriate to scope.
- Every acceptance criterion must map to a plan task and named test. Every implementation task must map to one bounded issue.
- Dependency graph must be acyclic. Split cross-owner work into independent issues with explicit shared-contract owners.
- Do not infer implementation state from documentation/issue titles alone. Do not mark unverified work complete.
- Record owner decisions explicitly; a recommendation is not approval. Never guess financial, legal/statutory, security, data-loss or production-release decisions.
- After issue creation, read back issue bodies and synchronize issue numbers in trackers and PROGRESS.
- Follow root AGENTS.md and 70-bot-coordination for assignment and review. This rule does not override owner/fleet authority.
