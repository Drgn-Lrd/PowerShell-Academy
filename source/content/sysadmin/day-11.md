# Day 11: Moving files between servers

**Goal:** copy files to other servers the right way for the job (a share, a remote session or robocopy), and prove every file arrived intact by comparing hashes on both ends.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Three ways to copy

**The click way: a share.** Open `\\LAB-WEB02\C$\Deploy` (or a proper share like `\\LAB-WEB02\Deploy`) in File Explorer and drag the folder in. Fine for a few files to one server. It gives you no log, it stops if the network blips, and on a big copy it's easy to miss a failed file in the progress window.

**The command way: Copy-Item through a remote session.** A **PSSession** is a lasting connection to another server over PowerShell remoting (WinRM, the same thing `Invoke-Command` uses). `Copy-Item` can send files through it, so you don't need a share or the C$ admin share opened to you:

```{.powershell .no-try}
$s = New-PSSession -ComputerName LAB-WEB02
Copy-Item -Path C:\Lab\Deploy\LabApp-2.4 -Destination C:\Deploy -ToSession $s -Recurse
Remove-PSSession $s
```

`-FromSession` copies the other way. Close sessions with `Remove-PSSession` when you're done.

**The big-job way: robocopy.** Built into Windows, made for large or unreliable copies:

```{.powershell .no-try}
robocopy C:\Lab\Deploy\LabApp-2.4 \\LAB-WEB02\C$\Deploy\LabApp-2.4 /E /Z /R:3 /W:10 /LOG:C:\Lab\Notes\robocopy-web02.log
```

| Switch | What it does |
| --- | --- |
| `/E` | Copy subfolders, including empty ones |
| `/Z` | Restartable mode: an interrupted file resumes where it stopped |
| `/R:3 /W:10` | Retry a failed file 3 times, 10 seconds apart (the defaults are a million retries, 30 seconds apart) |
| `/LOG:file` | Write everything to a log file instead of the screen (`/TEE` for both) |
| `/L` | List only: show what it would do and copy nothing |
| `/MIR` | Mirror: make the destination match the source, **deleting** anything extra there |

Run robocopy again after an interruption and it skips what's already there, so a rerun *is* the resume. Its exit code is a bit set, not "0 means success": 0 means nothing to copy, 1 means files copied, 2 means extra files found, and 8 or more means something failed.

### Why /MIR deserves care

`/MIR` deletes files in the destination that aren't in the source. Point it at the wrong folder, or swap source and destination, and it deletes a server's files quickly and thoroughly. Always run it with `/L` first, read what it would delete, and only then run it for real.

### Prove it arrived: hashes on both ends

A copy that "finished" isn't proof. A file **hash** is a fingerprint of a file's contents: the same file gives the same hash, and any change gives a different one. Hash the source, hash the copy on the destination, and compare:

```{.powershell .no-try}
$local  = Get-ChildItem C:\Lab\Deploy\LabApp-2.4 -Recurse -File | Get-FileHash
$remote = Invoke-Command -ComputerName LAB-WEB02 { Get-ChildItem C:\Deploy\LabApp-2.4 -Recurse -File | Get-FileHash }
Compare-Object -ReferenceObject $local.Hash -DifferenceObject $remote.Hash
```

No output from `Compare-Object` means every hash matched. Also compare the counts: a missing file has no hash to mismatch.

!!! abstract "Ticket it"
    Attach the robocopy log (or the list of copied files), and the hash comparison for each server: the file count on both ends and "no differences". That's the proof the deployment is complete everywhere.

!!! success "Name it"
    Copy and verify per server, by name. "Copied to the web servers" doesn't show that LAB-WEB02 got all seven files; a hash check per server does.

!!! warning "Security"
    The C$ admin share gives full access to a server's drive: use it only when you need to and your account is allowed. A remote session uses the access you already have through PowerShell remoting, and leaves no share open. Never copy credentials or certificate files to a share anyone can read.

## Try it

Ticket #104 asks for LabApp 2.4 on both web servers. What's in the package?

```powershell
Get-ChildItem -Path C:\Lab\Deploy\LabApp-2.4 -Recurse -File | Select-Object -Property FullName, Length
```

Open sessions to both web servers and make the target folder:

```powershell
$s = New-PSSession -ComputerName LAB-WEB01, LAB-WEB02
$s
Invoke-Command -Session $s -ScriptBlock { New-Item -Path C:\Deploy -ItemType Directory -Force | Out-Null }
```

Copy the package to LAB-WEB02 through its session, then check the hashes on both ends:

