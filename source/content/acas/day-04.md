# Day 4: Scan policies and plugins

**Goal:** know what a plugin, a plugin family and a scan policy are, pick the right policy for the job, and read what a scan will do before it runs.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

### Plugins

A **plugin** is one check. Each has an ID, a name, a family, a severity, and text that says what it found and how to fix it. Plugin 19506 reports how the scan itself ran; plugin 42873 reports weak 3DES ciphers; a plugin for a missing Windows update reports the update. Tenable publishes a page for every plugin, and the plugin feed is updated almost every day, which is why a server can pick up new findings without anything on it changing.

Plugins are grouped into **families**: Windows, Windows : Microsoft Bulletins, Web Servers, Databases, Service detection, Settings, Policy Compliance and so on. In the console, a finding's detail shows its plugin's family, synopsis and solution.

### Templates and policies

A **policy** says how to scan: which plugin families to run, which ports, how hard to try, whether to use credentials, and (for compliance scans) which audit file. Policies start from a **template**, and they're listed under **Scans > Policies**. Three you'll meet:

| Template | What it's for |
| --- | --- |
| Host Discovery | Which addresses are alive and which ports are open. No vulnerability checks. |
| Basic Network Scan | A full vulnerability scan. With credentials, the one you'll run most. |
| SCAP and OVAL Auditing, or a policy with audit files | Compliance: settings checked against a benchmark like a STIG. |

A **scan** (under **Scans > Active Scans**) puts it together: a policy, the targets (asset lists or addresses), the credential, and a schedule.

### Don't edit the shared policies

Policies are usually set up by the ACAS administrators to match your organization's requirements, and many scans share them. Changing one changes every scan that uses it, and a policy that quietly stops running a family of plugins is how findings vanish without being fixed. If a policy doesn't fit, ask for a new one.

### Read a scan before it runs

Before you launch or schedule a scan, check three things: the **policy** (is it the right kind of scan?), the **targets** (exact servers, Day 3), and the **credential** (Day 5). Most "the scan missed it" problems are one of these three.

!!! abstract "Ticket it"
    When you ask for a scan or a change to one, name the policy by name and ID, the asset list, and why. "Please scan LAB-SQL01 with Lab - DISA STIG audit (23), asset list Lab servers (11), after the rebuild" can be done without a phone call.

!!! success "Name it"
    A scan's targets are only as good as its asset lists. When you read a scan, read its asset lists down to the server names.

!!! warning "Security"
    Some plugins can disrupt fragile systems; that's why policies use **safe checks**. Don't ask for unsafe checks or extra plugin families on production servers without the ACAS team and the system owner agreeing first.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, one table of every scan with its policy, targets, credential and schedule, to attach to a scope review:

    ```bash
    acas 'scan?fields=name,policy,assets,credentials,schedule' | jq -r '
      .response.usable[] |
      [.id, .name, .policy.name, ([.assets[].name] | join("; ")),
       (if (.credentials | length) > 0 then "credentialed" else "NO CREDENTIAL" end),
       (.schedule.repeatRule // "on demand")] | @tsv'

    acas 'policy/23?fields=name,families,auditFiles' | jq '.response | {name, families, audit: [.auditFiles[].name]}'
    acas plugin/42873 | jq '.response | {id, name, riskFactor, synopsis, solution}'
    ```

    **On Windows**, with the Day 2 helpers:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    (Invoke-AcasApi -Path 'scan?fields=name,policy,assets,credentials,schedule').usable |
        Select-Object -Property name, @{ Name = 'Policy'; Expression = { $_.policy.name } },
            @{ Name = 'Targets'; Expression = { $_.assets.name -join ', ' } },
            @{ Name = 'Repeat'; Expression = { $_.schedule.repeatRule } }
    ```

    The lesson's example script (download below) adds the hosts in each asset list.

## Try it

In the [practice scan console](console.html):

1. Open **Scans > Policies**. Click each policy and read its template, families and audit file.
2. Open **Scans > Active Scans**. For each scan, read its policy, targets, credential and schedule.
3. Open **Analysis > Vulnerabilities**, filter **Plugin ID** `42873`, and open one finding. Read its family, synopsis and solution.

## Example

A scan read the way you'd check it before it runs:

```text
Scan 31, Lab servers - weekly credentialed
  Policy:      Lab - Basic Network Scan (credentialed), ID 21   right kind: full vulnerability scan
  Targets:     asset list Lab servers (11)                      check the list down to names (Day 3)
  Credential:  Lab SMB - svc-acas-scan                          yes (Day 5 checks it can log in)
  Schedule:    every Saturday at 02:00
```

## Lab

1. Open **Scans > Policies**. Which policy is for compliance, and which audit file does it use?
2. Compare policies 21 and 22. Which one would never report a missing patch, and why?
3. Find plugin 42873 in Analysis and open one finding. What does it look for, and what's the fix?
4. Open **Scans > Active Scans**. Which scan runs weekly, and on what day?
5. Which scan has no credential, and does that matter for what it's for?
6. In your notes, write a scan request for LAB-SQL01 using the format in the Ticket it box.

## Check yourself

1. What's the difference between a plugin, a policy and a scan?

    ??? question "Answer"
        A plugin is one check. A policy says how to scan (which plugins, credentials, audit files). A scan combines a policy with targets, a credential and a schedule.

2. Why can a server get new findings when nothing on it changed?

    ??? question "Answer"
        The plugin feed is updated almost every day with checks for newly found problems.

3. Why shouldn't you edit a shared policy?

    ??? question "Answer"
        Every scan that uses it changes too, and a policy that stops running some plugins hides findings without fixing them.

4. Which three things do you check before launching a scan?

    ??? question "Answer"
        The policy, the targets and the credential.
