# Day 10: Patches, IAVMs and what to fix first

**Goal:** turn a list of findings into a fix list by server and by fix, and put it in order using IAVM due dates, severity and exploitability.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### IAVM notices

The DoD's **Information Assurance Vulnerability Management** (IAVM) program sends notices about vulnerabilities that DoD systems must deal with. There are three kinds:

- **IAVA** (alert): the most serious. Acknowledge by a date, and fix (comply) by a date, or have an approved **POA&M** (Plan of Action and Milestones, Day 14).
- **IAVB** (bulletin): less urgent, still tracked.
- **IAVT** (technical advisory): low risk, for awareness.

Each notice names the products and the fix, and plugins that detect it carry the notice in their cross references, like `IAVA #2026-A-0907`. That's how you go from "a notice came out" to "these servers have it" (and the capstone, Day 15, does exactly that).

The rules for acknowledging, reporting and tracking IAVMs are your organization's: who acknowledges, where compliance is reported, and how a POA&M is approved. This lesson is about the part ACAS does: finding which servers are affected and proving when they're fixed.

### From findings to fixes

Findings and fixes aren't one to one. One cumulative update can close a dozen plugins; one registry change can close one plugin on every web server; one uninstall can close a plugin that has five CVEs. So group findings by the **fix** (the plugin's solution) before you plan work:

1. One line per fix: what to do, which plugins it closes, on which servers by name.
2. Order the lines.
3. Each line becomes a change (or a step in one), with its servers as the checklist.

### What first

A common order, unless your organization says otherwise:

1. **IAVAs by comply date**, nearest first. They're deadlines.
2. Then by **severity**, and within that by **exploit available** and **VPR**: a high with a public exploit beats a high without.
3. Then by **how many hosts** one fix covers: widespread fixes give the most for the effort.

And within any of these: things you can do now (a setting) before things that need a window and a reboot (a patch).

!!! example "Three ways"
    Finding what a notice covers:

    - **Click:** Analysis > Vulnerabilities, filter **Cross References** = `IAVA|2026-A-0907` (or the plugin ID from the notice), tool **IP Summary**.
    - **Command:** `Get-AcasVuln -Filter @{ xref = 'IAVA 2026-A-0907' }`.
    - **At scale:** today's example script groups every finding by fix and puts the notices with due dates first.

!!! abstract "Ticket it"
    One ticket per fix line, or one per notice: the IAVA number and dates, the plugin IDs, every affected server by name, the change you'll make, and the window. If the comply date can't be met, the ticket says so before the date, with the POA&M.

!!! success "Name it"
    "Patch the servers for 2026-A-0901" names nothing. "Install KB5035857 on LAB-SQL01" can be done, checked and proved.

!!! info "Automate it"
    Grouping a few findings by hand is easy; grouping a whole network's isn't. A script that builds the fix list the same way every week gives everyone the same plan.

!!! warning "Security"
    A missing credentialed scan can hide affected servers: a notice only "covers two servers" if every server in scope was scanned with credentials (Day 6). Check before you report a count.

## Try it

The notices in the lab folder:

```powershell
Get-ChildItem -Path C:\Lab\ACAS\Notices
Get-Content -Path C:\Lab\ACAS\Notices\IAVA-2026-A-0901.txt
```

Which findings carry an IAVA reference?

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
Get-AcasVuln -Filter @{ xref = 'IAVA' } | Select-Object -Property dnsName, pluginID, xref, @{ Name = 'Severity'; Expression = { $_.severity.name } }
```

Everything this one notice covers:

```powershell
Get-AcasVuln -Filter @{ xref = 'IAVA 2026-A-0901' } | Select-Object -Property dnsName, ip, pluginID, pluginName
```

Group the medium-and-up findings by their fix:

```powershell
Get-AcasVuln -Filter @{ severity = '2,3,4' } |
    Group-Object -Property solution |
    Select-Object -Property Count, @{ Name = 'Hosts'; Expression = { ($_.Group.dnsName | Sort-Object -Unique) -join ', ' } }, Name |
    Format-List
```

## Example script

```powershell
<#
    ACAS Day 10 example: a fix list, grouped by fix and put in order.

    Groups findings by their solution: one line per fix, with the plugins it
    closes, the servers it's on, any IAVA, the worst severity and whether an
    exploit is public. IAVA items come first, then by severity, exploit and
    the number of servers.
#>
param(
    # 2 = Medium and up
    [ValidateRange(1, 4)]
    [int]$MinSeverity = 2
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$rows = Get-AcasVuln -Filter @{ severity = ($MinSeverity..4) -join ',' }

$fixes = foreach ($group in $rows | Group-Object -Property solution) {
    $worst = ($group.Group | ForEach-Object { [int]$_.severity.id } | Measure-Object -Maximum).Maximum
    $iava = ($group.Group.xref | Where-Object { $_ -match 'IAVA' } | Sort-Object -Unique) -join ', '
    [pscustomobject]@{
        Fix      = $group.Name
        Plugins  = ($group.Group.pluginID | Sort-Object -Unique) -join ', '
        Servers  = ($group.Group.dnsName | ForEach-Object { $_.Split('.')[0].ToUpper() } | Sort-Object -Unique) -join ', '
        IAVA     = $iava
        Severity = $worst
        Exploit  = [bool]($group.Group | Where-Object exploitAvailable -eq 'Yes')
    }
}

$fixes |
    Sort-Object -Property @{ Expression = { [bool]$_.IAVA }; Descending = $true }, @{ Expression = 'Severity'; Descending = $true },
        @{ Expression = 'Exploit'; Descending = $true }, @{ Expression = { $_.Servers.Split(',').Count }; Descending = $true } |
    Format-List -Property Fix, Plugins, Servers, IAVA, Severity, Exploit
```

## Lab

1. Read the two notices. What does each affect, and when must each be fixed by?
2. Find every finding with an IAVA reference. Which servers does IAVA 2026-A-0901 cover?
3. Group the medium-and-up findings by fix. Which fix closes the most findings?
4. Run the example script (`C:\Lab\Scripts\day-10-Get-FixList.ps1`). Do you agree with its order? What would you move, and why?
5. Check the order isn't missing anything: was every server in it scanned with credentials? (Day 6.) What does that mean for the LabZip line?
6. Write the first three fix lines as tickets: the fix, the plugins, the servers by name, the IAVA and its date, and whether it needs a window and a reboot.

## Check yourself

1. What's the difference between an IAVA, an IAVB and an IAVT?

    ??? question "Answer"
        An IAVA is the most serious, with acknowledge and comply dates. An IAVB is less urgent but tracked. An IAVT is a low-risk advisory.

2. How do you find which servers an IAVA covers in ACAS?

    ??? question "Answer"
        Filter on the cross reference (the IAVA number) or the plugin IDs the notice names.

3. Why group findings by fix instead of working plugin by plugin?

    ??? question "Answer"
        One fix (an update, a setting, an uninstall) often closes several plugins or the same plugin on many servers.

4. What can make a notice look like it covers fewer servers than it does?

    ??? question "Answer"
        Servers whose scans weren't credentialed, or that aren't in scan scope at all.
