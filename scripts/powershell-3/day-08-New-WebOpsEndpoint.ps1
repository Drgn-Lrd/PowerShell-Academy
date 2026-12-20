<#
.SYNOPSIS
    Builds and registers the WebOps JEA endpoint: certificate checks and
    IIS restarts for the Web Operators group, nothing else.

.DESCRIPTION
    Writes the role capability file into the LabTools module, writes the
    session configuration file, tests it, and registers it. With -WhatIf it
    shows what it would do. Run it on each web server, by name.

.EXAMPLE
    .\day-08-New-WebOpsEndpoint.ps1 -WhatIf
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Group = 'LAB\Web Operators',
    [string]$EndpointName = 'WebOps'
)

$moduleRoot = 'C:\Program Files\WindowsPowerShell\Modules\LabTools'
$rolePath = Join-Path -Path $moduleRoot -ChildPath 'RoleCapabilities\WebOperator.psrc'
$confPath = "C:\Lab\JEA\$EndpointName.pssc"

if (-not (Test-Path -Path $moduleRoot)) { throw "LabTools module not found at $moduleRoot" }

$roleSplat = @{
    Path             = $rolePath
    Description      = 'Check certificates and restart IIS'
    VisibleCmdlets   = 'Get-Service', @{ Name = 'Restart-Service'; Parameters = @{ Name = 'Name'; ValidateSet = 'W3SVC', 'WAS' } }
    VisibleFunctions = 'Get-LabCertStatus', 'Restart-LabSite'
}
$confSplat = @{
    Path                = $confPath
    SessionType         = 'RestrictedRemoteServer'
    RunAsVirtualAccount = $true
    TranscriptDirectory = 'C:\Lab\Transcripts'
    RoleDefinitions     = @{ $Group = @{ RoleCapabilities = 'WebOperator' } }
}

if ($PSCmdlet.ShouldProcess($rolePath, 'Write role capability file')) {
    New-PSRoleCapabilityFile @roleSplat
}
if ($PSCmdlet.ShouldProcess($confPath, 'Write session configuration file')) {
    New-PSSessionConfigurationFile @confSplat
    if (-not (Test-PSSessionConfigurationFile -Path $confPath)) { throw "$confPath isn't valid. Nothing was registered." }
}
if ($PSCmdlet.ShouldProcess("$env:COMPUTERNAME endpoint $EndpointName", 'Register (restarts WinRM)')) {
    Register-PSSessionConfiguration -Name $EndpointName -Path $confPath -Force
    Get-PSSessionConfiguration -Name $EndpointName | Select-Object -Property Name, RunAsUser, Permission
}
