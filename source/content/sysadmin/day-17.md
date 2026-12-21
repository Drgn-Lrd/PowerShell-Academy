# Day 17: Automating ticket notes

**Goal:** have scripts write their own change log and post their results to a ticket, through the Redmine REST API, with the API key kept out of the script.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Scripts that document themselves

The notes people skip are the ones a script can write: what it checked, on which servers, what it found, what it changed. Two habits make that automatic:

- **The script writes its own log** (Day 4): each step, each server by name, the result, into a dated file.
- **The script posts to the ticket**: a short summary in a note, with the log or CSV attached. The ticket then has the evidence the moment the work finishes, written the same way every time.

### The Redmine REST API

Redmine has a REST API: web addresses that return and accept JSON. Your admin has to enable it (**Administration > Settings > API > Enable REST web service**). Each user has an **API key** (**My account > API access key**) that acts as them, so treat it like a password.

| To | Method and address |
| --- | --- |
| Read an issue (with notes and attachments) | `GET /issues/96.json?include=journals,attachments` |
| List your open issues | `GET /issues.json?assigned_to_id=me` |
| Search | `GET /search.json?q=disk` |
| Create an issue | `POST /issues.json` with `{"issue":{"project_id":"lab","subject":"..."}}` |
| Add a note, change status | `PUT /issues/96.json` with `{"issue":{"notes":"...","status_id":5}}` |
| Upload a file | `POST /uploads.json` with the file's bytes; it returns a **token** |
| Attach the upload | `PUT /issues/96.json` with `"uploads":[{"token":"...","filename":"...","content_type":"..."}]` |

The key goes in an `X-Redmine-API-Key` header. Bodies are JSON with `-ContentType 'application/json'`. A successful `PUT` returns nothing (HTTP 204), which is normal.

Status IDs depend on your Redmine setup; `GET /issue_statuses.json` lists them. In this lab, 2 is In Progress and 5 is Closed.

### Keep the key out of the script

The Intermediate course's credentials lesson applies here. The key lives in a vault, and the script reads it just before the call:

```{.powershell .no-try}
$key = Get-Secret -Name LabRedmineKey -AsPlainText
$headers = @{ 'X-Redmine-API-Key' = $key }
```

Never type the key into the script, a scheduled task's arguments, or a ticket. A script that holds a key can be copied, emailed and committed by mistake; a vault entry can't.

### Uploading a file takes two calls

1. `POST` the file's bytes to `/uploads.json` with `-InFile` and `-ContentType 'application/octet-stream'`. The answer holds a token.
2. `PUT` the issue with a note and an `uploads` list that names the token and the file name.

Build the JSON with `ConvertTo-Json -Depth 4`: the default depth (2) flattens the nested `uploads` list.

!!! abstract "Ticket it"
    A script's note should read like a person's: what ran, on which servers by name, the result in a line or two, and which file is attached. Start it with the script's name, so the reader knows it was automated.

!!! success "Name it"
    Post one line per server in the note, not "3 servers checked". The ticket is then a checklist the next person can read without opening the attachment.

!!! warning "Security"
    An API key acts as you, with all your rights. Keep it in a vault, use a dedicated account with only the projects it needs for unattended scripts, and change the key if it ever lands in a file, a ticket or a chat.

## Try it

Read the key from the vault and list your open issues:

```powershell
$key = Get-Secret -Name LabRedmineKey -AsPlainText
$headers = @{ 'X-Redmine-API-Key' = $key }
(Invoke-RestMethod -Uri 'http://lab-redmine/issues.json?assigned_to_id=me' -Headers $headers).issues |
    Select-Object -Property id, subject, @{ Name = 'status'; Expression = { $_.status.name } }
```

What does the API say without the key?

```powershell
Invoke-RestMethod -Uri 'http://lab-redmine/issues.json'
```

