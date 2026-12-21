# Day 20: Capstone

**Goal:** run a simulated incident on the lab servers from alert to close: search past tickets, open a ticket with an exact-name checklist, attach evidence and the scripts you run, make the change the right way for the job, verify per server, write the cause and effect, and close with proof a coworker could find and reuse.

**Time:** about 10 minutes reading, 50 minutes lab.

## Read

### The incident

At 07:42 SolarWinds sent this alert. Users of LabApp say some requests fail and some work:

```{.powershell .no-try}
Alert:      HTTP monitor "LabApp" is down
Node:       LAB-WEB02
Check:      GET http://lab-web02:8080/  expected 200, got 503
Note:       LabApp on LAB-WEB01 is up.
```

LabApp runs on two web servers behind a load balancer: LAB-WEB01 and LAB-WEB02. Half the users land on each, which is why "some fail and some work".

### What a finished ticket looks like

By the end, the ticket should let a coworker who wasn't there answer every question without asking you:

- [ ] **The alert**, copied as text, and the time it was acknowledged.
- [ ] **What you searched for** and what you found (Day 5).
- [ ] **A checklist with each web server by name**, ticked with the result.
- [ ] **Evidence as text**: event IDs and messages, the failing setting, the HTTP status before and after (Days 4 and 8).
- [ ] **The script you ran**, attached, and its output (Day 17).
- [ ] **The change, made the right way for the job** (Day 1): here, a careful script with `-WhatIf` across both web servers, rather than hand-editing one file.
- [ ] **Verification per server**: each one returns 200, and the alert cleared.
- [ ] **Cause and effect** (Day 6): what changed, what it caused, the effect, the fix and the prevention step.
- [ ] **A searchable title**, closed with the fix in plain words.

### How you'll work it

Follow the alert loop from Day 18. The lab steps walk you through it, but try to predict each next step before you read it. When you're done, read your ticket back through the API as if you were the next person on call.

!!! abstract "Ticket it"
    The capstone *is* the ticket. Write each note as you go, not at the end: notes written afterward leave out the step that didn't work, which is often the most useful part.

!!! success "Name it"
    The alert names one server. The fix is only done when every server that runs LabApp has been checked and verified by name, including the one that was working.

!!! warning "Security"
    The fix touches a config file the app reads at start. Keep a copy before you change it, change only the one setting, and don't paste connection strings or other secrets from config files into the ticket: name the setting and its new value.

## Try it

The alert, the past tickets, and the state of the app pool:

```powershell
Get-Content -Path C:\Lab\Alerts\LAB-WEB02-LabApp.txt
$headers = @{ 'X-Redmine-API-Key' = (Get-Secret -Name LabRedmineKey -AsPlainText) }
(Invoke-RestMethod -Uri 'http://lab-redmine/search.json?q=LabApp 503' -Headers $headers).results | Select-Object -Property id, title
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02 -ScriptBlock { Get-IISAppPool -Name LabAppPool } |
    Select-Object -Property PSComputerName, Name, State
```

What do the logs on LAB-WEB02 say?

```powershell
Get-WinEvent -ComputerName LAB-WEB02 -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WAS' } -MaxEvents 3 |
    Format-List -Property TimeCreated, Id, Message
Get-WinEvent -ComputerName LAB-WEB02 -FilterHashtable @{ LogName = 'Application'; ProviderName = 'LabApp' } |
    Format-List -Property TimeCreated, Id, Message
```

## Reference solution

```powershell
<#
    Sysadmin Day 20 reference: check (and with -Fix, repair) LabApp's
    database setting on every web server.

    For each server: the database name in appsettings.json, the app pool
    state and the HTTP status of the site. With -Fix it backs the file up,
    corrects the setting, starts the pool and checks the site again.
    Supports -WhatIf, so the change can be previewed per server.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    [string]$ExpectedDatabase = 'LabApp',

    [switch]$Fix
)

$path = 'C:\inetpub\LabApp\appsettings.json'

foreach ($server in $ComputerName) {
    $before = Invoke-Command -ComputerName $server -ArgumentList $path -ScriptBlock {
        param($Path)
        [pscustomobject]@{
            Database = (Get-Content -Path $Path -Raw | ConvertFrom-Json).Database.Name
            Pool     = (Get-WebAppPoolState -Name LabAppPool).Value
        }
    }

    if ($Fix -and $before.Database -ne $ExpectedDatabase) {
        if ($PSCmdlet.ShouldProcess($server, "Set Database.Name to '$ExpectedDatabase' in $path and start LabAppPool")) {
            Invoke-Command -ComputerName $server -ArgumentList $path, $ExpectedDatabase -ScriptBlock {
                param($Path, $Name)
                Copy-Item -Path $Path -Destination "$Path.before-fix" -Force
                $settings = Get-Content -Path $Path -Raw | ConvertFrom-Json
                $settings.Database.Name = $Name
                $settings | ConvertTo-Json -Depth 5 | Set-Content -Path $Path
                Start-WebAppPool -Name LabAppPool
            }
        }
    }

    try {
        $status = (Invoke-WebRequest -Uri "http://$($server):8080/" -UseBasicParsing).StatusCode
    }
    catch {
        $status = $_.Exception.Message
    }

    $after = Invoke-Command -ComputerName $server -ArgumentList $path -ScriptBlock {
        param($Path)
        [pscustomobject]@{
            Database = (Get-Content -Path $Path -Raw | ConvertFrom-Json).Database.Name
            Pool     = (Get-WebAppPoolState -Name LabAppPool).Value
        }
    }

    [pscustomobject]@{
        Server   = $server
        Database = $after.Database
        Pool     = $after.Pool
        Http     = "$status"
    }
}
```

