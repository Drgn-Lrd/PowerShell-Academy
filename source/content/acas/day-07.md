# Day 7: Running and scheduling scans

**Goal:** schedule a scan for a maintenance window, re-scan one host after a fix, and follow a scan from launch to finished results.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### When scans run

Most organizations run a full credentialed scan of every server on a schedule (often weekly), and compliance scans less often (often monthly). On top of that you'll run scans on demand: after a fix, after a build, after a rebuild.

Things to agree before a scan runs:

- **The window.** Scans add load and connections. Production scans usually run in an agreed window, and the ACAS team may set **blackout windows** when no scans run at all.
- **Who to tell.** The server owners, and anyone watching monitoring: a scan can trip alerts (lots of failed connections, a flurry of logons by the scan account). A note in the change calendar or the ticket saves a call at 2 AM.
- **The targets.** Exact servers (Day 3). For a re-scan after a fix, just the hosts you fixed.

### Schedules

Tenable.sc schedules can be once, daily, weekly or monthly. In the API a schedule is an object with a `type`: `template` (on demand, run it when you launch it), `now`, or `ical` with a start time and a repeat rule in iCalendar form, like `FREQ=WEEKLY;INTERVAL=1;BYDAY=SA` for every Saturday.

### Re-scanning one host

After a fix, don't wait for Saturday. Run the same policy against only the host you changed. In the console that's a new scan (or a copy of the weekly one) with the host's IP as its only target. In the API it's a scan with `ipList` set to the address, launched straight away.

### A scan takes time

A real scan takes minutes to hours. Launching it returns at once with a **scan result** whose status is Queued; it moves through Running to Completed (or Error, or Partial). Poll the scan result's status, and only read its findings once it's Completed. A script that reads results too early reports a clean server that simply hasn't been scanned yet. (The lab's scans finish instantly, but write your scripts as if they don't.)

!!! example "Three ways"
    Re-scanning one host after a fix:

    - **Click:** **Scans > Active Scans**, copy the weekly scan, set its Targets to the one IP, save it as on demand, and launch it.
    - **Command:** `POST /rest/scan` with the policy, credentials and `ipList`, then `POST /rest/scan/<id>/launch` and poll `/rest/scanResult/<id>`.
    - **At scale:** today's example script, given a list of the servers you fixed, waits for every result and hands back the result IDs for the ticket.

!!! abstract "Ticket it"
    Before: the window, who you told and the targets. After: the scan result ID, its status and finish time, and the hosts it actually scanned (scannedIPs). A re-scan's result ID is the proof you'll cite when you close the ticket.

!!! success "Name it"
    When you re-scan "the servers we fixed", list them by name in the ticket and check the scan result scanned every one. A host that didn't answer leaves its old findings in place.

!!! info "Automate it"
    Creating a one-host scan, launching it and waiting for it is ten clicks every time. As a script it's one line, and it never forgets the credentials.

!!! warning "Security"
    Don't scan outside agreed windows or point scans at systems you don't own. Don't delete other people's scans to tidy up; remove only the on-demand scans you created, when you're done with them.

## Try it

The scans, and when they repeat:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
(Invoke-AcasApi -Path 'scan?fields=name,policy,schedule').usable |
    Select-Object -Property id, name, @{ Name = 'Repeat'; Expression = { $_.schedule.repeatRule } }
