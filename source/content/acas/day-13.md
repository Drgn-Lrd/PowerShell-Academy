# Day 13: False positives and accepted risk

**Goal:** tell a false positive from a leftover and from a real finding you can't fix yet, gather the evidence for each, and use the right process: fix, recast, or accept risk.

**Time:** about 15 minutes reading, 35 minutes lab.

## Read

### "It's a false positive"

People say it about findings they don't want to fix. Sometimes they're right. More often the finding is one of these:

| What it really is | Example | What to do |
| --- | --- | --- |
| **Real, fixable** | An old program really is installed. | Fix it. |
| **A leftover** | The program was removed, but its registry entry wasn't, and the plugin reads the version from there. | Clean up the leftover (that's a fix), and re-scan. |
| **Real, can't fix yet** | A vendor app needs the old component until its next release. | Accept the risk, for a limited time, with approval and a plan (a POA&M, Day 14). |
| **A true false positive** | The plugin's detection is wrong for this server, and you can show why. | Ask for a recast or false-positive rule, with the evidence. |

The plugin output is where you start every time (Day 8): what did the scanner see, where, and how did it decide?

### Evidence

"It's not installed" isn't evidence. These are:

- The **path in the plugin output** doesn't exist on the server (`Test-Path`).
- The **version** the plugin reports differs from the real file's version, and you show both.
- The **service on that port** is something else, and you show what answers.
- The vendor's statement that this build has the fix, with a link to it.

Paste it as text in the ticket, with the commands you ran.

### Recast and accept risk

Tenable.sc has two kinds of rule:

- A **recast risk rule** changes a finding's severity for a host (or many), for example to Info for a false positive.
- An **accept risk rule** hides a finding from the usual views, for a host and port, until a date.

Both need a reason in the comments, both should expire, and in most organizations both need approval from the people responsible for the system's security (the ISSO or ISSM), often outside ACAS. Your role may not be allowed to create them at all; then you send the request, with the evidence, to whoever can.

A rule never fixes anything. It records a decision. An accepted risk with no end date and no plan is just a hidden finding.

!!! example "Three ways"
    Accepting the risk of a finding for a time:

    - **Click:** select the finding in the Vulnerability Detail List and choose **Accept Risk**, with the host, port, comments and expiration. Or ask whoever can.
    - **Command:** `POST /rest/acceptRiskRule` with the plugin, host, port, comments and `expires`.
    - **At scale:** the same request built by a script from a list of hosts, so every host gets the same reason and end date, after one approval.

!!! abstract "Ticket it"
    For a false positive or leftover: the plugin output, your evidence (commands and results), and the fix or rule. For accepted risk: who approved it, why it can't be fixed now, what reduces the risk meanwhile, the end date, and the plan (POA&M). The rule's ID goes in the ticket, and the ticket number in the rule's comments.

!!! success "Name it"
    Rules are per host and port. An approval for LAB-SQL01 port 1433 says nothing about any other server; check the rule names exactly what was approved.

!!! warning "Security"
    Never accept risk or recast a finding just to make a report or a dashboard look better. Assessors read the rules, their reasons and their dates. When a rule expires, the finding comes back: that's the point.

## Try it

