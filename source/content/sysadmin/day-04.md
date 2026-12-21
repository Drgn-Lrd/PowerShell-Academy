# Day 4: Evidence: screenshots, scripts and logs

**Goal:** attach the evidence a reader needs to trust a ticket: the exact error text, the script you ran, its output or log, and a screenshot where a picture says it better.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Evidence turns "trust me" into "see for yourself"

"Fixed, works now" asks the reader to trust you. "Fixed: before, the site returned 503 (screenshot 1); after, 200 OK (screenshot 2); script and log attached" lets them check. Evidence also saves the next person: the error text you pasted is the thing they'll search for when it happens again (Day 5).

Four kinds of evidence cover nearly everything.

### 1. The exact error, as text

Copy the error message as **text** into the note, even if you also attach a screenshot. Text can be searched; a picture can't.

- Copy the whole message, including codes like `0x80070005`, event IDs like `7031`, and HTTP status codes like `503`.
- Put it in a code block, so the spacing and every character survive.
- Say where it came from: "Event Viewer, System log, 10:31" or "IIS log on LAB-WEB02".

### 2. The script you ran

If you ran a script, attach **the script itself**, the exact file, not a description of it. Then anyone can see precisely what was done, rerun it to check, or reuse it next time. A one-line command can go straight into a code block in the note.

### 3. The output or the log

Attach what the script printed, or the log it wrote. Two habits make that easy:

- **Have scripts write their own output to a file** with a date and time in the name, like `Patch-2026-12-19_1042.log`. `Tee-Object` shows output on screen *and* saves it; `Export-Csv` saves results as a table.
- **`Start-Transcript`** records everything in the PowerShell window, commands and output, until `Stop-Transcript`. Start one before a manual change and attach it.

```{.powershell .no-try}
Start-Transcript -Path "C:\Lab\Notes\Change-$(Get-Date -Format 'yyyy-MM-dd_HHmm').txt"
# ... do the work ...
Stop-Transcript
```

### 4. A screenshot, when a picture is clearer

Screenshots are best for things that are visual or hard to copy: an error dialog, a monitoring graph, a console setting, the state of a page. **Win+Shift+S** opens the Snipping Tool's snip so you can grab just the part that matters.

- Crop to what matters, so the reader doesn't hunt.
- Make sure nothing private is in the frame: other windows, email, passwords, personal data.
- Name it so the note can refer to it: `LAB-WEB02-before-503.png`.

### In Redmine

| Task | How |
| --- | --- |
| Attach a file | **Edit** the issue (or start a new note), then **Choose files** or drag files onto the attachment area. Each file can have a description. |
| Paste an image | In recent Redmine versions you can paste or drag an image straight into the note box; it uploads and inserts a link. |
| Show an image in the note | Textile: `!LAB-WEB02-before-503.png!`. Markdown: `![](LAB-WEB02-before-503.png)`. The file must be attached to the same issue. |
| Code or command output | Textile: `<pre>` ... `</pre>`. Markdown: three backticks on the lines before and after. |
| Link another issue | Type `#123` in the note. |

Your Redmine admin sets the maximum file size. Zip a large log, or attach the part that matters and say where the rest is kept.

!!! abstract "Ticket it"
    For every change: the error as text in a code block, the script attached, its output or log attached, and a screenshot only where a picture is clearer. Refer to each attachment by name in the note.

!!! success "Name it"
    Put the server name in every evidence file name and screenshot name, like `LAB-WEB02-after.png`. Evidence that doesn't say which server it came from proves nothing about any of them.

!!! warning "Security"
    Logs and transcripts can contain more than you meant to share: usernames, internal paths, connection strings, sometimes passwords typed by mistake. Read a log before you attach it, and cut anything sensitive. Never attach a file that holds a credential.

## Try it

Save a command's output to a dated file and show it on screen at the same time:

```powershell
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
Get-Service -Name W3SVC, WAS, W32Time | Tee-Object -FilePath "C:\Lab\Notes\services-$stamp.txt"
Get-ChildItem -Path C:\Lab\Notes
```

