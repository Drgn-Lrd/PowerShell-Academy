# Day 12: Patching SQL Server

**Goal:** read a SQL Server version number, check every instance against the build your team approved, and plan an update, including the order with availability groups and the tests afterwards.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### How SQL Server is updated

Since SQL Server 2017 there are no service packs. Microsoft ships:

- **Cumulative updates (CUs):** every fix and improvement so far, in one package, every couple of months for a version's first years. Each CU includes all the CUs before it, so you install only the newest one you've approved.
- **Security updates:** for a version's two branches. **CU branch** servers take a security update built on the latest CU; **GDR branch** servers (still on the original release, plus security fixes only) take the GDR security update. Pick one branch per instance and stay on it.

Windows updates are separate. Patch the operating system and SQL Server on their own schedules, or in the same window if your team prefers, but plan both.

### Reading a version

`SERVERPROPERTY('ProductVersion')` returns something like `16.0.4165.4`:

| Part | Here | Means |
| --- | --- | --- |
| Major | 16 | The version: 16 is SQL Server 2022, 15 is 2019, 14 is 2017 |
| Minor | 0 | Always 0 for these versions |
| Build | 4165 | Which CU or security update. Higher is newer |
| Revision | 4 | A small rebuild within that update |

`SERVERPROPERTY('ProductUpdateLevel')` gives the CU name (`CU16`). Compare versions as `[version]` objects, not text: as text, `16.0.900` looks newer than `16.0.4165`.

The builds in this course's lab are **examples**. Your team keeps the real approved builds, after testing, in a list like `C:\Lab\SQL\approved-builds.csv`, and Microsoft's "latest updates" page for each version lists every build.

### Planning an update

Before:

- A change ticket, a window, and the app owners told (everything on the instance stops during the restart).
- The CU's **known issues** read, and the update tested on a non-production instance first.
- Recent backups verified (Day 5) and a recent clean CHECKDB (Day 11). A VM snapshot is not a backup.
- On a server with **more than one instance**, setup updates shared components and usually wants a restart of the whole server. Patching one instance can stop the others: plan the window for all of them.

The order with an **availability group**: patch the secondary replicas first, fail over to a patched secondary, then patch the old primary. Each database is offline only for the failover, not for the whole install. (Leave automatic failover off while replicas are on different builds, as your runbook says.)

After:

- The version is the one you planned, on every instance you touched.
- The services are running, and the error log since the restart has no new errors.
- Agent jobs run (check the next scheduled one), and the app owner confirms the app works.

Rollback: a CU can be uninstalled from **Programs and Features** (Installed updates). Know how before you start, and how long it takes.

!!! example "Three ways"
    Finding out which version an instance runs:

    - **Click:** SSMS > Object Explorer shows the version next to the server name; or the server's **Properties** > **General**.
    - **Command:** `SELECT SERVERPROPERTY('ProductVersion'), SERVERPROPERTY('ProductUpdateLevel')` with `Invoke-Sqlcmd`, for one instance.
    - **At scale:** today's example script checks every instance in the list against the approved build for its version and says CURRENT, BEHIND, NEWER or UNREACHABLE.