Add a note to the weekly health check issue (#96):

```powershell
$body = @{ issue = @{ notes = "Test note from PowerShell on $env:COMPUTERNAME." } } | ConvertTo-Json -Depth 4
Invoke-RestMethod -Uri 'http://lab-redmine/issues/96.json' -Method Put -Headers $headers -Body $body -ContentType 'application/json'
```

Upload a file and attach it, then read the issue back to check:

```powershell
Get-Service -Name W3SVC, WAS, LabAgent | Select-Object -Property Name, Status | Export-Csv -Path C:\Lab\Notes\services.csv -NoTypeInformation
$up = Invoke-RestMethod -Uri 'http://lab-redmine/uploads.json?filename=services.csv' -Method Post -Headers $headers -InFile C:\Lab\Notes\services.csv -ContentType 'application/octet-stream'
$body = @{ issue = @{ notes = 'Service states attached.'; uploads = @(@{ token = $up.upload.token; filename = 'services.csv'; content_type = 'text/csv' }) } } | ConvertTo-Json -Depth 4
Invoke-RestMethod -Uri 'http://lab-redmine/issues/96.json' -Method Put -Headers $headers -Body $body -ContentType 'application/json'
$issue = (Invoke-RestMethod -Uri 'http://lab-redmine/issues/96.json?include=journals,attachments' -Headers $headers).issue
$issue.journals | Select-Object -Property @{ Name = 'by'; Expression = { $_.user.name } }, notes
$issue.attachments | Select-Object -Property filename, filesize
```

## Example script

```powershell
<#
    Sysadmin Day 17 example: post a note (and a file) to a Redmine issue.

    Reads the API key from the vault just before the call, adds the note,
    and attaches a file if you give one. Other scripts can call this at
    the end of their work so the ticket gets the results automatically.
#>
param(
    [Parameter(Mandatory)]
    [int]$IssueId,

    [Parameter(Mandatory)]
    [string]$Note,

    # Optional: a file to attach, like a CSV or log.
    [string]$AttachPath,

    [string]$RedmineUrl = 'http://lab-redmine'
)

# The key never appears in this file: it comes from the vault.
$headers = @{ 'X-Redmine-API-Key' = (Get-Secret -Name LabRedmineKey -AsPlainText) }

$issue = @{ notes = $Note }

if ($AttachPath) {
    $fileName = Split-Path -Path $AttachPath -Leaf
    $upload = Invoke-RestMethod -Uri "$RedmineUrl/uploads.json?filename=$fileName" -Method Post -Headers $headers `
        -InFile $AttachPath -ContentType 'application/octet-stream'
    $issue.uploads = @(@{ token = $upload.upload.token; filename = $fileName; content_type = 'application/octet-stream' })
}

$body = @{ issue = $issue } | ConvertTo-Json -Depth 4
Invoke-RestMethod -Uri "$RedmineUrl/issues/$IssueId.json" -Method Put -Headers $headers -Body $body -ContentType 'application/json'

# Read it back, so the script reports what the ticket really holds.
$check = (Invoke-RestMethod -Uri "$RedmineUrl/issues/$IssueId.json?include=journals,attachments" -Headers $headers).issue
[pscustomobject]@{
    Issue       = $IssueId
    Notes       = $check.journals.Count
    Attachments = ($check.attachments.filename -join ', ')
    LastNote    = ($check.journals | Select-Object -Last 1).notes
}
```

!!! example "Three ways"
    Getting results into a ticket:

    - **Click:** copy the output, paste it into a note, attach the file in the browser.
    - **Command:** `Invoke-RestMethod` to the Redmine API, as in **Try it**.
    - **At scale:** every check script ends by calling a helper like the example, so each run posts its own results to its ticket.

!!! info "Automate it"
    The weekly health check (Day 19) ends by posting one line per server and its CSV to the same issue each week. The issue becomes a history anyone can read, and nobody has to remember to paste it.

## Lab

1. Run the first **Try it** block. Which issues are assigned to you?
2. Run the call without the key. What status does it return, and what does that tell you?
3. Add a note to #96, then upload `services.csv` and attach it. Read the issue back: is your note and the file there?
4. Run the example script: `C:\Lab\Scripts\day-17-Add-TicketNote.ps1 -IssueId 96 -Note 'day-17-Add-TicketNote.ps1: LAB-WEB01 services checked.' -AttachPath C:\Lab\Notes\services.csv`.
5. Search Redmine for `disk` through the API (`http://lab-redmine/search.json?q=disk`). What did you find?
6. Open the example script and check: where does the key come from, and could it leak into the ticket?

## Check yourself

1. How does a script prove who it is to the Redmine API?

    ??? question "Answer"
        With the user's API key in an X-Redmine-API-Key header. The key acts as that user.

2. Why read the key from a vault instead of the script?

    ??? question "Answer"
        Scripts get copied, emailed and committed. A key in the script leaks with it; a vault entry stays with the account that can read it.

3. Why does uploading a file take two calls?

    ??? question "Answer"
        The first sends the bytes and gets back a token; the second attaches that token to the issue, with a note.

4. Why use `ConvertTo-Json -Depth 4` for the body?

    ??? question "Answer"
        The default depth of 2 flattens nested parts like the uploads list into text, and Redmine rejects or ignores them.
