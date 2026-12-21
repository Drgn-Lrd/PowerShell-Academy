# Day 5: Finding past fixes

**Goal:** search before you start, write tickets the next person can find, link related tickets, and turn a fix you keep repeating into a how-to page.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Search first

Most problems have happened before. The fastest fix is the one someone already found, wrote down and attached evidence to. So the first step of any ticket is a search:

1. **The exact error text or code** (`0x80070005`, `Event 7031`, `HTTP 503.2`). The most precise search you can make.
2. **The server name**, to see its recent history: what changed there last week?
3. **The symptom in plain words** ("site slow", "certificate warning", "backup failed").

Five minutes of searching often saves an afternoon. It also tells you if a change on another ticket caused this one.

### Write titles and notes people can find

A ticket is only findable if it contains the words the next person will search for. That's why Day 4 insisted on error text as text. Three habits:

- **A specific title**: symptom, server, and the error if there is one. "IIS 503 on LAB-WEB02 after app pool crash (Event 5002)" beats "Website issue".
- **The exact error** in a note, in a code block, word for word.
- **The fix in plain words** in the closing note: what caused it, what fixed it, how to check. "Cause: the app pool's identity password expired. Fix: reset it and restarted the pool. Check: the site returns 200." That sentence is what the next person needs.

### Link related tickets

When tickets are connected, say so. A recurring problem, a change that caused a fault, a fix that needs a follow-up: linking them lets the next person follow the chain instead of rediscovering it.

### Turn a repeat fix into a how-to

If you've fixed the same thing three times, write it up once as a **how-to page**: symptoms, cause, step-by-step fix, how to check, and links to the tickets where it happened. Next time, the fix is a link, and someone newer can do it safely.

### In Redmine

| Task | How |
| --- | --- |
| Quick search | The search box at the top right searches issues, notes, wiki pages and more. Put an exact phrase in "double quotes". |
| Filter issues | **Issues** tab, then **Filters**: by status, tracker, assignee, subject, and fields your admin added (like a server field). Add **any status** to include closed issues. |
| Save a search you use often | After setting filters, **Save** turns them into a **custom query** in the sidebar, like "Open issues for LAB-SQL01". |
| Link issues | On the issue, **Related issues** > **Add**: *related to*, *duplicates*, *blocks*, *precedes*. Or type `#123` in a note. |
| Write a how-to | The project's **Wiki**. Link to it from tickets with `[[Page name]]`, and to tickets from it with `#123`. |

Remember to include **closed** issues when you search: that's where the fixes are.

!!! abstract "Ticket it"
    Start every ticket with a search, and note what you searched for and what you found ("Searched '0x80070005' and LAB-SQL01: same error in #412, fixed by permissions on the update cache"). Link the tickets you found.

!!! success "Name it"
    Put the exact server name in every ticket title or a server field. Then "everything that happened on LAB-SQL01" is one search, and the history of a server is easy to read before you change it.

!!! warning "Security"
    How-to pages are read by many people. Write "reset the service account password in the password vault", never the password itself, and never paste internal secrets into a wiki page or an issue so it's easier to find.

## Try it

PowerShell can search your own notes and logs too. Make three pretend ticket notes, then search them:

```powershell
New-Item -Path C:\Lab\Notes\Tickets -ItemType Directory -Force | Out-Null
Set-Content -Path C:\Lab\Notes\Tickets\412.txt -Value 'LAB-SQL01 Windows Update failed 0x80070005. Cause: permissions on the update cache. Fixed by resetting them.'
Set-Content -Path C:\Lab\Notes\Tickets\430.txt -Value 'LAB-WEB02 IIS 503 after app pool crash, Event 5002. Cause: identity password expired.'
Set-Content -Path C:\Lab\Notes\Tickets\455.txt -Value 'LAB-WEB01 certificate renewed and bound. Verified 200 OK.'

Select-String -Path C:\Lab\Notes\Tickets\*.txt -Pattern '0x80070005'
Select-String -Path C:\Lab\Notes\Tickets\*.txt -Pattern 'LAB-WEB'
```

`Select-String` shows the file, the line number and the matching line, so you know where to look.

```powershell
Select-String -Path C:\Lab\Notes\Tickets\*.txt -Pattern 'Cause: (.+)' |
    ForEach-Object { [pscustomobject]@{ Ticket = $_.Filename; Cause = $_.Matches[0].Groups[1].Value } }
```

## Example script

```powershell
<#
    Sysadmin Day 5 example: search exported ticket notes and logs
    for an error code or server name, newest first.

    Useful when you have a folder of exported tickets, transcripts and logs
    and want to know: has this happened before, and what fixed it?
#>
param(
    # What to look for: an error code, a server name, a phrase.
    [ValidateNotNullOrEmpty()]
    [string]$Pattern = 'LAB-WEB01',

    [string]$Path = 'C:\Lab\Notes'
)

Get-ChildItem -Path $Path -Recurse -File -Include *.txt, *.log, *.csv |
    Sort-Object -Property LastWriteTime -Descending |
    Select-String -Pattern $Pattern -SimpleMatch |
    Select-Object -Property @{ Name = 'File'; Expression = { Split-Path -Path $_.Path -Leaf } },
                            LineNumber,
                            @{ Name = 'Text'; Expression = { $_.Line.Trim() } }
```

!!! example "Three ways"
    Finding a past fix:

    - **Click:** the Redmine search box and issue filters, including closed issues.
    - **Command:** `Select-String` across exported notes, transcripts and logs, as in **Try it**.
    - **At scale:** a saved Redmine query per server or error type, or the Redmine REST API (Day 17) to pull every matching issue into a report.

!!! info "Automate it"
    A saved query like "closed issues mentioning this server" turns a search you'd type every week into one click, and it's the first thing to check before any change on that server.

## Lab

1. Run the **Try it** blocks. Which ticket mentions `0x80070005`, and what was the cause?
2. Search the pretend tickets for `IIS`, then for `Event 5002`. Which search is more precise?
3. Run the example script (`C:\Lab\Scripts\day-05-Find-PastFix.ps1 -Pattern LAB-WEB01`).
4. Rewrite these titles so the next person could find them: "Website issue", "Fixed the thing on SQL", "Cert".
5. On your lab Redmine: search for an error you seeded earlier (including closed issues), save the filter as a custom query, and link the old issue to a new one.
6. On your lab Redmine: write a wiki how-to for one fix you've done twice, with symptoms, cause, steps, a check, and links to the tickets.

## Check yourself

1. What three things should you search for before starting a ticket?

    ??? question "Answer"
        The exact error text or code, the server name, and the symptom in plain words.

2. What makes a ticket findable later?

    ??? question "Answer"
        A specific title with the symptom, server and error; the exact error text in a note; and a closing note that states the cause and fix in plain words.

3. Why include closed issues in a Redmine search?

    ??? question "Answer"
        That's where the fixes are. Open issues are problems still being worked on.

4. When should a fix become a how-to page?

    ??? question "Answer"
        When it keeps coming back, for example the third time you fix the same thing. Then the next fix is a link, and someone newer can do it safely.
