# PowerShell, Month 1: Beginner

**By the end:** you can read a script top to bottom, including the shorter styles other people write in, run commands safely, find your own answers with Get-Help, and pull a report from a list of named servers.

Baseline: Windows PowerShell 5.1, which ships with Windows Server 2022. Lessons note where PowerShell 7 differs.

## Day 1: Why PowerShell, and why automate
- **Covers:** what PowerShell is; the real cost of doing things by hand (time, typos, forgotten servers); more than one way to do a job (moving a file with `Move-Item`, `move`, robocopy or a pipeline), and how aliases differ from that (same way, different spelling).
- **Lab:** time yourself checking one setting on three lab servers by hand, then watch the one-line command that does it.

## Day 2: Setting up safely
- **Covers:** Windows PowerShell 5.1 vs PowerShell 7; console, ISE and VS Code; Tab completion vs Ctrl+Space menus; running as yourself vs as administrator; why labs stay off production.
- **Lab:** open each host, check `$PSVersionTable`, and set up VS Code with the PowerShell extension.

## Day 3: Commands are verbs and nouns
- **Covers:** verb-noun naming, approved verbs, aliases and why scripts avoid them, `Get-Command`; letting Show-Command and the ISE's Commands add-on build a command for you.
- **Lab:** find every command that works with services, processes and certificates without searching the web.

## Day 4: Get-Help is your best friend
- **Covers:** `Get-Help`, `-Examples`, `-Online`, about_ topics; `Update-Help`, and `Save-Help` for networks without internet access.
- **Lab:** answer five questions using only help.

## Day 5: Reading command syntax
- **Covers:** named, positional and switch parameters; mandatory vs optional; common parameters; `-WhatIf` and `-Confirm` as safety nets.
- **Lab:** read three syntax blocks and predict what each command will do, then run them with `-WhatIf`.

## Day 6: The pipeline passes objects, not text
- **Covers:** what an object is, why `|` hands whole objects along, and how that differs from text-based shells.
- **Lab:** chain `Get-Service` into other commands and explain each step.

## Day 7: Get-Member shows what an object holds
- **Covers:** properties, methods and type names; discovering what you can ask for.
- **Lab:** find the property that holds a certificate's expiry date.

## Day 8: Select, sort and measure
- **Covers:** `Select-Object`, `Sort-Object`, `Measure-Object`, calculated properties.
- **Lab:** list the five largest files in a folder tree with their sizes in MB, and the folder's total.

## Day 9: Filtering
- **Covers:** `Where-Object`, comparison inside filters, and "filter left" (filter as early as possible).
- **Lab:** find stopped services set to start automatically.

## Day 10: Formatting and output
- **Covers:** `Format-Table`, `Format-List`, why formatting goes last; `Out-File`, `Export-Csv`, `ConvertTo-Html`.
- **Lab:** produce the same service report as a table on screen, a CSV and an HTML page.

## Day 11: Providers and drives
- **Covers:** the file system, registry and `Cert:` drives; `Cert:\LocalMachine\My` and what a thumbprint is.
- **Lab:** list the certificates on a lab server with their subject, thumbprint and expiry date.

## Day 12: Files and folders
- **Covers:** `Test-Path`, `New-Item`, `Copy-Item`, `Move-Item`, `Rename-Item`, `Remove-Item`; `Join-Path` and `Split-Path`; moving files four ways (`Move-Item`, `cmd /c move`, robocopy `/MOV`, `Get-ChildItem` piped to `Move-Item`); checking a copy is identical with `Get-FileHash`; the aliases you'll see (`cp`, `mv`, `del`, `md`).
- **Lab:** move files all four ways, copy a folder and verify it by hash, then rewrite alias-heavy commands with full names.

## Day 13: Variables and strings
- **Covers:** variables, basic types, single vs double quotes, variable expansion, here-strings.
- **Lab:** build a report header that includes the date and the server name.

## Day 14: Arrays and hashtables
- **Covers:** collections, indexing, adding items, key/value lookups.
- **Lab:** load a list of exact server names from a text file and look up each one's role in a hashtable.

## Day 15: Comparisons and decisions
- **Covers:** `-eq`, `-ne`, `-gt`, `-like`, `-match`, `-contains`, `-in`, `-and`, `-or`, `-not`; `if`, `elseif`, `else` and `switch`.
- **Lab:** label each certificate on a lab server OK, Warning (expires within 60 days) or Expired.

## Day 16: Loops
- **Covers:** `foreach`, `ForEach-Object`, `for` and `while`, and when to use each.
- **Lab:** loop over the server list and report on each name.

## Day 17: Your first script
- **Covers:** saving and running a `.ps1`; execution policy and what it is not (it's not a security boundary); comments: `#` lines, `<# #>` blocks, `#region`, and comments that explain why rather than what; a header with author and change history; comment-based help (`.SYNOPSIS`, `.DESCRIPTION`, `.PARAMETER`, `.EXAMPLE`, `.NOTES`) so `Get-Help` works on your script.
- **Lab:** turn the certificate check from Days 11 to 16 into one heavily commented script with a help block, then read its help with `Get-Help -Full`.

## Day 18: Reading someone else's script
- **Covers:** a guided, line-by-line read of a heavily commented work-style script; spotting the parameters, the main loop, the safety checks and the output; a table of the same commands written in different styles (aliases, `?` and `%`, `$PSItem`, `.Where()`, positional parameters).
- **Lab:** annotate a short script, explain what it would change before running it, and rewrite an alias-heavy one-liner in full.

## Day 19: Working with remote computers
- **Covers:** WinRM, `Invoke-Command`, `Enter-PSSession`, PSSessions; keeping a file of exact server names to target.
- **Lab:** run one read-only command against every server on the lab list and see which names failed.

## Day 20: Capstone
- **Build:** an inventory script that reads a list of exact server names, collects OS version, uptime, C: space and certificate expiry from each, writes a CSV and a text summary, and lists any server that didn't answer.