!!! example "Three ways"
    Fixing a setting on load-balanced servers:

    - **Click:** RDP to the broken server, edit the file in Notepad, start the pool in IIS Manager. Quick, and the easiest way to fix one server and forget to check the other.
    - **Command:** `Invoke-Command` with the edit and `Start-WebAppPool` on the one server.
    - **At scale:** a script like the reference that checks every web server by name, previews with `-WhatIf`, fixes only the ones that are wrong, and reports the HTTP status of each.

!!! info "Automate it"
    Ticket #88 already said what would prevent this: compare the config on every web server after each deployment. The reference script without `-Fix` is that comparison. Add it to the deployment checklist (or the Day 19 health check), and this incident becomes a FAIL row the morning it happens, not an outage.

## Lab

Work the incident end to end. Write a ticket note at each step.

1. **Read the alert** (first **Try it** block). On your lab SolarWinds, acknowledge it with "Working it, ticket to follow".
2. **Search first.** Read the closed ticket the search finds, including its notes: `(Invoke-RestMethod -Uri 'http://lab-redmine/issues/88.json?include=journals' -Headers $headers).issue.journals.notes`.
3. **Open the ticket** with a searchable title and a per-server checklist:

    ```powershell
    $description = "Alert: LabApp HTTP monitor down on LAB-WEB02 (503), LAB-WEB01 up.`r`nChecklist:`r`n[ ] LAB-WEB01`r`n[ ] LAB-WEB02"
    $body = @{ issue = @{ project_id = 'lab'; subject = 'LAB-WEB02: LabApp 503, LabAppPool disabled (SolarWinds HTTP monitor)'; description = $description } } | ConvertTo-Json -Depth 4
    $ticket = (Invoke-RestMethod -Uri 'http://lab-redmine/issues.json' -Method Post -Headers $headers -Body $body -ContentType 'application/json').issue.id
    $ticket
    ```

4. **Investigate** (the second **Try it** block). Note the event IDs and the message that names the cause.
5. **Try the quick fix** and see why it isn't one: start the pool on LAB-WEB02, request the site, and check the pool again. What happened, and why?
6. **Find the difference** between the two servers: `Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02 { (Get-Content C:\inetpub\LabApp\appsettings.json -Raw | ConvertFrom-Json).Database.Name }`.
7. **Run the reference script** without `-Fix`, then with `-Fix -WhatIf`, then with `-Fix` (`C:\Lab\Scripts\day-20-Repair-LabAppConfig.ps1`). Every server should end with Http 200.
8. **Verify and attach**: post a note with the script's output and attach the script itself, using `C:\Lab\Scripts\day-17-Add-TicketNote.ps1 -IssueId $ticket -Note '...' -AttachPath C:\Lab\Scripts\day-20-Repair-LabAppConfig.ps1`.
9. **Check monitoring**: on your lab SolarWinds, confirm the alert cleared and note the time.
10. **Close it** with the cause and effect: what changed (the deploy job wrote a mistyped database name on LAB-WEB02), what it caused (LabApp couldn't open its database, IIS disabled LabAppPool, 503 for half the users), the fix (per server), and the prevention (compare config on every web server after each deployment). Set `status_id = 5`.
11. **Read it back** as the next person: `(Invoke-RestMethod -Uri "http://lab-redmine/issues/$($ticket).json?include=journals,attachments" -Headers $headers).issue`. Could someone find this ticket by searching "LabApp 503" next time? Is anything missing?

## Check yourself

1. Why did starting the app pool not fix the problem?

    ??? question "Answer"
        The cause was still there: LabApp couldn't open its database, so its worker process kept failing and IIS disabled the pool again after the next requests.

2. Why check LAB-WEB01 when it was working?

    ??? question "Answer"
        Every server that runs the app is in scope. Checking it by name proves it's fine, and comparing it with the broken one is how the difference was found.

3. Why use a script with `-WhatIf` for a one-line config change?

    ??? question "Answer"
        It treats every server the same way, shows exactly what it would change before it does, keeps a backup, and reports a result per server. Hand edits on load-balanced servers are how one gets missed.

4. What makes this ticket reusable next time?

    ??? question "Answer"
        A searchable title with the server, symptom and status code; the evidence as text; the script attached; per-server verification; and a closing note with the cause, fix and prevention in plain words.
