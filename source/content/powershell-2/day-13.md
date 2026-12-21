# Day 13: Scripts that change things safely

**Goal:** write a change script that backs up first, changes, reads back to verify, rolls everything back if any check fails, and restarts only what needs it.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The pattern

Every script that changes something on a server should follow the same five steps:

1. **Check** everything first: the files exist, the old value is really there, the new value is sane. Change nothing until every check passes.
2. **Back up** each thing before you touch it.
3. **Change** it.
4. **Verify** by reading it back, not by trusting that the change worked.
5. If any verify fails, **roll back** everything from the backups, and say so loudly. Only if every verify passes, **restart** what needs it.

And `-WhatIf` (Day 3) for all of it, so the person running it can see the plan first.

### Why bother, when hand-editing works?

Picture moving an app to a new database server: the server name sits in three config files. By hand, that's open, find, change, save, three times, with a typo or a missed file waiting to happen. Nobody checks the result, and if the second file goes wrong there's no clean way back.

A script does the same three files in the same way every time, proves each one changed, leaves backups, and writes a log line for each file (Day 7). The more files and servers, the bigger the gap.

### Back up first

Put the backup next to the file with a date in its name, so it's easy to find and can't overwrite an older one:

```powershell
$file   = 'C:\Lab\Config\web1.config'
$stamp  = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = "$file.$stamp.bak"
Copy-Item -Path $file -Destination $backup
Get-ChildItem -Path C:\Lab\Config -Filter 'web1.config*'
```

### Verify by reading back

After the change, read the value back from the file and compare it with what you wanted. Also check the old value is gone:

```powershell
$xml = [xml](Get-Content -Path $file -Raw)
$now = $xml.SelectSingleNode("//add[@key='SqlServer']").value
if ($now -ne 'LAB-SQL02') { "Verify failed: SqlServer is $now" }
```

### Roll back on any error

Wrap the change in `try`/`catch` (Day 6). Keep a list of the files you've changed so far. If anything fails, put each one back from its backup:

```powershell
$changed = @()
try {
    foreach ($f in 'C:\Lab\Config\web1.config', 'C:\Lab\Config\nope.config') {
        Copy-Item -Path $f -Destination "$f.bak" -ErrorAction Stop
        $changed += $f
        'changing ' + $f
    }
}
catch {
    "Failed: $($_.Exception.Message) Rolling back $($changed.Count) file(s)."
    foreach ($f in $changed) { Copy-Item -Path "$f.bak" -Destination $f -Force }
}
```

"All or nothing" matters: an app with two config files pointing at the new server and one pointing at the old is worse than one that wasn't changed at all.

### Restart only what needs it

Restart the service that reads the files, once, at the end, and only if something actually changed. Restarting everything "to be safe" causes an outage nobody needed. Some apps notice their own config changes: IIS reloads a site when its `web.config` changes, so a web app usually needs no restart at all.

!!! warning "Security"
    Backups of config files hold the same secrets the files do, like connection strings. Keep them in the same protected folder, not in a temp folder or a share, and delete old ones on a schedule.

!!! tip "Same command, different spelling"
    `copy` and `cp` are `Copy-Item`. `-WhatIf` and `-Confirm` work on `Copy-Item`, `Set-Content` and `Restart-Service` too, so a script that passes `-WhatIf` down previews every step.

## Try it

```powershell
$file   = 'C:\Lab\Config\web1.config'
$backup = "$file.$(Get-Date -Format 'yyyyMMdd-HHmmss').bak"
Copy-Item -Path $file -Destination $backup
Get-ChildItem -Path C:\Lab\Config -Filter 'web1.config*' | Select-Object -Property Name, Length
```

```powershell
$changed = @()
try {
    foreach ($f in 'C:\Lab\Config\web1.config', 'C:\Lab\Config\nope.config') {
        Copy-Item -Path $f -Destination "$f.bak" -ErrorAction Stop
        $changed += $f
        "backed up $f"
    }
}
catch {
    "Failed: $($_.Exception.Message)"
    "Rolling back $($changed.Count) file(s)"
    foreach ($f in $changed) { Copy-Item -Path "$f.bak" -Destination $f -Force }
}
```

```powershell
Restart-Service -Name W3SVC -WhatIf
```

## Example script

