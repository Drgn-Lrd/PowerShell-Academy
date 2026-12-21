# Session 6: Troubleshooting

**Goal:** use an assistant to read error messages, spot patterns in sanitized logs and list likely causes, while you gather the facts and confirm every cause yourself.

**Time:** about 40 minutes, including the exercise.

## Read

### A good partner, a bad witness

When something breaks, an assistant is useful in three ways: it explains an error message in plain words, it notices patterns in a pile of log lines, and it suggests causes you hadn't thought of. What it can't do is see your server. Every cause it names is a **guess to test**, never a finding. The finding is what you saw when you tested it.

That's the whole session in one line: **it suggests, you check.**

### Gather first, then ask

An assistant can only reason about what you give it, and a vague question gets a generic answer ("check the logs, restart IIS"). Before you ask, collect:

| Fact | Where it comes from |
| --- | --- |
| The exact error text and code | The browser, `Invoke-WebRequest`, the event log |
| When it started, and what changed then | The ticket history, change records, `Get-WinEvent` times |
| Where it happens and where it doesn't | Each server by name, each URL, each user |
| What you already tried, and what happened | Your own notes |

"Where it doesn't happen" is often the most useful line: if one page fails and the rest of the site works, the cause is in what that page does differently.

### A good request

Sanitize everything (Session 2). Then:

```text
I'm troubleshooting an IIS 10 site on Windows Server 2022.
One page returns HTTP 500. The rest of the site returns 200.
It started after a change that moved an app's files to a new server build.
Application event 1309 says (sanitized):
  Exception type: DirectoryNotFoundException
  Could not find a part of the path 'D:\AppAudit\audit-YYYYMMDD.log'
  at Vendor.AuditModule.OnBeginRequest
List the most likely causes, most likely first, and for each one give
a read-only check I can run to confirm or rule it out.
Don't suggest any change until I've confirmed a cause.
```

Two parts of that request do the heavy lifting: **"read-only check for each cause"** turns guesses into tests, and **"don't suggest any change until I've confirmed"** stops it jumping to a fix.

### Check what comes back

Expect a ranked list. Work it like any other list of suspects:

- **Run each check yourself**, in the order that's cheapest and safest, not only the order it gave.
- **Write down what each check showed**, including the ones that ruled a cause out. That's your ticket note later.
- **Watch for made-up details.** Assistants invent registry keys, config settings and cmdlet parameters that sound right. Check each against `Get-Help`, the config file itself, or Microsoft's documentation before you rely on it.
- **Watch for fixes that hide the problem.** "Give the app pool identity full control of D:" makes the error go away and opens a security hole. The real fix matches the cause: here, the folder the module expects doesn't exist on the new build.

### Patterns in logs

Assistants are good at "what's different about these lines?" Give it a sanitized sample with the timestamps, status codes and URLs, and ask what stands out. Then confirm the pattern with PowerShell across the **whole** log, because a sample can mislead in both directions.

!!! warning "Security"
    Logs and event messages are full of server names, addresses, user names, URLs and sometimes tokens or connection strings. Sanitize them before they go anywhere, and read the result yourself: automated replacement only catches the patterns you thought of. And never paste a dump file, a memory capture or a whole log folder into an assistant: they can contain secrets you'd never spot.

## Try it

First, the facts. One page fails on LAB-WEB01: get the error the page gives and the matching event from the Application log:

```powershell
try {
    Invoke-WebRequest -Uri http://LAB-WEB01/legacy/report.aspx -UseBasicParsing -ErrorAction Stop
} catch {
    $_.Exception.Message
}
$event = Get-WinEvent -ComputerName LAB-WEB01 -FilterHashtable @{ LogName = 'Application'; Id = 1309 } -MaxEvents 1
$event.Message
```

Now make it safe to share. Replace the server name, the app name and the path before anything leaves your machine:

```powershell
# Ask for the page once, so its error is in the log
try { $null = Invoke-WebRequest -Uri http://LAB-WEB01/legacy/report.aspx -UseBasicParsing -ErrorAction Stop } catch { }
$event = Get-WinEvent -ComputerName LAB-WEB01 -FilterHashtable @{ LogName = 'Application'; Id = 1309 } -MaxEvents 1
$event.Message -replace 'LAB-[A-Z]+\d+', 'SERVER01' `
               -replace 'Lab\.Legacy', 'Vendor' `
               -replace 'LegacyAudit', 'AppAudit' `
               -replace '\d{8}', 'YYYYMMDD'
```

That sanitized text is what goes in the request. The assistant will most likely put "the folder doesn't exist" near the top, and suggest `Test-Path` as the check. You run the check yourself:

```powershell
Invoke-Command -ComputerName LAB-WEB01 -ScriptBlock { Test-Path -Path D:\LegacyAudit }
```

`False` confirms it. Note that the confirmation came from the server, not from the assistant.

## Exercise

1. Pick a lab problem: the failing legacy page above, or another one from the IIS or Sysadmin labs.
2. Gather the four kinds of fact in the table: the exact error, when it started, where it happens and doesn't, and what you tried.
3. Sanitize everything, then ask your approved assistant for likely causes, each with a read-only check, and no fixes yet.
4. Run each check yourself. Record what it showed, including the causes you ruled out.
5. Score the answer: which causes were right, which were wrong, and did it invent any setting, parameter or command? Check each against `Get-Help` or the documentation.
6. Write the ticket note: symptom, the cause you confirmed and how, the fix, and the check that proves it's fixed, on each server by name.

## Check yourself

1. The assistant lists five possible causes. What are they, until you've checked them?

    ??? question "Answer"
        Guesses to test. A cause becomes a finding only when your own check on the server confirms it.

2. Why ask for a read-only check with each cause?

    ??? question "Answer"
        It turns the list into safe tests you can run before changing anything, and it gives you evidence for the ticket.

3. The assistant suggests giving the app pool identity full control of the whole drive. What's wrong with that?

    ??? question "Answer"
        It hides the problem and opens a security hole. The fix should match the confirmed cause, like creating the one folder the module expects with only the rights it needs.

4. Why confirm a log pattern with PowerShell across the whole log?

    ??? question "Answer"
        The sample you shared might not be typical. Counting across the whole log shows whether the pattern is real.
