<#
    ACAS Day 13 example: build a risk acceptance request for the ISSM.

    Only the ISSM approves a risk acceptance and creates the accept risk rule in
    Tenable.sc (Security Center), even when your own role has the permission.
    This script never creates the rule. It finds the finding, writes the request
    with its evidence, and with -Send saves it to the requests folder, ready to
    attach to the ticket and send to the ISSM. Preview with -WhatIf first.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][string]$PluginId,
    [Parameter(Mandatory)][string]$ComputerName,
    [Parameter(Mandatory)][string]$Port,
    [Parameter(Mandatory)][string]$Reason,
    [Parameter(Mandatory)][string]$Ticket,

    # What reduces the risk until the fix (firewall rule, limited access, and so on)
    [string]$Mitigation = 'None yet',

    # Risk is accepted for a limited time only; the ISSM sets the final date
    [ValidateRange(1, 180)]
    [int]$Days = 30,

    # Where requests are kept for the ticket and the ISSM
    [string]$RequestFolder = 'C:\Lab\ACAS\Requests',

    [switch]$Send
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$ip = (Resolve-DnsName -Name $ComputerName).IPAddress
$finding = Get-AcasVuln -Filter @{ pluginID = $PluginId; ip = $ip } | Where-Object port -eq $Port | Select-Object -First 1
if (-not $finding) { throw "Plugin $PluginId isn't open on $ComputerName ($ip) port $Port." }

$until = (Get-Date).AddDays($Days)
$request = @"
Risk acceptance request (ticket $Ticket)
Server:     $ComputerName ($ip), port $Port
Finding:    $PluginId $($finding.pluginName), $($finding.severity.name)
Reason:     $Reason
Mitigation: $Mitigation
Until:      $($until.ToString('yyyy-MM-dd'))
For:        ISSM approval. Only the ISSM creates the accept risk rule.
Evidence (plugin output):
$($finding.pluginText)
"@
$request

if ($Send) {
    $path = Join-Path -Path $RequestFolder -ChildPath "RA-$Ticket-$ComputerName-$PluginId.txt"
    if ($PSCmdlet.ShouldProcess($path, 'Save the risk acceptance request for the ISSM')) {
        $request | Set-Content -Path $path
        "Saved to $path. Attach it to ticket $Ticket and send it to the ISSM."
    }
}
