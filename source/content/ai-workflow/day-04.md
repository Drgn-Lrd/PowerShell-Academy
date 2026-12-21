# Session 4: Writing scripts with AI

**Goal:** describe a script clearly enough that the first draft is close, then review it, test it in the lab and run it with `-WhatIf` before it ever touches a real server. The draft is the assistant's; the script you run is yours.

**Time:** about 45 minutes, including the exercise.

## Read

### Describe the job like a ticket

The clearer the request, the better the draft. Write it the way you'd write a good ticket for a colleague:

```text
Write a Windows PowerShell 5.1 script that:
- reads server names from a text file, one per line (path is a parameter)
- for each server, gets the certificates in Cert:\LocalMachine\My that expire
  within N days (N is a parameter, default 60, between 1 and 365)
- outputs one object per certificate: server, subject, thumbprint, days left
- reports servers that don't answer, by name, instead of skipping them
- is read-only: it must not change anything
- uses full cmdlet names, no aliases, and has comment-based help
```

That request names the **version** (5.1, not 7), the **inputs** and their limits, the **output**, what to do on **failure**, the **safety** rule, and the **style**. Each one you leave out is a guess the assistant makes for you.

For a script that **changes** something, add: *"Support -WhatIf and -Confirm with SupportsShouldProcess, and back up anything before changing it."*

### The draft is yours now

Whatever the assistant writes, **you** are the one who runs it, signs it and answers for it. So review it as if a new colleague wrote it:

1. **Read every line.** If you can't explain a line, ask (Session 3) or remove it.
2. **Check every cmdlet and parameter** exists in 5.1 (`Get-Command`, `Get-Help`). Made-up parameters are the most common mistake.
3. **Check the safety rules** you asked for are really there: `-WhatIf` support, no deletes outside the path, no hard-coded credentials.
4. **Check the edge cases:** an empty list, a server that's down, a file that's missing, a value at the limit.
5. **Run it in the lab**, read-only parts first, changes with `-WhatIf` first.

The Expert course's review checklist (Month 3) is the full version of this list.

### Improve it by asking, not by accepting

When something's wrong, say what and ask for a fix: *"Line 18 uses Get-CimInstance with a parameter that doesn't exist in 5.1. Fix it, and keep everything else the same."* Then check the fix the same way. Don't paste error messages from real servers without sanitizing them (Session 2).

!!! warning "Security"
    Never run AI-written code on a production server without reading and testing it first, and never give it more rights than it needs. A draft that "looks right" and deletes from the wrong path is the classic failure. Read it, run it in the lab, run it with `-WhatIf`, then decide.

## Try it

Here's a draft an assistant might write for "list stopped automatic services". It has two problems. Run it, then check it:

```powershell
Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -eq 'Stopped' } |
    Select-Object -Property Name, DisplayName, Status, StartType
Get-Help -Name Get-Service -Parameter StartupType
Get-Service -Name Spooler | Get-Member -Name StartType
```

The first command works. But suppose the draft had used `Get-Service -StartupType Automatic`: the help check above shows `Get-Service` has no such parameter, even though `Set-Service` does. That's the kind of mix-up to catch before running anything.

## Exercise

1. Write a request for a small **read-only** report script, using the template in the reading: server list from a file, one check per server, one object per result, failures reported by name.
2. Ask your approved assistant for the script.
3. Review it with the five steps. Write down every problem you find, even small ones.
4. Ask for fixes to the problems, one message at a time, and check each fix.
5. Run it in the lab against the lab server list. Does it report the server that doesn't answer?
6. Compare the final script with the Month 2 lessons: does it use parameters with validation, `[CmdletBinding()]`, and `Write-Verbose`? If not, add them yourself.

## Check yourself

1. Name four things a good script request should state.

    ??? question "Answer"
        Any four of: the PowerShell version, the inputs and their limits, the output, what to do on failure, the safety rules (read-only or -WhatIf), the style (full names, help).

2. Who is responsible for a script an assistant drafted?

    ??? question "Answer"
        You are: the person who reviews it, runs it and signs it.

3. What's the most common mistake in AI-written PowerShell, and how do you catch it?

    ??? question "Answer"
        Made-up cmdlets or parameters, or ones from a different version. `Get-Command` and `Get-Help -Parameter` catch them.