!!! abstract "Ticket it"
    For an update: every instance by name with its version before, the approved build and CU, the window, who was told, the order, the version after, the checks after (services, error log, jobs, app owner's OK), and the rollback plan you didn't need.

!!! success "Name it"
    Patch instances, not servers: "LAB-SQL01\TOOLS to 15.0.4415.2" says what changed. "Patched the SQL box" doesn't say which instance, or that the restart also stopped LAB-SQL01's default instance.

!!! info "Automate it"
    A version report against the approved list, run weekly, means nobody has to remember which instance missed the last update: the report says so.

!!! warning "Security"
    Security updates close holes your ACAS scans will report (see the ACAS course). Don't let an instance fall behind because it's "only a tools server": an unpatched instance on the network is still a way in. Install updates only from Microsoft or your approved software source, never from a download link in an email.

## Try it

The default instance's version:

```powershell
Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT SERVERPROPERTY('ServerName') AS ServerName, SERVERPROPERTY('ProductVersion') AS Version, SERVERPROPERTY('ProductUpdateLevel') AS UpdateLevel"
```

The TOOLS instance, by name, then by port. Why does the first fail?

```powershell
try { Invoke-Sqlcmd -ServerInstance 'LAB-SQL01\TOOLS' -Query 'SELECT @@VERSION' -ErrorAction Stop } catch { $_.Exception.Message }
Invoke-Sqlcmd -ServerInstance 'LAB-SQL01,50433' -Query "SELECT SERVERPROPERTY('ServerName') AS ServerName, SERVERPROPERTY('ProductVersion') AS Version, SERVERPROPERTY('ProductUpdateLevel') AS UpdateLevel"
Get-Service -ComputerName LAB-SQL01 -Name SQLBrowser, 'MSSQL$TOOLS'
```

The approved builds, and comparing versions properly:

```powershell
Import-Csv -Path C:\Lab\SQL\approved-builds.csv | Format-Table -Property Product, Major, ApprovedBuild, ApprovedOn
'16.0.900.1' -lt '16.0.4165.4'
[version]'16.0.900.1' -lt [version]'16.0.4165.4'
```

## Example script

```powershell
<#
    SQL Day 12 example: every instance's version against the approved build.

    Reads the instance list and the approved-build list, connects to each
    instance, and says CURRENT, BEHIND, NEWER (not yet approved) or
    UNREACHABLE, with the build numbers side by side.
#>
param(
    [string]$InstanceFile = 'C:\Lab\SQL\instances.csv',
    [string]$ApprovedFile = 'C:\Lab\SQL\approved-builds.csv'
)

$approved = Import-Csv -Path $ApprovedFile
foreach ($instance in Import-Csv -Path $InstanceFile) {
    try {
        $v = Invoke-Sqlcmd -ServerInstance $instance.Connect -ErrorAction Stop -Query "SELECT SERVERPROPERTY('ProductVersion') AS Version, SERVERPROPERTY('ProductUpdateLevel') AS UpdateLevel"
    } catch {
        [pscustomobject]@{ Instance = $instance.Name; Product = ''; Build = ''; Approved = ''; Result = 'UNREACHABLE'; Detail = ($_.Exception.Message -split '\. ')[0] }
        continue
    }
    $have = [version]$v.Version
    $rule = $approved | Where-Object -Property Major -eq $have.Major
    if (-not $rule) {
        [pscustomobject]@{ Instance = $instance.Name; Product = "major version $($have.Major)"; Build = "$have ($($v.UpdateLevel))"; Approved = ''; Result = 'NO RULE'; Detail = 'No approved build for this version: ask the DBA team' }
        continue
    }
    $want = [version]$rule.ApprovedBuild
    $result = if ($have -lt $want) { 'BEHIND' } elseif ($have -gt $want) { 'NEWER' } else { 'CURRENT' }
    [pscustomobject]@{
        Instance = $instance.Name
        Product  = $rule.Product
        Build    = "$have ($($v.UpdateLevel))"
        Approved = "$want (approved $($rule.ApprovedOn))"
        Result   = $result
        Detail   = if ($result -eq 'BEHIND') { 'Plan the update' } elseif ($result -eq 'NEWER') { 'Newer than approved: was it tested?' } else { '' }
    }
}
```

## Lab

1. Read the default instance's version and CU. Which SQL Server version is it?
2. Connect to `LAB-SQL01\TOOLS` by name. Read the error and the services on LAB-SQL01. Why does it fail, and how do you connect instead?
3. Read the TOOLS instance's version. Which version, and which CU?
4. Read the approved-builds list. Show why comparing versions as text gets it wrong, and as `[version]` gets it right.
5. Run the example script (`C:\Lab\Scripts\day-12-Get-SqlPatchStatus.ps1`). Which instances are current, which are behind, and which can't be reached?
6. LAB-SQL02 is in the instance list but doesn't answer. What do you check before calling it "down" (hint: the notes column, and who owns it)? What should happen to the list?
7. Write the update plan for LAB-SQL01\TOOLS: the target build, the window (and why it affects the default instance too), the checks before, the steps, the checks after, and the rollback.
8. On your lab VM, if you have a test instance and an approved CU: install it, then run the example script against it.

## Check yourself

1. What do the parts of 15.0.4322.2 tell you?

    ??? question "Answer"
        Major 15 is SQL Server 2019, and build 4322 (revision 2) identifies the cumulative update installed.

2. Why compare versions as [version] and not as text?

    ??? question "Answer"
        Text compares character by character, so 16.0.900 looks newer than 16.0.4165. [version] compares each number.

3. In what order do you patch an availability group?

    ??? question "Answer"
        The secondary replicas first, then fail over to a patched secondary, then patch the old primary.

4. You're patching only the TOOLS instance. Why does the window need to cover the default instance on the same server too?

    ??? question "Answer"
        Setup updates shared components and usually needs the server restarted, which stops every instance on it.