LAB-SQL01's LabReader finding. What did the scanner see?

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
(Get-AcasVuln -Filter @{ pluginID = '900301' }).pluginText
```

Check the evidence on the server: is the program there?

```powershell
Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
    Test-Path -Path 'C:\Program Files\LabReader'
    Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' |
        Where-Object DisplayName -like 'LabReader*' |
        Select-Object -Property DisplayName, DisplayVersion, InstallLocation
}
```

The folder is gone but the uninstall entry is still there: a leftover. Remove the entry (preview first), and re-scan:

```powershell
Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
    Remove-Item -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\LabReader' -WhatIf
}
Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
    Remove-Item -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\LabReader'
}
$rescan = C:\Lab\Scripts\day-07-Start-HostRescan.ps1 -ComputerName LAB-SQL01
Get-AcasVuln -ScanResultId $rescan.ScanResult -Filter @{ severity = '2,3,4' } | Select-Object -Property pluginID, pluginName
```

The self-signed certificate on SQL Server's port 1433 is real: SQL Server makes its own certificate when it hasn't been given one. Say the fix (a certificate from your CA) waits for the database team's next window, and the system owner approves accepting it until then. The request:

```powershell
$rule = Invoke-AcasApi -Path acceptRiskRule -Method POST -Body @{
    repositories = @( @{ id = '1' } )
    plugin       = @{ id = '57582' }
    hostType     = 'ip'
    hostValue    = '10.10.20.31'
    port         = '1433'
    protocol     = '6'
    comments     = 'Ticket 120. SQL Server self-signed cert on LAB-SQL01:1433; CA cert install planned for the Jan 9 window. Approved by the ISSO (lab).'
    expires      = [DateTimeOffset]::Now.AddDays(30).ToUnixTimeSeconds()
}
$rule | Select-Object -Property id, hostValue, port, comments
```

It's gone from the usual view for that address, and listed with the accepted ones. (The copy at LAB-SQL01's old address, 10.10.20.23, is old data from before the rebuild, Day 3.)

```powershell
@(Get-AcasVuln -Filter @{ pluginID = '57582'; ip = '10.10.20.31' }).Count
Get-AcasVuln -Filter @{ pluginID = '57582'; acceptRiskStatus = 'accepted' } | Select-Object -Property dnsName, ip, port
```

## Example script

```powershell
<#
    ACAS Day 13 example: build a risk acceptance request with its evidence.

    Shows the finding and its plugin output, and writes the request text for
    the ticket. With -Submit it also creates the accept risk rule (if your
    role allows it), after asking: preview with -WhatIf first.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][string]$PluginId,
    [Parameter(Mandatory)][string]$ComputerName,
    [Parameter(Mandatory)][string]$Port,
    [Parameter(Mandatory)][string]$Reason,
    [Parameter(Mandatory)][string]$Ticket,

    # Risk is accepted for a limited time only
    [ValidateRange(1, 180)]
    [int]$Days = 30,

    [switch]$Submit
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$ip = (Resolve-DnsName -Name $ComputerName).IPAddress
$finding = Get-AcasVuln -Filter @{ pluginID = $PluginId; ip = $ip } | Where-Object port -eq $Port | Select-Object -First 1
if (-not $finding) { throw "Plugin $PluginId isn't open on $ComputerName ($ip) port $Port." }

$until = (Get-Date).AddDays($Days)
@"
Risk acceptance request (ticket $Ticket)
Server:   $ComputerName ($ip), port $Port
Finding:  $PluginId $($finding.pluginName), $($finding.severity.name)
Reason:   $Reason
Until:    $($until.ToString('yyyy-MM-dd'))
Evidence (plugin output):
$($finding.pluginText)
"@

if ($Submit -and $PSCmdlet.ShouldProcess("$ComputerName port $Port, plugin $PluginId", 'Create accept risk rule')) {
    Invoke-AcasApi -Path acceptRiskRule -Method POST -Body @{
        repositories = @( @{ id = '1' } )
        plugin = @{ id = $PluginId }; hostType = 'ip'; hostValue = $ip; port = $Port; protocol = '6'
        comments = "Ticket $Ticket. $Reason"
        expires = [DateTimeOffset]::Now.AddDays($Days).ToUnixTimeSeconds()
    } | Select-Object -Property id, hostValue, port, expires
}
```

## Lab

1. Read plugin 900301's output on LAB-SQL01. Where did the scanner get the version?
2. Check the server: is the program there? Is its uninstall entry?
3. Decide: false positive, leftover, real-fixable or can't-fix-yet? Write your evidence as you would in the ticket.
4. Clean up the leftover (preview first), re-scan LAB-SQL01, and check the finding is gone.
5. Read plugin 57582 on LAB-SQL01. Why is it real, and what's the real fix?
6. Run the example script to build the request: `C:\Lab\Scripts\day-13-New-RiskRequest.ps1 -PluginId 57582 -ComputerName LAB-SQL01 -Port 1433 -Reason 'CA certificate planned for the next window' -Ticket 120`. Then with `-Submit -WhatIf`, then `-Submit`.
7. Check the finding is gone from the usual view and listed with the accepted ones. When will it come back?
8. List what's still open on LAB-SQL01 after today, and what each one needs.

## Check yourself

1. The plugin reports a version from the registry, but the program's folder is gone. What is it, and what's the fix?

    ??? question "Answer"
        A leftover: the uninstall entry wasn't removed. The fix is to remove the leftover entry (with a ticket) and re-scan, not to call it a false positive.

2. What's the difference between a recast rule and an accept risk rule?

    ??? question "Answer"
        A recast changes the finding's severity. An accept risk hides it from the usual views until a date. Both record a decision; neither fixes anything.

3. Name two kinds of evidence for a false positive.

    ??? question "Answer"
        Any two: the path in the output doesn't exist; the real file version differs from the reported one; something else answers on that port; the vendor's statement that this build is fixed.

4. Why must an accepted risk have an end date?

    ??? question "Answer"
        So the decision is reviewed and the finding comes back if the plan slipped. Without one, it's just a hidden finding.
