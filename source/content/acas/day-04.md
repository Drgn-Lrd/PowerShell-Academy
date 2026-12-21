# Day 4: Scan policies and plugins

**Goal:** know what a plugin, a plugin family and a scan policy are, pick the right policy for the job, and read what a scan will do before it runs.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Plugins

A **plugin** is one check. Each has an ID, a name, a family, a severity, and text that says what it found and how to fix it. Plugin 19506 reports how the scan itself ran; plugin 42873 reports weak 3DES ciphers; a plugin for a missing Windows update reports the update. Tenable publishes a page for every plugin, and the plugin feed is updated almost every day, which is why a server can pick up new findings without anything on it changing.

Plugins are grouped into **families**: Windows, Windows : Microsoft Bulletins, Web Servers, Databases, Service detection, Settings, Policy Compliance and so on.

### Templates and policies

A **policy** says how to scan: which plugin families to run, which ports, how hard to try, whether to use credentials, and (for compliance scans) which audit file. Policies start from a **template**. Three you'll meet:

| Template | What it's for |
| --- | --- |
| Host Discovery | Which addresses are alive and which ports are open. No vulnerability checks. |
| Basic Network Scan | A full vulnerability scan. With credentials, the one you'll run most. |
| SCAP and OVAL Auditing, or a policy with audit files | Compliance: settings checked against a benchmark like a STIG. |

A **scan** puts it together: a policy, the targets (asset lists or IPs), the credentials, and a schedule.

### Don't edit the shared policies

Policies are usually set up by the ACAS administrators to match your organization's requirements, and many scans share them. Changing one changes every scan that uses it, and a policy that quietly stops running a family of plugins is how findings vanish without being fixed. If a policy doesn't fit, ask for a new one.

### Read a scan before it runs

Before you launch or schedule a scan, check three things: the **policy** (is it the right kind of scan?), the **targets** (exact servers, Day 3), and the **credentials** (Day 5). Most "the scan missed it" problems are one of these three.

!!! example "Three ways"
    Finding out what a scan does:

    - **Click:** open the scan under **Scans > Active Scans** and read its Policy, Targets and Credentials tabs; open the policy under **Scans > Policies**.
    - **Command:** `/rest/scan` with `fields=name,policy,assets,credentials,schedule`, then `/rest/policy/<id>`.
    - **At scale:** a script that lists every scan with its policy, asset lists and schedule in one table you can attach to a scope review.

!!! abstract "Ticket it"
    When you ask for a scan or a change to one, name the policy by name and ID, the asset list, and why. "Please scan LAB-SQL01 with Lab - DISA STIG audit (23), asset list Lab servers (11), after the rebuild" can be done without a phone call.

!!! success "Name it"
    A scan's targets are only as good as its asset lists. When you read a scan, read its asset lists down to the server names.

!!! info "Automate it"
    A table of every scan with its policy and targets turns "are we scanning everything with the right policy?" from an afternoon in the console into a minute.

!!! warning "Security"
    Some plugins can disrupt fragile systems; that's why policies use **safe checks**. Don't ask for unsafe checks or extra plugin families on production servers without the ACAS team and the system owner agreeing first.

## Try it

The policies you can see:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
(Invoke-AcasApi -Path 'policy?fields=name,description,policyTemplate').usable |
    Select-Object -Property id, name, @{ Name = 'Template'; Expression = { $_.policyTemplate.name } }
```

What each one runs:

```powershell
foreach ($id in '21', '22', '23') {
    Invoke-AcasApi -Path "policy/$($id)?fields=name,families,auditFiles" |
        Select-Object -Property id, name, families, @{ Name = 'AuditFile'; Expression = { $_.auditFiles.name } }
}
```

A plugin, the way its page reads:

```powershell
Invoke-AcasApi -Path 'plugin/42873' | Select-Object -Property id, name, riskFactor, synopsis, solution
Invoke-AcasApi -Path 'plugin/19506' | Select-Object -Property id, name, @{ Name = 'Family'; Expression = { $_.family.name } }, synopsis
```

The scans, with their policy, targets and schedule:

```powershell
(Invoke-AcasApi -Path 'scan?fields=name,policy,assets,credentials,schedule').usable |
    Select-Object -Property name, @{ Name = 'Policy'; Expression = { $_.policy.name } },
        @{ Name = 'Targets'; Expression = { $_.assets.name -join ', ' } },
        @{ Name = 'Repeat'; Expression = { $_.schedule.repeatRule } }
```

## Example script

```powershell
<#
    ACAS Day 4 example: one table of every scan and what it does.

    For each scan: its policy, the asset lists it targets (and the hosts in
    them), whether it has credentials, and its schedule. Attach the output to
    a scope review or a request for a new scan.
#>
. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$scans = (Invoke-AcasApi -Path 'scan?fields=name,policy,assets,ipList,credentials,schedule').usable

foreach ($scan in $scans) {
    # The hosts in each asset list the scan targets
    $hosts = foreach ($asset in $scan.assets) {
        $list = Invoke-AcasApi -Path "asset/$($asset.id)?fields=definedIPs,definedDNSNames"
        $list.definedIPs, $list.definedDNSNames | Where-Object { $_ }
    }
    [pscustomobject]@{
        Scan        = "$($scan.id) $($scan.name)"
        Policy      = $scan.policy.name
        Hosts       = (@($hosts) + @($scan.ipList) | Where-Object { $_ }) -join ','
        Credentials = if ($scan.credentials) { $scan.credentials.name -join ', ' } else { 'NONE' }
        Schedule    = if ($scan.schedule.repeatRule) { $scan.schedule.repeatRule } else { 'on demand' }
    }
}
```

## Lab

1. List the policies. Which one is for compliance, and which audit file does it use?
2. Compare the families of policies 21 and 22. Which one would never report a missing patch, and why?
3. Read plugin 42873. What does it look for, and what's the fix?
4. List the scans with their policy, targets and schedule. Which scan runs weekly, and on what day?
5. Run the example script (`C:\Lab\Scripts\day-04-Get-ScanPlan.ps1`). Which scan has no credentials, and does that matter for what it's for?
6. On your organization's Tenable.sc (if you have an account), find the policy your weekly scan uses and read its families. Who would you ask to change it?
7. Write a scan request for LAB-SQL01 using the format in the Ticket it box.

## Check yourself

1. What's the difference between a plugin, a policy and a scan?

    ??? question "Answer"
        A plugin is one check. A policy says how to scan (which plugins, credentials, audit files). A scan combines a policy with targets, credentials and a schedule.

2. Why can a server get new findings when nothing on it changed?

    ??? question "Answer"
        The plugin feed is updated almost every day with checks for newly found problems.

3. Why shouldn't you edit a shared policy?

    ??? question "Answer"
        Every scan that uses it changes too, and a policy that stops running some plugins hides findings without fixing them.

4. Which three things do you check before launching a scan?

    ??? question "Answer"
        The policy, the targets and the credentials.