```powershell
$web02 = $s | Where-Object ComputerName -eq 'LAB-WEB02'
Copy-Item -Path C:\Lab\Deploy\LabApp-2.4 -Destination C:\Deploy -ToSession $web02 -Recurse
$local  = Get-ChildItem -Path C:\Lab\Deploy\LabApp-2.4 -Recurse -File | Get-FileHash
$remote = Invoke-Command -Session $web02 -ScriptBlock { Get-ChildItem -Path C:\Deploy\LabApp-2.4 -Recurse -File | Get-FileHash }
"Files: $($local.Count) here, $($remote.Count) on LAB-WEB02"
Compare-Object -ReferenceObject $local.Hash -DifferenceObject $remote.Hash
Remove-PSSession -Session $s
```

The robocopy way, with a log. Run it twice: the second run skips everything already there, which is how it resumes after an interruption:

```powershell
robocopy C:\Lab\Deploy\LabApp-2.4 \\LAB-WEB02\C$\Deploy\LabApp-2.4-robo /E /Z /R:3 /W:10 /LOG:C:\Lab\Notes\robocopy-web02.log
Get-Content -Path C:\Lab\Notes\robocopy-web02.log | Select-Object -Last 3
robocopy C:\Lab\Deploy\LabApp-2.4 \\LAB-WEB02\C$\Deploy\LabApp-2.4-robo /E /Z /R:3 /W:10
```

## Example script

```powershell
<#
    Sysadmin Day 11 example: copy a folder to servers and prove it arrived.

    For each server: copy the folder through a remote session, hash every
    file on both ends, and report the counts and any file that doesn't
    match. Attach the output to the deployment ticket.
#>
param(
    [Parameter(Mandatory)]
    [string]$Source,

    # The folder on each server to copy into.
    [string]$Destination = 'C:\Deploy',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

$leaf  = Split-Path -Path $Source -Leaf
$local = Get-ChildItem -Path $Source -Recurse -File | Get-FileHash

foreach ($server in $ComputerName) {
    $session = New-PSSession -ComputerName $server
    try {
        Invoke-Command -Session $session -ArgumentList $Destination -ScriptBlock {
            param($Folder)
            New-Item -Path $Folder -ItemType Directory -Force | Out-Null
        }
        Copy-Item -Path $Source -Destination $Destination -ToSession $session -Recurse -Force

        $remote = Invoke-Command -Session $session -ArgumentList (Join-Path $Destination $leaf) -ScriptBlock {
            param($Folder)
            Get-ChildItem -Path $Folder -Recurse -File | Get-FileHash
        }
        $diff = Compare-Object -ReferenceObject $local.Hash -DifferenceObject $remote.Hash

        [pscustomobject]@{
            Server      = $server
            SourceFiles = $local.Count
            CopiedFiles = $remote.Count
            Result      = if (-not $diff -and $local.Count -eq $remote.Count) { 'MATCH' } else { 'MISMATCH' }
        }
    }
    finally {
        Remove-PSSession -Session $session
    }
}
```

!!! example "Three ways"
    Getting files onto another server:

    - **Click:** drag and drop over a share in File Explorer. A few files, one server.
    - **Command:** `Copy-Item -ToSession` through a PSSession, no share needed.
    - **At scale:** robocopy with `/Z`, retries and a log for large or interrupted jobs, or a loop like the example for many servers, always with a hash check.

!!! info "Automate it"
    The hash check is the step people skip when they copy by hand. Put it in the copy script, and every deployment comes with its own proof, per server.

## Lab

1. Run the **Try it** blocks up to the copy. How many files are in the package?
2. Run the copy and hash block. Do the counts match, and does `Compare-Object` print anything?
3. Run the robocopy block. What does the second run's summary show under Copied and Skipped, and why?
4. Run the example script (`C:\Lab\Scripts\day-11-Copy-Verified.ps1 -Source C:\Lab\Deploy\LabApp-2.4`). Is every server MATCH?
5. Run `robocopy C:\Lab\Deploy\LabApp-2.4 \\LAB-WEB02\C$\Deploy\LabApp-2.4-robo /MIR /L` after making an extra file there with `Set-Content -Path \\LAB-WEB02\C$\Deploy\LabApp-2.4-robo\old.txt -Value x`. What would /MIR delete?
6. On your lab VMs: copy a large folder with robocopy `/Z`, stop it partway with Ctrl+C, run it again, and read the log.
7. Write the note for ticket #104: way used, each server by name, file counts and the hash result.

## Check yourself

1. What does `/Z` add, and how do you resume an interrupted robocopy?

    ??? question "Answer"
        Restartable mode, so a file that was cut off resumes. Resuming the job is just running the same command again: it skips files already copied.

2. Why run `/MIR` with `/L` first?

    ??? question "Answer"
        /MIR deletes destination files that aren't in the source. /L lists what it would copy and delete without doing it.

3. What proves a copy arrived intact?

    ??? question "Answer"
        The same file count on both ends and matching hashes for every file.

4. Why prefer a remote session to the C$ share?

    ??? question "Answer"
        It uses the PowerShell remoting access you already have and leaves no share open, and it works where admin shares are blocked.
