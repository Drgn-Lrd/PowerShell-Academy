<#
    SQL Day 8 example: a quick risk check of every SQL Agent job on an instance.

    One line per job: enabled, owner, last outcome, and whether anyone is told
    when it fails. Flags failed jobs, jobs owned by a person's login, and
    enabled jobs with no failure notification.
#>
param(
    [string]$ServerInstance = 'LAB-SQL01',
    [string[]]$StableOwners = @('sa')
)

$jobs = Invoke-Sqlcmd -ServerInstance $ServerInstance -Query 'SELECT name, enabled, owner, LastRunOutcome, LastRun, NotifyEmail FROM msdb.dbo.sysjobs'
foreach ($j in $jobs) {
    $risks = @()
    if ($j.LastRunOutcome -eq 'Failed') { $risks += 'last run failed' }
    if ($StableOwners -notcontains $j.owner) { $risks += "owned by $($j.owner)" }
    if ($j.enabled -eq 1 -and -not $j.NotifyEmail) { $risks += 'nobody told on failure' }
    if ($j.enabled -eq 0) { $risks += 'disabled' }
    [pscustomobject]@{
        Job     = $j.name
        LastRun = $j.LastRun
        Outcome = $j.LastRunOutcome
        Risks   = if ($risks) { $risks -join '; ' } else { 'none' }
    }
}
