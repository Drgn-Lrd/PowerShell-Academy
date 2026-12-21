# Session 2: What changes for your scripts

**Goal:** know which commands were removed or changed in PowerShell 7, how 5.1-only modules still load, why file encoding changes, and how to test a script before you move it.

**Time:** about 40 minutes, including the exercise.

## Read

### Most scripts just work

Most of what you've written in this site's courses runs in PowerShell 7 unchanged: variables, loops, functions, `Invoke-Command`, `Get-CimInstance`, `Get-WinEvent`, CSV and JSON, error handling. The problems are a short, known list, so check for them on purpose rather than finding them in production.

### Removed or changed commands

| In 5.1 | In PowerShell 7 | Use instead |
| --- | --- | --- |
| `Get-WmiObject` and the other `*-WmiObject` cmdlets | Removed | `Get-CimInstance`, `Invoke-CimMethod` |
| `Get-EventLog`, `Clear-EventLog`, `Write-EventLog` | Removed | `Get-WinEvent` (and `New-WinEvent` or a .NET call to write) |
| `-ComputerName` on `Get-Service`, `Set-Service`, `Get-Process` and others | Removed | `Invoke-Command -ComputerName ... -ScriptBlock { ... }` |
| `Test-Connection` | Changed: `-TargetName` (with `-ComputerName` as an alias), different output | Check what your script reads from its output |
| `Invoke-WebRequest` | `-UseBasicParsing` does nothing; no `ParsedHtml` | Parse the content yourself |
| Workflows, snap-ins, `*-Transaction` | Removed | Functions, modules, `ForEach-Object -Parallel` (Session 3) |

The `-ComputerName` change is the one most admin scripts hit. In 5.1 `Get-Service -ComputerName LAB-WEB01` uses its own older remote protocol; in 7 every remote command goes through remoting, which is the better habit anyway, since it's one protocol, logged and controlled in one place. The Sysadmin course already teaches `Invoke-Command` for this, so scripts written that way move cleanly.

### Modules: native, compatible, or not at all

A module says which editions it supports in its manifest (`CompatiblePSEditions`). In PowerShell 7:

- **Native:** modules written for 7 (or for both) load normally. Many Windows modules now do, including recent versions of the SqlServer module.
- **Compatibility layer:** a Windows module that only supports 5.1 is loaded through the **Windows PowerShell compatibility** feature: PowerShell 7 starts a hidden 5.1 process and runs the module's commands there. You can ask for it with `Import-Module -Name <name> -UseWindowsPowerShell`, and for modules in the Windows folders it happens by itself, with a warning.
- **Not at all:** a few modules don't work either way.

The compatibility layer works like remoting: what comes back is a **deserialized** copy of each object, with its properties but without its methods. A script that calls a method on what a 5.1-only module returns will break there, even though the command itself worked.

### Encoding

The quiet change that breaks the most files:

| Command | 5.1 default | PowerShell 7 default |
| --- | --- | --- |
| `Out-File`, `>` | UTF-16 ("Unicode") | UTF-8 without a BOM |
| `Set-Content`, `Add-Content` | The system's ANSI code page | UTF-8 without a BOM |
| Reading a script file with no BOM | ANSI | UTF-8 |

Two problems come from this:

- A file written by 7 and read by a 5.1 script (or another tool) may show `Ã©` where `é` should be, or a strict tool may reject it.
- A 5.1 script with non-English characters saved as UTF-8 **without** a BOM reads correctly in 7 but garbled in 5.1.

That's why every example script on this site is saved as UTF-8 **with** a BOM: both versions read it the same way. When a file's format matters to something else (a config file, a CSV for another system), say the encoding with `-Encoding` rather than trusting the default.

!!! example "Three ways"
    Checking a script for PowerShell 7 problems:

    - **Read it:** search it for `WmiObject`, `EventLog`, `-ComputerName` and `-Encoding`, and check each against the table above.
    - **Run it:** run it in PowerShell 7 against the lab and read every error and warning.
    - **Analyze it:** PSScriptAnalyzer's compatibility rules report commands and parameters that don't exist in a target version, without running anything.

!!! abstract "Ticket it"
    When you test a script in 7, record the script, the PowerShell 7 version, what failed, what you changed and that it still works in 5.1 if both will run it.

!!! warning "Security"
    Test in the lab, never by running a production script in a new version to "see what happens". A script that half-works can do half a change.

## Try it

These run in the lab's 5.1 console. First the old commands, which PowerShell 7 doesn't have:

```powershell
Get-WmiObject -Class Win32_OperatingSystem -ComputerName LAB-WEB01 | Select-Object -Property CSName, Caption
Get-EventLog -LogName System -Newest 3 | Select-Object -Property TimeGenerated, Source, EventID
```

The same information the way that works in both:

```powershell
Get-CimInstance -ClassName Win32_OperatingSystem -ComputerName LAB-WEB01 | Select-Object -Property CSName, Caption
Get-WinEvent -LogName System -MaxEvents 3 | Select-Object -Property TimeCreated, ProviderName, Id
```

A remote service check, the 5.1-only way and the way that works in both:

```powershell
Get-Service -ComputerName LAB-WEB01 -Name W3SVC
Invoke-Command -ComputerName LAB-WEB01 -ScriptBlock { Get-Service -Name W3SVC }
```

Writing a file with the encoding said out loud, so both versions write the same bytes:

```powershell
'Server,Status' | Set-Content -Path C:\Lab\Notes\status.csv -Encoding UTF8
Get-Content -Path C:\Lab\Notes\status.csv
```

Finding the lines in the lab's scripts that need a look. The hyphen in `-ComputerName` keeps `$env:COMPUTERNAME` out of the results, and no output means none of them use the commands in the table:

```powershell
Select-String -Path C:\Lab\Scripts\*.ps1 -Pattern 'WmiObject|Get-EventLog|-ComputerName' |
    Select-Object -Property Filename, LineNumber, Line -First 10
```

## Exercise

1. Pick three scripts from your course work (or `C:\Lab\Scripts` on your lab VM), one that uses remote commands, one that writes files and one you didn't write.
2. Search each for the patterns in Try it. List the lines that need a look.
3. Run each in PowerShell 7 against the lab. Write down every error and warning.
4. Fix what breaks, using the table in Read. Run the fixed script in **both** versions.
5. For a script that writes a file, compare the file from each version with `Format-Hex -Path <file> | Select-Object -First 1`. Can you see the BOM, or the UTF-16 bytes?
6. Write a ticket note for one script: what broke in 7, the fix, and the test in both versions.

## Check yourself

1. What replaces `Get-Service -ComputerName` in PowerShell 7?

    ??? question "Answer"
        Invoke-Command -ComputerName with Get-Service inside the script block.

2. What's the catch with a module loaded through the Windows PowerShell compatibility layer?

    ??? question "Answer"
        Its commands run in a hidden 5.1 process, so what comes back is deserialized: properties, but no methods.

3. What's the default encoding for `Set-Content` in PowerShell 7, and why does it matter for 5.1?

    ??? question "Answer"
        UTF-8 without a BOM. Windows PowerShell 5.1 reads a file with no BOM as ANSI, so non-English characters come out wrong.

4. Why are this site's scripts saved as UTF-8 with a BOM?

    ??? question "Answer"
        So both Windows PowerShell 5.1 and PowerShell 7 read them the same way.
