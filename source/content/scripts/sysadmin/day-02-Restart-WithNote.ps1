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
