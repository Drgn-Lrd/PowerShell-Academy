# PowerShell, Month 3: Expert

**By the end:** your scripts are well documented, signed, safe to hand to someone else, easy to debug, and built so a mistake is caught before it reaches a server.

Everything here uses what's built into Windows PowerShell 5.1 on Windows Server 2022. Tools the team doesn't use day to day, like Git, GitHub and Pester, are in [After the course](#after-the-course-optional-extras) at the end.

## Day 1: Designing automation
- **Covers:** idempotency (safe to run twice), pre-flight checks, dry runs, plan then apply, rollback.
- **Lab:** redesign your Month 2 config-change script on paper with every check it should make.

## Day 2: Advanced parameters
- **Covers:** parameter sets, `[ValidateScript()]`, `[ValidateSet()]` and `[ValidatePattern()]`, pipeline binding by property name, argument completers so Tab offers valid values.
- **Lab:** give one of your Month 2 functions two parameter sets and Tab-completable server names.

## Day 3: Debugging
- **Covers:** breakpoints in the ISE and VS Code, `Set-PSBreakpoint` on lines, variables and commands, stepping through code, `Write-Debug` and `$DebugPreference`, reading `$Error[0]` and its `InvocationInfo` and `ScriptStackTrace`.
- **Lab:** find and fix three planted bugs in a sample script using only the debugger.

## Day 4: Proving it worked
- **Covers:** verification functions that read state back after a change and return pass or fail per server; `Test-` functions; comparing before and after snapshots with `Compare-Object`; all with built-in commands.
- **Lab:** write a verification function that proves a setting is in place on every named server, and run it before and after a change.

## Day 5: Script signing
- **Covers:** code signing certificates, `Set-AuthenticodeSignature`, `Get-AuthenticodeSignature`, timestamping, the AllSigned execution policy, what a signature does and doesn't prove.
- **Lab:** sign your module and see what happens when one character changes.

## Day 6: What defenders see
- **Covers:** script block logging, module logging, transcription, AMSI; writing scripts that are easy to audit.
- **Lab:** turn on logging in the lab, run your module, and read the event log entries it created.

## Day 7: Constrained Language Mode and application control
- **Covers:** Constrained Language Mode, AppLocker and WDAC, what breaks in your scripts and why.
- **Lab:** run your module under Constrained Language Mode and fix what fails.

## Day 8: Just Enough Administration (JEA)
- **Covers:** role capabilities, session configurations, letting someone run one task without full admin rights.
- **Lab:** build a JEA endpoint that only lets a user run the certificate check and restart IIS.

## Day 9: Secrets at scale
- **Covers:** SecretManagement vaults, keeping secrets out of logs, transcripts and error messages; what to do if a secret leaks.
- **Lab:** find a planted password in a script and its transcript, and move it into a vault.

## Day 10: Regular expressions, deeper
- **Covers:** named captures, lookaheads and lookbehinds, greedy vs lazy matching, `switch -Regex`, the `[regex]` class and its options; reading a regex someone else wrote, piece by piece.
- **Lab:** rewrite three string-method scripts with regex, and three regex scripts with string methods, and decide which version of each is clearer.

## Day 11: Regex for logs and config files
- **Covers:** `Select-String` with `-AllMatches` and `-Context` across many files, parsing IIS logs and event messages into objects, multi-line matches, safely changing values in config files with `-replace` and capture groups.
- **Lab:** turn a folder of sample IIS logs into a report of the top errors by URL, once with regex and once with string splitting.

## Day 12: CIM and WMI in depth
- **Covers:** CIM classes, WQL filters, CIM sessions (and DCOM for older machines), `Invoke-CimMethod`, finding the class you need with `Get-CimClass`.
- **Lab:** collect hardware, disk and service details from every named server over one set of CIM sessions.

## Day 13: Performance
- **Covers:** `Measure-Command`, why `+=` on arrays is slow, generic lists, filtering at the source, avoiding the pipeline in hot loops.
- **Lab:** speed up a slow sample script and measure the difference.

## Day 14: Parallel work
- **Covers:** background jobs, runspaces and runspace pools, throttling, collecting results and errors; how `ForEach-Object -Parallel` in PowerShell 7 compares.
- **Lab:** run a health check across the server list in parallel and compare times.

## Day 15: GUIs for coworkers
- **Covers:** Windows Forms front ends for scripts, STA mode, keeping the window responsive, when a GUI helps people avoid mistakes and when it just hides what's happening.
- **Lab:** put a window in front of one of your scripts so people pick from a list instead of typing values.

## Day 16: .NET, classes and enums
- **Covers:** .NET types and static methods, `Add-Type`, when to reach past cmdlets; defining your own classes and enums.
- **Lab:** check a remote site's TLS certificate using .NET classes, and model the result as a class.

## Day 17: Patterns for safe changes
- **Covers:** retries with limits, timeouts, confirmation prompts for risky steps, maintenance-window checks, automatic rollback, writing to the Windows event log.
- **Lab:** add retry and rollback to your config-change script and break it on purpose to prove rollback works.

## Day 18: Documenting your tools
- **Covers:** comment-based help for every function in a module (`.SYNOPSIS`, `.DESCRIPTION`, `.PARAMETER`, `.EXAMPLE`, `.INPUTS`, `.OUTPUTS`, `.NOTES`, `.LINK`); `about_` help topics for a module; `#region` blocks; a change history in the header; comments that explain why; checking it all with `Get-Help`.
- **Lab:** document every function in your module until `Get-Help` answers every question a new coworker would ask.

## Day 19: Reviewing and sharing tools
- **Covers:** a review checklist for bugs, safety and security; reading code written in unfamiliar styles; reviewing AI-written code; module versioning and an internal module repository on a file share.
- **Lab:** review a classmate's module with the checklist, then publish yours to a lab file-share repository and install it on another machine.

## Day 20: Capstone
- **Build:** pick a repetitive task from your own job and turn it into a signed, fully documented module with dry-run mode, logging, rollback, a verification step, a JEA endpoint for non-admins, and a per-server report.

## After the course: optional extras

Topics for anyone who wants to go further. They're useful in many shops but not part of the team's daily tools, so they sit outside the month.

- **Git and GitHub:** version control, commits as change history, pull requests as code review.
- **Pester:** unit tests for functions, and tests that check server state.
- **PSScriptAnalyzer and automated checks:** catching style and safety problems on every change.
- **Desired State Configuration:** declaring how a server should look instead of scripting the steps.