```powershell
<#
    Day 13 example: move an app to a new database server, safely.

    Changes the SqlServer setting (and the matching Server= in the connection
    string) in every config file given, with backups, read-back checks and an
    all-or-nothing rollback. Logs every step. Supports -WhatIf.

    Example:
        .\day-13-Move-AppDatabase.ps1 -WhatIf
        .\day-13-Move-AppDatabase.ps1 -RestartService W3SVC
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string[]]$Path = @('C:\Lab\Config\web1.config', 'C:\Lab\Config\web2.config', 'C:\Lab\Config\web3.config'),
    [string]$OldServer = 'LAB-SQL01',
    [ValidatePattern('^LAB-SQL\d{2}$')]
    [string]$NewServer = 'LAB-SQL02',
    [string]$RestartService,
    [string]$LogPath = 'C:\Lab\Logs\changes.log'
)

function Write-Log {
    param([string]$Message, [string]$Level = 'INFO')
    $line = '{0}  {1,-6}  {2}  {3}  {4}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $env:USERNAME, $env:COMPUTERNAME, $Message
    Add-Content -Path $LogPath -Value $line
}
function Get-SqlServerSetting {
    param([string]$File)
    $xml = [xml](Get-Content -Path $File -Raw)
    [pscustomobject]@{
        Setting = $xml.SelectSingleNode("//appSettings/add[@key='SqlServer']").value
        ConnStr = $xml.SelectSingleNode("//connectionStrings/add[@name='Main']").connectionString
    }
}

# ---- 1. Check everything before changing anything ----
foreach ($f in $Path) {
    if (-not (Test-Path -Path $f -PathType Leaf)) { throw "Pre-check: $f doesn't exist. Nothing was changed." }
}
$todo = foreach ($f in $Path) {
    $now = Get-SqlServerSetting -File $f
    if ($now.Setting -eq $NewServer) { Write-Log "$(Split-Path $f -Leaf): already on $NewServer"; continue }
    if ($now.Setting -ne $OldServer) { throw "Pre-check: $f points at $($now.Setting), not $OldServer. Nothing was changed." }
    $f
}
if (-not $todo) { "Every file already points at $NewServer. Nothing to do."; return }

# ---- 2 to 4. Back up, change, verify: all or nothing ----
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$done  = @()
try {
    foreach ($f in $todo) {
        $name = Split-Path -Path $f -Leaf
        if (-not $PSCmdlet.ShouldProcess($f, "Change SqlServer from $OldServer to $NewServer")) { continue }

        Copy-Item -Path $f -Destination "$f.$stamp.bak" -ErrorAction Stop
        $done += $f

        $xml = [xml](Get-Content -Path $f -Raw)
        $xml.SelectSingleNode("//appSettings/add[@key='SqlServer']").value = $NewServer
        $cs = $xml.SelectSingleNode("//connectionStrings/add[@name='Main']")
        $cs.connectionString = $cs.connectionString -replace "Server=$OldServer;", "Server=$NewServer;"
        $xml.Save($f)

        $check = Get-SqlServerSetting -File $f
        if ($check.Setting -ne $NewServer -or $check.ConnStr -notmatch "Server=$NewServer;") {
            throw "Verify failed on ${name}: SqlServer reads $($check.Setting)"
        }
        Write-Log -Level CHANGE -Message "${name}: SqlServer $OldServer -> $NewServer (backup $name.$stamp.bak)"
        "Changed $name"
    }
}
catch {
    Write-Log -Level FAILED -Message "$($_.Exception.Message) Rolling back $($done.Count) file(s)."
    foreach ($f in $done) { Copy-Item -Path "$f.$stamp.bak" -Destination $f -Force }
    Write-Warning "Stopped and rolled back $($done.Count) file(s): $($_.Exception.Message)"
    return
}

if ($WhatIfPreference) { 'Preview only: nothing was changed.'; return }

# ---- 5. Restart only what needs it, once, and only if something changed ----
if ($done -and $RestartService -and $PSCmdlet.ShouldProcess($RestartService, 'Restart service')) {
    Restart-Service -Name $RestartService
    Write-Log -Level CHANGE -Message "Restarted $RestartService after changing $($done.Count) file(s)"
}
"Done: $($done.Count) file(s) changed. See $LogPath."
```

!!! note "More than one way"
    Getting back to how things were:

    - **Backup copies** next to each file, as here: simple, quick to restore, and easy to check by eye.
    - **Record the old value** in the log and write it back with the same script (`-NewServer LAB-SQL01`): no extra files, but it only covers the setting you changed.
    - **Configuration management** (Desired State Configuration, Month 3): you describe how the file should be, and the tool puts it right, so "rollback" is just applying the old description.

!!! info "Automate it"
    The same script can run on every web server with `Invoke-Command -FilePath .\day-13-Move-AppDatabase.ps1 -ComputerName $servers`. Run it with `-WhatIf` first and read every line of the plan.

## Lab

1. Back up `web1.config` with a dated name, and list the folder to see both files.
2. Run the rollback block from **Try it**. Which file failed, and how many were rolled back?
3. Run the example script (`C:\Lab\Scripts\day-13-Move-AppDatabase.ps1`) with `-WhatIf`. Read every line: which files would change?
4. Run it for real with `-RestartService W3SVC`. Check each file's `SqlServer` value and the log.
5. Run it a second time. What does it do, and why is that the right answer?
6. Break it on purpose: run it with `-OldServer LAB-SQL02 -NewServer LAB-SQL03` and a `-Path` that includes `C:\Lab\Config\nope.config`. What changed? (Nothing, which is the point.)

## Check yourself

1. Why check every file before changing any of them?

    ??? question "Answer"
        So a problem found halfway doesn't leave some files changed and some not. If any check fails, nothing is touched.

2. Why read the value back after changing it?

    ??? question "Answer"
        Because a write can fail quietly or land in the wrong place. Only reading it back proves the file now holds the new value.

3. What does "all or nothing" mean here, and why does it matter?

    ??? question "Answer"
        Either every file is changed and verified, or every changed file is put back. An app with some files on the new server and some on the old is worse than an unchanged one.

4. Why restart only once, at the end, and only if something changed?

    ??? question "Answer"
        Every restart is a short outage. Restarting once after all the changes keeps it to one, and skipping it when nothing changed avoids an outage nobody needed.
