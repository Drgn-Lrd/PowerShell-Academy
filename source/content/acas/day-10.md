# Day 10: Patches, IAVMs and what to fix first

**Goal:** turn a list of findings into a fix list by server and by fix, and put it in order using IAVM due dates, severity and exploitability.

**Time:** about 15 minutes reading, 25 minutes lab.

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

The **Vulnerability Summary** helps: one row per plugin, with how many hosts have it. Click a row to see the hosts.

### What first

A common order, unless your organization says otherwise:

1. **IAVAs by comply date**, nearest first. They're deadlines.
2. Then by **severity**, and within that by **exploit available** and **VPR**: a high with a public exploit beats a high without.
3. Then by **how many hosts** one fix covers: widespread fixes give the most for the effort.

And within any of these: things you can do now (a setting) before things that need a window and a reboot (a patch).

!!! abstract "Ticket it"
    One ticket per fix line, or one per notice: the IAVA number and dates, the plugin IDs, every affected server by name, the change you'll make, and the window. If the comply date can't be met, the ticket says so before the date, with the POA&M.

!!! success "Name it"
    "Patch the servers for 2026-A-0901" names nothing. "Install KB5035857 on LAB-SQL01" can be done, checked and proved.

!!! warning "Security"
    A missing credentialed scan can hide affected servers: a notice only "covers two servers" if every server in scope was scanned with credentials (Day 6). Check before you report a count.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, every finding a notice covers, by its cross reference, one line per host:

    ```bash
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative",
      "query": { "type": "vuln", "tool": "listvuln",
                 "filters": [ { "filterName": "xref", "operator": "=", "value": "IAVA|2026-A-0907" } ] }
    }' | jq -r '.response.results[] | [.dnsName, .ip, .pluginID, .pluginName] | @tsv'
    ```

    And a rough fix list: medium and up, grouped by solution, with the hosts each fix covers:

    ```bash
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative", "endOffset": 5000,
      "query": { "type": "vuln", "tool": "vulndetails",
                 "filters": [ { "filterName": "severity", "operator": "=", "value": "2,3,4" } ] }
    }' | jq -r '.response.results | group_by(.solution)[] |
        "\(.[0].solution)\n    plugins: \([.[].pluginID] | unique | join(", "))   hosts: \([.[].dnsName] | unique | join(", "))"'
    ```

    **On Windows**, with the Day 2 helpers:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    Get-AcasVuln -Filter @{ xref = 'IAVA 2026-A-0907' } | Select-Object -Property dnsName, ip, pluginID, pluginName
    Get-AcasVuln -Filter @{ severity = '2,3,4' } | Group-Object -Property solution |
        Select-Object -Property Count, @{ Name = 'Hosts'; Expression = { ($_.Group.dnsName | Sort-Object -Unique) -join ', ' } }, Name
    ```

    The lesson's example script (download below) builds the whole ordered fix list.

## Try it

In the [practice scan console](console.html):

1. Open **Lab servers › Notices** and read both notices: what they affect, and their dates.
2. In **Analysis > Vulnerabilities**, filter **Cross reference contains** `IAVA` and use the **Vulnerability List**. Which plugins carry a notice?
3. Change the filter to `2026-A-0901`. Which server does it cover?
4. Clear the filters, tick Critical, High and Medium, and use the **Vulnerability Summary**. Open each plugin's detail and read its **Solution**.

## Example

The first three lines of the fix list, in order:

```text
1. Install KB5035857 (restart)            900101 Critical   LAB-SQL01               IAVA 2026-A-0901, comply date passed
2. Update or remove LabZip (no restart)   900230 High       LAB-WEB01, LAB-WEB02    IAVA 2026-A-0907, comply in 20 days
3. Turn off 3DES and TLS 1.0 (restart)    42873, 104743     LAB-WEB01, LAB-WEB02    no notice; high, 210 days open
```

## Lab

1. Read the two notices. What does each affect, and when must each be fixed by?
2. Find every finding with an IAVA reference.
3. Which servers does IAVA 2026-A-0901 cover?
4. Group the medium-and-up findings by fix with the Vulnerability Summary. Which fix covers the most hosts?
5. Check the fix list isn't missing anything: was every server scanned with credentials? (Day 6.) What does that mean for the LabZip line?
6. In your notes, write the first three fix lines as tickets: the fix, the plugins, the servers by name, the IAVA and its date, and whether it needs a window and a restart.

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