Get an error's exact text, ready to paste into a code block:

```powershell
Get-Item -Path C:\Lab\NotThere -ErrorAction SilentlyContinue
$Error[0].Exception.Message
$Error[0].CategoryInfo.ToString()
```

Save results as a table you can attach:

```powershell
Get-Service -Name W3SVC, WAS, W32Time |
    Select-Object -Property Name, Status, StartType |
    Export-Csv -Path C:\Lab\Notes\services.csv -NoTypeInformation
Get-Content -Path C:\Lab\Notes\services.csv
```

## Example script

```powershell
<#
    Sysadmin Day 4 example: a change that collects its own evidence.

    Checks a service before and after a restart and writes everything
    a ticket needs into one dated folder: before.csv, after.csv and
    a log of each step. Attach the folder's files to the ticket.
#>
param(
    [string]$ServiceName = 'Spooler',
    [string]$EvidenceRoot = 'C:\Lab\Notes'
)

$server = $env:COMPUTERNAME
$stamp  = Get-Date -Format 'yyyy-MM-dd_HHmm'
$folder = Join-Path -Path $EvidenceRoot -ChildPath "$server-$ServiceName-$stamp"
New-Item -Path $folder -ItemType Directory -Force | Out-Null
$log = Join-Path -Path $folder -ChildPath 'log.txt'

function Write-Log {
    param([string]$Message)
    $line = "$(Get-Date -Format 'HH:mm:ss')  $Message"
    Add-Content -Path $log -Value $line
    $line
}

Write-Log "Start, on $server as $(whoami)"
Get-Service -Name $ServiceName | Select-Object -Property Name, Status, StartType |
    Export-Csv -Path (Join-Path $folder 'before.csv') -NoTypeInformation
Write-Log "Saved before.csv"

Restart-Service -Name $ServiceName
Write-Log "Restarted $ServiceName"

Get-Service -Name $ServiceName | Select-Object -Property Name, Status, StartType |
    Export-Csv -Path (Join-Path $folder 'after.csv') -NoTypeInformation
Write-Log "Saved after.csv. Evidence is in $folder"

Get-ChildItem -Path $folder | Select-Object -Property Name, Length
```

!!! example "Three ways"
    Capturing what happened:

    - **Click:** screenshots with Win+Shift+S, pasted into the ticket.
    - **Command:** `Start-Transcript` before you start and `Stop-Transcript` at the end, then attach the transcript.
    - **At scale:** a script that writes a log, before and after files per server, into one dated folder, like the example.

!!! info "Automate it"
    A script that collects its own evidence never forgets the "before" picture, which is the one people most often wish they had.

## Lab

1. Run the first **Try it** block. Open the file it made. Does its name tell you when it was made?
2. Make the `C:\Lab\NotThere` error and copy its message and category as text. Write a short note with the error in a code block, saying where it came from.
3. Run the example script (`C:\Lab\Scripts\day-04-Restart-WithEvidence.ps1`). List the files it made and read `log.txt`.
4. On your lab VM: take a screenshot of the Services console showing Print Spooler, cropped to just that row, and name it with the server name.
5. On your lab Redmine: open an issue for the restart, attach the evidence files and the screenshot, and show the screenshot inline in a note with the right syntax for your server.
6. Read the log from step 3 as if you were the next person. Is anything missing that you'd want?

## Check yourself

1. Why paste an error as text even when you attach a screenshot of it?

    ??? question "Answer"
        Text can be searched and copied. The next person with the same error will search for its exact words or code.

2. What does `Tee-Object` do?

    ??? question "Answer"
        It passes output along (so you still see it) and also saves a copy to a file or variable.

3. What should every evidence file name include?

    ??? question "Answer"
        The server name, and a date and time, so it's clear where and when it came from.

4. What do you check before attaching a log or transcript?

    ??? question "Answer"
        That it doesn't contain anything sensitive: passwords, connection strings, private data. Cut it out, or don't attach it.