```

Create an on-demand scan of just LAB-WEB01 with the credentialed policy:

```powershell
$scan = Invoke-AcasApi -Path scan -Method POST -Body @{
    name        = 'Re-scan LAB-WEB01 (Test)'
    type        = 'policy'
    policy      = @{ id = '21' }
    credentials = @( @{ id = '41' } )
    ipList      = '10.10.20.21'
    repository  = @{ id = '1' }
    schedule    = @{ type = 'template' }
}
$scan | Select-Object -Property id, name, ipList
```

Launch it, and follow the result until it's done:

```powershell
$launch = Invoke-AcasApi -Path "scan/$($scan.id)/launch" -Method POST
$resultId = $launch.scanResult.id
"Launched: result $resultId, status $($launch.scanResult.status)"
do {
    Start-Sleep -Seconds 30
    $status = (Invoke-AcasApi -Path "scanResult/$($resultId)?fields=status,scannedIPs").status
    "Status: $status"
} until ($status -in 'Completed', 'Error', 'Partial')
```

Now schedule a scan for a maintenance window: every Sunday at 1:00 AM.

```powershell
$weekly = Invoke-AcasApi -Path scan -Method POST -Body @{
    name        = 'Lab servers (DNS) - Sunday window'
    type        = 'policy'
    policy      = @{ id = '21' }
    credentials = @( @{ id = '41' } )
    assets      = @( @{ id = '12' } )
    repository  = @{ id = '1' }
    schedule    = @{ type = 'ical'; start = 'TZID=America/New_York:20270103T010000'; repeatRule = 'FREQ=WEEKLY;INTERVAL=1;BYDAY=SU' }
}
$weekly | Select-Object -Property id, name, @{ Name = 'Repeat'; Expression = { $_.schedule.repeatRule } }
```

## Example script

```powershell
<#
    ACAS Day 7 example: re-scan the servers you fixed, and wait for the results.

    For each server: finds its address, creates an on-demand scan of just
    that address with the credentialed policy, launches it, and waits until
    the result is finished. Hands back the scan result IDs for the ticket.
#>
param(
    [Parameter(Mandatory)]
    [string[]]$ComputerName,

    [string]$PolicyId = '21',
    [string]$CredentialId = '41',

    # How long to wait for each scan before giving up
    [int]$TimeoutMinutes = 120
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

foreach ($server in $ComputerName) {
    $ip = (Resolve-DnsName -Name $server).IPAddress
    $scan = Invoke-AcasApi -Path scan -Method POST -Body @{
        name        = "Re-scan $server ($(Get-Date -Format 'yyyy-MM-dd'))"
        type        = 'policy'
        policy      = @{ id = $PolicyId }
        credentials = @( @{ id = $CredentialId } )
        ipList      = $ip
        repository  = @{ id = '1' }
        schedule    = @{ type = 'template' }
    }
    $resultId = (Invoke-AcasApi -Path "scan/$($scan.id)/launch" -Method POST).scanResult.id

    # Wait for the scan to finish; never read results from a scan that's still running
    $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
    do {
        Start-Sleep -Seconds 30
        $result = Invoke-AcasApi -Path "scanResult/$($resultId)?fields=status,scannedIPs,finishTime"
    } until ($result.status -in 'Completed', 'Error', 'Partial' -or (Get-Date) -gt $deadline)

    [pscustomobject]@{
        Server     = $server
        IP         = $ip
        ScanResult = $resultId
        Status     = $result.status
        Scanned    = $result.scannedIPs
    }
}
```

## Lab

1. List the scans and their repeat rules. Which day does the weekly scan run?
2. Create an on-demand scan of LAB-WEB01 only, with policy 21 and credential 41.
3. Launch it and poll its status until it's Completed. Note the scan result ID.
4. Check that result scanned one host, and that plugin 19506 says it was credentialed.
5. Schedule a weekly scan of the DNS asset list (ID 12) for a Sunday window.
6. Run the example script for LAB-WEB02 and LAB-SQL01: `C:\Lab\Scripts\day-07-Start-HostRescan.ps1 -ComputerName LAB-WEB02, LAB-SQL01`. Did both scan? Was LAB-WEB02 credentialed? (If not, Day 5.)
7. Write the note you'd send the server owners before a scan in a maintenance window: servers by name, window, policy, and what they might notice.

## Check yourself

1. Why do you poll a scan result's status instead of reading findings right after launching?

    ??? question "Answer"
        A scan takes time. Reading results before it's Completed reports nothing found on hosts that haven't been scanned yet.

2. What does a schedule of type `template` mean?

    ??? question "Answer"
        On demand: the scan runs only when someone launches it.

3. What does `FREQ=WEEKLY;INTERVAL=1;BYDAY=SA` mean?

    ??? question "Answer"
        Every week, on Saturday.

4. After a fix, why re-scan only the host you fixed?

    ??? question "Answer"
        It's quicker, adds less load, and gives you a scan result that's clearly about that host for the ticket.
