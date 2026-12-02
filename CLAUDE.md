@AGENTS.md

Quick reminders for Claude Code:
- **New or changed supplier file?** Follow the "Playbook: a new input format arrives" in AGENTS.md *before* editing code. Inspect the file, classify the change (A–D), implement format profiles, then run the baseline regression check (27 → 19 importable / 8 review).
- Don't guess conversions: anything uncertain becomes a Hungarian "Ellenőrizendő" issue.
- Keep `start.bat` in CRLF. After editing it, convert line endings and run it through `cmd /c` to confirm.
