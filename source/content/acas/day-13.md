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
| **Real, can't fix yet** | A vendor app needs the old component until its next release. | Ask the ISSM to accept the risk, for a limited time, with a plan (a POA&M, Day 14). |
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

Both need a reason in the comments, and both should expire.

**Only the ISSM approves a risk acceptance and creates the accept risk rule in Tenable.sc (Security Center).** That holds even when your role, or anyone else's, has the permission to do it: having the button isn't the same as having the authority. Your part is the request: the finding, your evidence, why it can't be fixed yet, what reduces the risk meanwhile, the end date you're asking for, and the plan. The ISSM decides, sets the final date, creates the rule, and gives you the rule ID for the ticket.

A rule never fixes anything. It records a decision. An accepted risk with no end date and no plan is just a hidden finding.

!!! example "Three ways"
    Getting a risk acceptance request to the ISSM:

    - **Click:** open the finding in the Vulnerability Detail List, copy the plugin output and details into the ticket, and write the request by hand.
    - **Command:** read the finding with `Get-AcasVuln` (a read-only query) and let a script write the request text with the evidence, as in the example below.
    - **At scale:** the same script run for a list of hosts, so every request has the same reason, mitigation and end date for the ISSM to review together.

    In each case the ISSM, and only the ISSM, approves it and creates the rule.

!!! abstract "Ticket it"
    For a false positive or leftover: the plugin output, your evidence (commands and results), and the fix or rule. For a risk acceptance: the request you sent the ISSM (why it can't be fixed now, what reduces the risk meanwhile, the end date asked for, the plan or POA&M), then the ISSM's decision. When the ISSM approves, record the rule ID and the final end date they give you; the ticket number goes in the rule's comments.

!!! success "Name it"
    Rules are per host and port. An approval for LAB-SQL01 port 1433 says nothing about any other server. Ask for exactly the hosts and ports you mean, and check the ISSM's rule names them.

!!! warning "Security"
    Never create an accept risk rule yourself, even if your role allows it: only the ISSM does. And never ask for one, or recast a finding, just to make a report or a dashboard look better. Assessors read the rules, their reasons and their dates. When a rule expires, the finding comes back: that's the point.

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

The self-signed certificate on SQL Server's port 1433 is real: SQL Server makes its own certificate when it hasn't been given one. Say the fix (a certificate from your CA) waits for the database team's next window. That's a risk acceptance request for the ISSM. Build it, with the evidence:

```powershell
C:\Lab\Scripts\day-13-New-RiskRequest.ps1 -PluginId 57582 -ComputerName LAB-SQL01 -Port 1433 -Reason 'CA certificate planned for the Jan 9 window' -Mitigation 'Port 1433 open to the web servers only' -Ticket 120
```

Send it: the script saves it for the ticket. In this lab, saving it to `C:\Lab\ACAS\Requests` is how it reaches the ISSM.

```powershell
C:\Lab\Scripts\day-13-New-RiskRequest.ps1 -PluginId 57582 -ComputerName LAB-SQL01 -Port 1433 -Reason 'CA certificate planned for the Jan 9 window' -Mitigation 'Port 1433 open to the web servers only' -Ticket 120 -Send
```

The lab's ISSM reviews requests straight away (at work, wait for the ISSM's answer in the ticket). Once it's approved, the finding is gone from the usual view for that address and listed with the accepted ones, and the rule shows who created it. (The copy at LAB-SQL01's old address, 10.10.20.23, is old data from before the rebuild, Day 3.)

```powershell
@(Get-AcasVuln -Filter @{ pluginID = '57582'; ip = '10.10.20.31' }).Count
Get-AcasVuln -Filter @{ pluginID = '57582'; acceptRiskStatus = 'accepted' } | Select-Object -Property dnsName, ip, port
Invoke-AcasApi -Path acceptRiskRule | Select-Object -Property id, hostValue, port, @{ Name = 'CreatedBy'; Expression = { $_.user.username } }, comments
```

## Example script

```powershell
<#
    ACAS Day 13 example: build a risk acceptance request for the ISSM.

    Only the ISSM approves a risk acceptance and creates the accept risk rule in
    Tenable.sc (Security Center), even when your own role has the permission.
    This script never creates the rule. It finds the finding, writes the request
    with its evidence, and with -Send saves it to the requests folder, ready to
    attach to the ticket and send to the ISSM. Preview with -WhatIf first.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][string]$PluginId,
    [Parameter(Mandatory)][string]$ComputerName,
    [Parameter(Mandatory)][string]$Port,
    [Parameter(Mandatory)][string]$Reason,
    [Parameter(Mandatory)][string]$Ticket,

    # What reduces the risk until the fix (firewall rule, limited access, and so on)
    [string]$Mitigation = 'None yet',

    # Risk is accepted for a limited time only; the ISSM sets the final date
    [ValidateRange(1, 180)]
    [int]$Days = 30,

    # Where requests are kept for the ticket and the ISSM
    [string]$RequestFolder = 'C:\Lab\ACAS\Requests',

    [switch]$Send
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$ip = (Resolve-DnsName -Name $ComputerName).IPAddress
$finding = Get-AcasVuln -Filter @{ pluginID = $PluginId; ip = $ip } | Where-Object port -eq $Port | Select-Object -First 1
if (-not $finding) { throw "Plugin $PluginId isn't open on $ComputerName ($ip) port $Port." }

$until = (Get-Date).AddDays($Days)
$request = @"
Risk acceptance request (ticket $Ticket)
Server:     $ComputerName ($ip), port $Port
Finding:    $PluginId $($finding.pluginName), $($finding.severity.name)
Reason:     $Reason
Mitigation: $Mitigation
Until:      $($until.ToString('yyyy-MM-dd'))
For:        ISSM approval. Only the ISSM creates the accept risk rule.
Evidence (plugin output):
$($finding.pluginText)
"@
$request

if ($Send) {
    $path = Join-Path -Path $RequestFolder -ChildPath "RA-$Ticket-$ComputerName-$PluginId.txt"
    if ($PSCmdlet.ShouldProcess($path, 'Save the risk acceptance request for the ISSM')) {
        $request | Set-Content -Path $path
        "Saved to $path. Attach it to ticket $Ticket and send it to the ISSM."
    }
}
```

## Lab

1. Read plugin 900301's output on LAB-SQL01. Where did the scanner get the version?
2. Check the server: is the program there? Is its uninstall entry?
3. Decide: false positive, leftover, real-fixable or can't-fix-yet? Write your evidence as you would in the ticket.
4. Clean up the leftover (preview first), re-scan LAB-SQL01, and check the finding is gone.
5. Read plugin 57582 on LAB-SQL01. Why is it real, and what's the real fix?
6. Run the example script to build the request: `C:\Lab\Scripts\day-13-New-RiskRequest.ps1 -PluginId 57582 -ComputerName LAB-SQL01 -Port 1433 -Reason 'CA certificate planned for the next window' -Ticket 120`. Then with `-Send -WhatIf`, then `-Send` to send it to the ISSM.
7. Once the ISSM has approved it, check the finding is listed with the accepted ones, and who created the rule. When will it come back?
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

5. Your role in Tenable.sc has the Accept Risk permission. Should you create the rule for a finding your team can't fix yet?

    ??? question "Answer"
        No. Only the ISSM approves a risk acceptance and creates the rule, even when others have the permission. You send the ISSM the request with the evidence, the mitigation, the end date asked for and the plan, then record the ISSM's decision and rule ID in the ticket.
