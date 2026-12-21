<#
    ACAS Day 13 example: build a risk acceptance request with its evidence.

    Shows the finding and its plugin output, and writes the request text for
    the ticket. With -Submit it also creates the accept risk rule (if your
    role allows it), after asking: preview with -WhatIf first.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][string]$PluginId,
    [Parameter(Mandatory)][string]$ComputerName,
    [Parameter(Mandatory)][string]$Port,
    [Parameter(Mandatory)][string]$Reason,
    [Parameter(Mandatory)][string]$Ticket,

    # Risk is accepted for a limited time only
    [ValidateRange(1, 180)]
    [int]$Days = 30,

    [switch]$Submit
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$ip = (Resolve-DnsName -Name $ComputerName).IPAddress
$finding = Get-AcasVuln -Filter @{ pluginID = $PluginId; ip = $ip } | Where-Object port -eq $Port | Select-Object -First 1
if (-not $finding) { throw "Plugin $PluginId isn't open on $ComputerName ($ip) port $Port." }

$until = (Get-Date).AddDays($Days)
@"
Risk acceptance request (ticket $Ticket)
Server:   $ComputerName ($ip), port $Port
Finding:  $PluginId $($finding.pluginName), $($finding.severity.name)
Reason:   $Reason
Until:    $($until.ToString('yyyy-MM-dd'))
Evidence (plugin output):
$($finding.pluginText)
"@

if ($Submit -and $PSCmdlet.ShouldProcess("$ComputerName port $Port, plugin $PluginId", 'Create accept risk rule')) {
    Invoke-AcasApi -Path acceptRiskRule -Method POST -Body @{
        repositories = @( @{ id = '1' } )
        plugin = @{ id = $PluginId }; hostType = 'ip'; hostValue = $ip; port = $Port; protocol = '6'
        comments = "Ticket $Ticket. $Reason"
        expires = [DateTimeOffset]::Now.AddDays($Days).ToUnixTimeSeconds()
    } | Select-Object -Property id, hostValue, port, expires
}
