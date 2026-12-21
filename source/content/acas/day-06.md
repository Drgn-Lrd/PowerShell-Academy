# Day 6: Proving the scan was credentialed

**Goal:** read plugin 19506 and the authentication plugins to prove whether each host's scan logged in, and catch the host whose scan looks clean because it couldn't.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The trap

Look at two servers in the same scan. One has twelve findings, the other has four. The second one looks better. If the second one's scan couldn't log in, it's the other way round: you know almost nothing about it, and the four findings are only what it showed to the network.

So before you read any result, check that the scan logged in. Every time.

### Plugin 19506: Nessus Scan Information

Every scan reports plugin 19506 for every host it scanned. Its output describes the scan itself: the policy, the scanner, the port range, how long it took, and the line that matters most:

```{.text .no-try}
Credentialed checks : yes, as 'LAB\svc-acas-scan' via SMB
```

or

```{.text .no-try}
Credentialed checks : no
```

That one line, per host, is your proof.

### The plugins that explain why

Tenable has plugins that say how authentication went. A few you'll see on Windows:

| Plugin | Name | What it means |
| --- | --- | --- |
| 117887 | OS Security Patch Assessment Available | It logged in and could check patches. Good. |
| 21745 | OS Security Patch Assessment Failed | It couldn't check patches; the output says why. |
| 26917 | Microsoft Windows SMB Registry : Nessus Cannot Access the Windows Registry | It logged in over SMB but couldn't read the registry (often Remote Registry). |
| 10394 | Microsoft Windows SMB Log In Possible | SMB login worked with the account given. |

Tenable.sc also has filters and dashboard components for authentication success and failure; use whichever your organization's dashboards show. The plugins are the evidence underneath them.

### Make it a habit

1. After a scan, check 19506 for every host in it.
2. Any host with `Credentialed checks : no`, or with 21745: find out why (Day 5), fix it, and re-scan.
3. Only then read its findings.

And when someone asks "is LAB-WEB02 clean?", the honest answer for an uncredentialed host is "we don't know yet".

!!! example "Three ways"
    Checking that every host's scan logged in:

    - **Click:** Analysis > Vulnerabilities, Vulnerability Detail List, filter **Plugin ID** = 19506, and read the Credentialed checks line for each host.
    - **Command:** `Get-AcasVuln -Filter @{ pluginID = '19506' }` and pick that line out of `pluginText` with `-match`.
    - **At scale:** a check that runs after every scan, lists every host that wasn't credentialed, and opens a ticket for each.

!!! abstract "Ticket it"
    For each host: the scan result ID, the Credentialed checks line from 19506 (copied as text), and if it was "no", the reason from 21745 or 26917 and what you changed.

!!! success "Name it"
    "The scan was credentialed" is a claim about every host in it. Prove it host by host, by name.

!!! info "Automate it"
    Reading 19506 by hand for every host in every scan doesn't happen. A script that does it after every scan makes it impossible to miss a host that didn't log in.

!!! warning "Security"
    The 19506 output names the scan account. That's fine in a ticket; it doesn't hold the password. Never paste anything from the credential settings themselves.

## Try it

Plugin 19506 for every host, in the newest results:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
$info = Get-AcasVuln -Filter @{ pluginID = '19506' }
$info | Select-Object -Property dnsName, ip, @{ Name = 'LastSeen'; Expression = { ConvertFrom-AcasTime $_.lastSeen } }
```

Pick out the line that matters:

```powershell
foreach ($row in $info) {
    $line = ($row.pluginText -split "`n") -match '^Credentialed checks'
    "$($row.dnsName): $line"
}
```

Why did LAB-WEB02's scan not log in? Read the explanation plugins:

```powershell
Get-AcasVuln -Filter @{ pluginID = '21745,26917'; dnsName = 'lab-web02.lab.local' } |
    ForEach-Object { "--- $($_.pluginID) $($_.pluginName)"; $_.pluginText }
```

Compare what each host's scan reported. LAB-WEB02 looks cleaner:

```powershell
Get-AcasVuln -Tool sumip | Select-Object -Property dnsName, severityCritical, severityHigh, severityMedium, severityInfo
```

Fix Remote Registry on LAB-WEB02 (Day 5), and run the weekly scan now:

```powershell
Set-Service -Name RemoteRegistry -StartupType Automatic -Status Running -ComputerName LAB-WEB02
$launch = Invoke-AcasApi -Path 'scan/31/launch' -Method POST
$launch.scanResult | Select-Object -Property id, name, status
```

## Example script

```powershell
<#
    ACAS Day 6 example: did each host's scan log in?

    For every host in the cumulative results (or in one scan result), reads
    plugin 19506 and reports the Credentialed checks line, plus the reason
    plugins if it didn't log in. Anything other than YES needs fixing before
    its findings can be trusted.
#>
param(
    # Leave out for the cumulative view; give an ID for one scan result
    [string]$ScanResultId
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$query = @{ Filter = @{ pluginID = '19506' } }
if ($ScanResultId) { $query.ScanResultId = $ScanResultId }
$info = Get-AcasVuln @query

foreach ($row in $info) {
    $line = (($row.pluginText -split "`n") -match '^Credentialed checks') -replace '^Credentialed checks\s*:\s*', ''

    # The plugins that explain a failed login, for the same host
    $reasonQuery = @{ Filter = @{ pluginID = '21745,26917'; ip = $row.ip } }
    if ($ScanResultId) { $reasonQuery.ScanResultId = $ScanResultId }
    $reasons = Get-AcasVuln @reasonQuery

    [pscustomobject]@{
        Host         = $row.dnsName
        Credentialed = if ($line -like 'yes*') { 'YES' } else { 'NO' }
        LastSeen     = ConvertFrom-AcasTime $row.lastSeen
        Reason       = ($reasons.pluginID | Sort-Object -Unique) -join ', '
    }
}
```

## Lab

1. Read plugin 19506 for every host. Which host's scan didn't log in?
2. Read plugins 21745 and 26917 for that host. What's the reason, in one line?
3. Compare the IP Summary for the three hosts. Why is "LAB-WEB02 has the fewest findings" the wrong conclusion?
4. Run the example script (`C:\Lab\Scripts\day-06-Get-CredentialStatus.ps1`) and save the output for the ticket.
5. Fix the cause on LAB-WEB02 (Day 5), and launch the weekly scan (ID 31).
6. Run the example script for just the new scan result: `C:\Lab\Scripts\day-06-Get-CredentialStatus.ps1 -ScanResultId <id>`. Is every host YES now?
7. Look at LAB-WEB02's findings in the new scan result. What showed up that wasn't visible before?
8. Write the ticket note: the scan result before and after, the Credentialed checks line for each host, the cause and fix, and the findings that only appeared once the scan could log in.

## Check yourself

1. Which plugin tells you whether a host's scan was credentialed, and which line do you read?

    ??? question "Answer"
        Plugin 19506, Nessus Scan Information: the "Credentialed checks" line.

2. What does plugin 26917 usually point to?

    ??? question "Answer"
        The scan logged in over SMB but couldn't read the registry, often because Remote Registry is disabled or not running.

3. A host shows fewer findings than the others. What do you check first?

    ??? question "Answer"
        Whether its scan was credentialed. A scan that didn't log in sees much less.

4. What's the honest answer about an uncredentialed host's security?

    ??? question "Answer"
        That it's unknown until a credentialed scan succeeds.
