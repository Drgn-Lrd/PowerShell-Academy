# Day 2: A good ticket, in any system

**Goal:** write a ticket that someone else could pick up, follow and trust: opened before the work, a note at every change, closed with proof. Then do it in Redmine.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The ticket is the record

Whatever the system (Redmine, ServiceNow, Jira, a shared spreadsheet), a good ticket answers the same questions for someone who wasn't there:

- **What was asked, and why?** The request, the error, the reason for the change.
- **Where?** The exact server names (Day 3).
- **What was done, when, and by whom?** Each step, as it happened.
- **What happened?** The result on each server, with evidence (Day 4).
- **Is it finished?** And if not, what's left and who has it.

If the ticket answers all five, the work can be picked up, checked, undone or repeated without asking you.

### Open it before you start

Open (or take) the ticket **before** you touch anything. Even a two-line ticket ("Restart IIS on LAB-WEB02, users report 503 errors") gives the work a number, a time and an owner. If the phone rings half way through, the ticket says where you got to. If something breaks, people can see a change was in progress.

### A note at every change

Add a note each time you change something, not one big note at the end. Each note says four things:

| Part | Example |
| --- | --- |
| **What** | Restarted the IIS app pool `AppPoolWeb` |
| **Where** | LAB-WEB02 |
| **When** | 10:42 (the system stamps this for you) |
| **Result** | Site responds again, 200 OK. Error log attached. |

Short is fine. "Restarted AppPoolWeb on LAB-WEB02, site back up (200 OK), log attached" is a complete note. The test: could someone else carry on from this note alone?

Write what you **found** too, not only what you changed: "Event 7031 at 10:31, the app pool crashed after a memory spike." That's the part people search for later (Day 5).

### Status, assignee and watchers

- **Status** says where the work is: new, in progress, waiting on someone, resolved, closed. Keep it true. A ticket stuck on "In progress" for a month tells everyone it's being worked on when it isn't.
- **Assignee** is the one person who owns the next step. When you hand it over, reassign it and say why in a note.
- **Watchers** get told about updates without owning the work: the person who asked, a teammate who needs to know.

### Close it with proof

Close a ticket only when the result is checked, and say how: "Verified on LAB-WEB01 and LAB-WEB02: both serve the new certificate (thumbprint ends ...3C4D), expiry 2027-02-21. Screenshot attached." A ticket closed as "done" with no proof is a guess with a timestamp.

!!! abstract "Ticket it"
    Before you start: ticket open, assigned to you, status In Progress. During: one note per change (what, where, when, result). At the end: proof of the result on every server, then Resolved or Closed.

### In Redmine

Redmine calls a ticket an **issue**. The parts you'll use:

| Redmine | What it is | Tip |
| --- | --- | --- |
| **Tracker** | The kind of issue, like Bug, Feature or Support | Pick the one your team uses for this kind of work, so filters find it. |
| **Status** | New, In Progress, Resolved, Closed and so on | Your Redmine admin sets the list and who can move to which. |
| **Assignee** | Who owns it now | Assign it to yourself when you start. |
| **Notes** | Comments added with **Edit** (the journal) | Each note is stamped with your name and the time, and every field you changed in the same save is listed with it. |
| **Watchers** | People who get emailed on updates | Add the requester and anyone affected. |
| **Activity** | A project's timeline of every update | Good for "what changed this week?" |
| **Issue number** | `#123` | Typing `#123` in any note or wiki page links to that issue. |

Notes in Redmine support formatting (Textile or Markdown, depending on how your server is set up). Code and command output should go in a code block so it keeps its spacing: `<pre>` ... `</pre>` in Textile, or three backticks in Markdown. Day 4 covers attaching files and screenshots.

!!! success "Name it"
    Put exact server names in the subject when there are only a few ("IIS 503 errors on LAB-WEB02"), and in the description when there are many, one per line, so each can be ticked off in a note.

!!! warning "Security"
    Tickets are read by many people and kept for years. Never paste passwords, keys, connection strings with credentials, or private personal data into a ticket or its attachments. Say "the service account password was reset" without the password.

## Try it

Collecting the facts a ticket note needs takes a few commands. This one builds a note you could paste straight into Redmine:

```powershell
$when   = Get-Date -Format 'yyyy-MM-dd HH:mm'
$who    = whoami
$server = $env:COMPUTERNAME
$svc    = Get-Service -Name W3SVC
"$when  $who on $server  W3SVC is $($svc.Status)"
```

```powershell
Get-Date -Format 'yyyy-MM-dd HH:mm'
Get-Service -Name W3SVC, WAS | Select-Object -Property Name, Status | Format-Table -AutoSize | Out-String
```

`Out-String` turns the table into plain text, ready to paste into a code block in a note.

## Example script

```powershell
<#
    Sysadmin Day 2 example: build a ticket note for a service restart.

    Restarts a service (with -WhatIf support), checks the result, and writes
    a note with what, where, when and result, ready to paste into the ticket.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$ServiceName = 'Spooler'
)

$server = $env:COMPUTERNAME
$before = (Get-Service -Name $ServiceName).Status

if ($PSCmdlet.ShouldProcess("$ServiceName on $server", 'Restart service')) {
    Restart-Service -Name $ServiceName
}
$after = (Get-Service -Name $ServiceName).Status

# The note: what, where, when, result. Short, complete, no secrets.
@"
What:   Restarted service $ServiceName
Where:  $server
When:   $(Get-Date -Format 'yyyy-MM-dd HH:mm')
Who:    $(whoami)
Result: status before $before, after $after
"@
```

!!! example "Three ways"
    Getting the facts for a ticket note:

    - **Click:** read the server name from System properties, the time from the clock, the status from Services, and type them in.
    - **Command:** `hostname`, `Get-Date`, `Get-Service`, and copy the output.
    - **At scale:** a script like the example that builds the note for every server it touched, so the note is exact and complete every time.

!!! info "Automate it"
    A script that writes its own ticket note never forgets the server name or the time. Sysadmin Day 17 goes further and posts the note to Redmine for you.

## Lab

1. Run the first **Try it** block. Is everything a reader needs in that one line?
2. Run the example script (`C:\Lab\Scripts\day-02-Restart-WithNote.ps1`) with `-WhatIf`, then without. Paste its note into a text file in `C:\Lab\Notes`.
3. On your lab Redmine: create an issue for a pretend change, "Restart the Print Spooler on LAB-WEB01 and LAB-WEB02". Set the tracker, assign it to yourself and set it to In Progress.
4. Add one note per server, each with what, where, when and result, and a code block holding the command output.
5. Add a watcher, then resolve the issue with a closing note that proves the result on both servers.
6. Open the project's **Activity** tab and find your updates. Could someone who wasn't there follow what happened?

## Check yourself

1. What four things belong in every change note?

    ??? question "Answer"
        What was done, where (exact server), when, and the result.

2. Why open the ticket before you start, not after?

    ??? question "Answer"
        So the work has an owner, a number and a time from the start, people can see a change is in progress, and nothing is lost if you're interrupted.

3. What's the difference between the assignee and a watcher in Redmine?

    ??? question "Answer"
        The assignee owns the next step. Watchers are only notified of updates.

4. What does "close it with proof" mean?

    ??? question "Answer"
        Close it only after checking the result on every server, and say in the closing note how you checked, with evidence attached.
