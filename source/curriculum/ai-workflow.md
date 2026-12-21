# AI in your workflow

**Format:** a short, self-paced course, not a month of lunches. Seven sessions, each about 30 to 45 minutes, with one exercise each. Once people see where AI helps, it gets easy quickly, so the course spends most of its time on rules and judgment.

**By the end:** you use an AI assistant to read, write, document and troubleshoot faster, without putting anything sensitive into it and without trusting its output blindly.

## Session 1: What AI is good and bad at
- **Covers:** where assistants save time (explaining code, first drafts, summaries) and where they fail (made-up commands and parameters, outdated facts, confident wrong answers).
- **Exercise:** ask an assistant for a PowerShell command, then check every parameter against `Get-Help`.

## Session 2: Rules first: what never goes in
- **Covers:** use only the AI tools your organization approves, and follow its policy. Never paste passwords, keys, real server names, IP addresses, internal URLs, controlled or classified information, or anyone's personal data. How to sanitize a script or log before asking.
- **Exercise:** sanitize a sample script and log so they're safe to share.

## Session 3: Reading and explaining scripts
- **Covers:** asking for a line-by-line explanation of a sanitized script; using AI as a study partner for the PowerShell courses.
- **Exercise:** have an assistant explain a script from PowerShell Month 1, then check its explanation against the comments.

## Session 4: Writing scripts with AI
- **Covers:** describing requirements clearly (inputs, outputs, safety checks, `-WhatIf`); treating output as a draft you own; reviewing, testing in the lab, and running with `-WhatIf` first.
- **Exercise:** have an assistant draft a small read-only report script, then review and fix it using the Month 3 review checklist.

## Session 5: Documentation and Redmine notes
- **Covers:** turning your own rough notes into clear ticket notes, runbooks and change summaries. You still write the exact server names yourself, from your own list.
- **Exercise:** turn a messy change log into a clean Redmine close-out note.

## Session 6: Troubleshooting
- **Covers:** explaining error messages, spotting patterns in sanitized logs, listing likely causes to test, and why you confirm each one yourself.
- **Exercise:** work a planted IIS error with an assistant and record what it got right and wrong.

## Session 7: Building the habit
- **Covers:** keeping a personal prompt library, a pre-paste checklist, and knowing when not to use AI.
- **Exercise:** write three prompts you'll reuse at work and the checklist you'll run before pasting anything.
