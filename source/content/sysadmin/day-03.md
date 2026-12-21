# Day 3: Exact server names, not groups or locations

**Goal:** turn any request into a list of exact server names, work through it as a checklist, and record a result against every name.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### "The web servers" isn't a list

Requests arrive in shorthand: "patch the web servers", "update the cert at the east site", "restart IIS on prod". Each one sounds clear and hides a question: *which servers, exactly?*

- People disagree about what a group contains. Is the new reporting server a "web server"? Is the test box at the east site "at the east site"?
- Groups change. The list in someone's head was right last year.
- A group can't be checked off. You can't tick "the web servers" one at a time, so you can't see that one was missed.

The only way to know everything is done is to **document that everything is done**, and that needs a list of exact names.

### Turn the request into a list

Before you start, write the list down, one exact name per line, and put it in the ticket:

```text
LAB-WEB01
LAB-WEB02
LAB-SQL01
```

Get the list from the most reliable source you have: your inventory or CMDB, the monitoring system (SolarWinds lists every monitored node), Active Directory, or the person who asked. If two sources disagree, that's worth a note in the ticket on its own.

Then **confirm the list with the requester** when the request was a group: "Your request says the web servers. I have LAB-WEB01 and LAB-WEB02. Is that all of them?" That one question catches most surprises before they happen.

### A checklist with a result per name

Work through the list and record a result against every name. A table in the ticket is ideal:

| Server | Result | Note |
| --- | --- | --- |
| LAB-WEB01 | Done | Patched, rebooted 10:42, verified |
| LAB-WEB02 | Done | Patched, rebooted 10:51, verified |
| LAB-SQL01 | **Failed** | Update failed with 0x80070005, see note 4 |
| LAB-FAKE99 | **Not reached** | No answer on ping or WinRM |

Every name gets a row, including the failures and the ones you couldn't reach. "3 done" with no list hides the fourth.

### Let the script keep the checklist

When you work at scale, the script reads the same list and reports a row per name. Two rules make that reliable:

1. **Read names from a file**, not typed into the command. The file goes in the ticket, so the list you ran against is on record.
2. **Report every name**, including the ones that failed or didn't answer. A server that silently drops out of the results looks done.

`Invoke-Command` and many other cmdlets skip unreachable servers with an error that's easy to miss. Compare what came back against the list you sent, and report the difference:

```powershell
$servers  = Get-Content -Path C:\Lab\servers.txt
$answered = Invoke-Command -ComputerName $servers -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue
$servers | Where-Object { $_ -notin $answered }
```

!!! success "Name it"
    One exact name per line, in a file, attached to the ticket. Confirm it with the requester when the request named a group. Record a result against every name, including the failures.

!!! abstract "Ticket it"
    Put the server list in the ticket description before you start, and the result table in the closing note. The ticket then proves the job was done everywhere it was meant to be.

!!! warning "Security"
    A wrong list is a security risk as well as a reliability one: the server left off a patch run is the one that stays vulnerable. Check the list against at least one other source before any security change.

## Try it

```powershell
Get-Content -Path C:\Lab\servers.txt
(Get-Content -Path C:\Lab\servers.txt).Count
```

Now check every name and report a row per server, including the failure:

```powershell
$servers = Get-Content -Path C:\Lab\servers.txt
foreach ($server in $servers) {
    $ok = Test-Connection -ComputerName $server -Count 1 -Quiet
    $result = if ($ok) { 'Reached' } else { 'Not reached' }
    [pscustomobject]@{ Server = $server; Result = $result }
}
```

Find the names that dropped out of a remote command:

```powershell
$servers  = Get-Content -Path C:\Lab\servers.txt
$answered = Invoke-Command -ComputerName $servers -ScriptBlock { $env:COMPUTERNAME } -ErrorAction SilentlyContinue
"Asked: $($servers.Count)  Answered: $(@($answered).Count)"
$servers | Where-Object { $_ -notin $answered }
```

## Example script

```powershell
<#
    Sysadmin Day 3 example: a per-server checklist for a change.

    Reads exact names from a file, checks each, and writes a result table
    with a row for every name, ready for the ticket. Servers that can't be
    reached are listed as "Not reached", never left out.
#>
param(
    [string]$ServerFile = 'C:\Lab\servers.txt',
    [string]$ServiceName = 'W32Time'
)

# One exact name per line; ignore blank lines and stray spaces.
$servers = Get-Content -Path $ServerFile |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

$table = foreach ($server in $servers) {
    if (-not (Test-Connection -ComputerName $server -Count 1 -Quiet)) {
        [pscustomobject]@{ Server = $server; Result = 'Not reached'; Note = 'No answer on ping' }
        continue
    }
    $svc = Invoke-Command -ComputerName $server -ScriptBlock { Get-Service -Name $using:ServiceName }
    $result = if ($svc.Status -eq 'Running') { 'Done' } else { 'Failed' }
    [pscustomobject]@{ Server = $server; Result = $result; Note = "$ServiceName is $($svc.Status)" }
}

$table | Format-Table -AutoSize
"Total $($table.Count): " + (($table | Group-Object -Property Result | ForEach-Object { "$($_.Count) $($_.Name)" }) -join ', ')
```

!!! example "Three ways"
    Building the server list:

    - **Click:** filter the monitoring console or Active Directory Users and Computers, and copy the names into a file.
    - **Command:** `Get-ADComputer -Filter 'Name -like "LAB-WEB*"' | Select-Object -ExpandProperty Name`, then check it by eye.
    - **At scale:** a script that pulls the list from two sources and reports any name in one but not the other, so the disagreement is caught before the change.

!!! info "Automate it"
    A checklist kept by a script can't skip a name by accident, and its output is the closing note for the ticket.

## Lab

1. Look at `C:\Lab\servers.txt`. How many names does it hold?
2. Run the per-server check from **Try it**. Which server is "Not reached"?
3. Run the "dropped out" check. Did the missing name match?
4. Run the example script (`C:\Lab\Scripts\day-03-Get-ServerChecklist.ps1`). Paste its table and total into a note in `C:\Lab\Notes`.
5. Rewrite each of these requests as a question back to the requester that pins down the exact list:
    - "Patch the web servers tonight."
    - "Update the certificate at the east site."
    - "Restart IIS on prod."
6. On your lab Redmine: open an issue with the server list in the description, then close it with the result table from step 4.

## Check yourself

1. Why can't a group name like "the web servers" be checked off?

    ??? question "Answer"
        It isn't a list. People disagree about what's in it, it changes over time, and you can't tick it one server at a time to see that one was missed.

2. What should you do when a request names a group?

    ??? question "Answer"
        Turn it into a list of exact names from a reliable source, and confirm the list with the requester before you start.

3. Which servers belong in the result table?

    ??? question "Answer"
        Every name on the list, including the ones that failed or couldn't be reached.

4. Why read the list from a file instead of typing names into the command?

    ??? question "Answer"
        The file can be attached to the ticket, so there's a record of exactly which servers the work ran against.
