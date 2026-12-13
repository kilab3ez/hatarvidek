---
name: cursor-reset
description: Restore the Windows mouse pointer when it becomes invisible after computer use.
---

# Cursor Reset

When the user says the pointer disappeared or asks to reset it, immediately run the bundled script. Do not search history, browse for fixes, change cursor colors, or run diagnostic commands first.

From the repository root, execute this single command:

```powershell
powershell -NoProfile -File .\skills\cursor-reset\scripts\reset-cursor.ps1
```

The script asks Windows to reload the current cursor scheme and broadcasts the change. If it reports success, acknowledge briefly and stop. If it fails, report the exact error; do not try unrelated settings or elevated commands without the user's direction.
