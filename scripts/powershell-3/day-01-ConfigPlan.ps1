<#
.SYNOPSIS
    Plans a config change across several files, shows the plan, then applies it.

.DESCRIPTION
    Get-ConfigPlan reads each file and returns one row per file: its current
    value, the wanted value and what will happen (Change, NoChange, Missing).
    Invoke-ConfigPlan applies a plan, backing up each file first.
    Nothing changes until the plan is applied, and -WhatIf works on the apply.
#>

function Get-ConfigPlan {
    param(
        [Parameter(Mandatory)][string[]]$Path,
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][string]$Value
    )
    foreach ($file in $Path) {
        if (-not (Test-Path -Path $file)) {
            [pscustomobject]@{ Path = $file; Current = $null; Wanted = $Value; Action = 'Missing' }
            continue
        }
        $current = (Get-Content -Path $file | Where-Object { $_ -like "$Name=*" }) -replace "^$Name=", ''
        $action  = if ($current -eq $Value) { 'NoChange' } else { 'Change' }
        [pscustomobject]@{
            Path    = $file
            Name    = $Name
            Current = $current
            Wanted  = $Value
            Action  = $action
        }
    }
}

function Invoke-ConfigPlan {
    [CmdletBinding(SupportsShouldProcess)]
    param(
        [Parameter(Mandatory, ValueFromPipeline)]
        [object]$Step
    )
    process {
        if ($Step.Action -ne 'Change') { return }     # nothing to do for this file
        if ($PSCmdlet.ShouldProcess($Step.Path, "Set $($Step.Name) to '$($Step.Wanted)'")) {
            Copy-Item -Path $Step.Path -Destination "$($Step.Path).bak"      # rollback point
            (Get-Content -Path $Step.Path) -replace "^$($Step.Name)=.*", "$($Step.Name)=$($Step.Wanted)" |
                Set-Content -Path $Step.Path
            Write-Verbose "Changed $($Step.Path)"
        }
    }
}

# ---- use it ----
Set-Content -Path C:\Lab\web1.config -Value 'LogLevel=Debug'
Set-Content -Path C:\Lab\web2.config -Value 'LogLevel=Info'

$plan = Get-ConfigPlan -Path C:\Lab\web1.config, C:\Lab\web2.config, C:\Lab\web3.config -Name LogLevel -Value Info
$plan | Format-Table -Property Path, Current, Wanted, Action
$plan | Invoke-ConfigPlan -WhatIf
