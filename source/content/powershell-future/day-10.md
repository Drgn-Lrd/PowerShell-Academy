# Session 10: Keeping up

**Goal:** know where to find out what's coming in PowerShell, read release notes for what matters to your scripts, try new versions safely, and keep a simple habit so the team never falls far behind.

**Time:** about 35 minutes, including the exercise.

## Read

### PowerShell keeps changing

Windows PowerShell 5.1 is finished: it gets security fixes and nothing else. PowerShell 7 gets a new release every year or so, with patches in between, and each long-term support (LTS) release is supported for a limited time (Session 1). That's good news, with one catch: someone has to notice what changed and decide what it means for your scripts. This session is about making that a small, regular habit instead of a scramble when a version goes out of support.

### Where to look

Go to the source. Summaries, forum posts and AI answers are second-hand and often out of date:

| Source | What it tells you |
| --- | --- |
| **"What's new in PowerShell" pages** in Microsoft's documentation | The changes in each release, in plain words, with breaking changes listed |
| **Release notes** on the PowerShell project's GitHub releases page | Every change in every release and preview, including fixes |
| **The PowerShell support lifecycle page** | Which versions are supported, and until when |
| **The PowerShell team blog** | Announcements, plans and new modules from the people who build it |
| **The RFC repository** | Proposals for future changes, open for comment before they're decided |
| **Module release notes** (PSReadLine, PSResourceGet, SecretManagement and the rest) | Modules update on their own schedule, separately from PowerShell itself |

You don't need to read all of it. A few minutes a month on the first three is enough for most teams.

### Reading release notes for what matters

Release notes are long. Read them with your scripts in mind and look for four things:

1. **Breaking changes:** anything that makes an existing script behave differently. These come first.
2. **Deprecations:** things that still work but will go away. That's your warning to plan.
3. **Security fixes:** these decide how soon you update.
4. **New features that remove work:** a new parameter or operator that replaces a workaround in your scripts.

Everything else (internal changes, fixes for platforms you don't use) you can skip.

### Trying new versions safely

- **Preview releases** install side by side with the stable version, in their own folder (`C:\Program Files\PowerShell\7-preview`), so you can try a coming release on your lab machine without touching anything else.
- **Experimental features** are new behavior shipped switched off. `Get-ExperimentalFeature` lists them, and `Enable-ExperimentalFeature` turns one on for testing. Some later become normal behavior, which is often where breaking changes come from.
- **Update notifications:** PowerShell 7 tells you at startup when a newer version exists. The `POWERSHELL_UPDATECHECK` environment variable controls it (`Off`, `Default` or `LTS`); on servers it's usually set to `Off`, because updates arrive through your approved process.
- **Never on servers first.** New versions go to the lab, then to a few servers, then everywhere, through the same approved process as any other software (Session 1).

### Versions are not text

When you compare versions in a script, compare them as versions. As text, `'7.4.6'` sorts after `'7.4.10'` because `6` comes after `1`. Cast to `[version]` and PowerShell compares each part as a number.

!!! info "Automate it"
    Make the monthly check a script: which PowerShell version is on each server by name, compared with the version your team approved. The report tells you who's behind without anyone logging on to look, and it's the evidence when someone asks.

!!! success "Name it"
    "We're on PowerShell 7.4" is a claim about every server. Prove it with a per-server list, and record the version you approved and when. A server that didn't answer the check is unknown, not up to date.

!!! warning "Security"
    An unsupported version stops getting security fixes, and on a military-aligned network it becomes a scan finding. Watch the lifecycle page, plan the next LTS before the current one runs out, and install only approved versions from the approved source.

## Try it

The lab has a sample set of release notes, made up for practice. Pull out only the lines that need a decision:

```powershell
Select-String -Path C:\Lab\PS7\release-notes-sample.md -Pattern 'Breaking|Deprecated|Security' |
    Select-Object -Property LineNumber, Line
```

Now the per-server check. Which lab servers have PowerShell 7 at all?

```powershell
$servers = 'LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'
foreach ($server in $servers) {
    $pwsh = Invoke-Command -ComputerName $server -ScriptBlock { Test-Path -Path 'C:\Program Files\PowerShell\7\pwsh.exe' }
    [pscustomobject]@{ Server = $server; PowerShell7 = $pwsh }
}
```

None of them yet, which is what you'd expect before a planned rollout. And why versions need the cast:

```powershell
[version]'7.4.6' -lt [version]'7.4.10'
'7.4.6' -lt '7.4.10'
```

The first is `True`: 6 is less than 10. The second, compared as text, is `False`.

## Exercise

On your lab VM:

1. Find the "What's new" page for the newest PowerShell 7 release and the lifecycle page. Write down the newest LTS version and when it goes out of support.
2. Read that release's breaking changes and list any that touch your team's scripts. "None" is a fine answer if you checked.
3. Install the current preview side by side, run `$PSVersionTable` in it, and list its experimental features with `Get-ExperimentalFeature`.
4. Write `Get-PowerShellVersionReport -ComputerName -Approved`: for each server, whether PowerShell 7 is installed, which version (`(Get-Item 'C:\Program Files\PowerShell\7\pwsh.exe').VersionInfo.ProductVersion` inside `Invoke-Command`), and whether it's older than the approved `[version]`.
5. Set yourself a monthly reminder for a fifteen-minute check: lifecycle page, newest release notes, version report. Write the three steps in your team's wiki.
6. Look back over this course and pick one thing to bring to your team this month.

## Check yourself

1. What four things do you look for in release notes?

    ??? question "Answer"
        Breaking changes, deprecations, security fixes, and new features that remove work from your scripts.

2. Where do new versions go first?

    ??? question "Answer"
        The lab, then a few servers, then everywhere, through the approved process.

3. Why is `'7.4.6' -lt '7.4.10'` false?

    ??? question "Answer"
        As text, they're compared character by character, and 6 comes after 1. Cast to [version] to compare them as numbers.

4. What does `POWERSHELL_UPDATECHECK` control, and how is it usually set on servers?

    ??? question "Answer"
        Whether PowerShell 7 checks for newer versions at startup. On servers it's usually Off, because updates come through the approved process.

5. A server doesn't answer your version check. Is it up to date?

    ??? question "Answer"
        It's unknown. Follow it up by name until you have an answer.
