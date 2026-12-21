<#
    IIS Day 13 example: compare two web servers' IIS setup, setting by setting.

    Exports the app pools (runtime, start mode, identity, idle timeout), the
    sites (folder, pool) and the bindings from each server the same way, and
    lists every difference. No output after the header means they match.
#>
param(
    [string]$ReferenceComputer = 'LAB-WEB01',
    [string]$DifferenceComputer = 'LAB-WEB03'
)

function Get-IisDefinition([string]$ComputerName) {
    Invoke-Command -ComputerName $ComputerName -ScriptBlock {
        foreach ($pool in Get-ChildItem -Path IIS:\AppPools) {
            $p = Get-ItemProperty -Path "IIS:\AppPools\$($pool.Name)"
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'Runtime'; Value = $p.managedRuntimeVersion }
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'StartMode'; Value = $p.startMode }
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'Identity'; Value = $p.processModel.identityType }
            [pscustomobject]@{ Item = "Pool $($pool.Name)"; Setting = 'IdleTimeout'; Value = [string]$p.processModel.idleTimeout }
        }
        foreach ($site in Get-Website) {
            [pscustomobject]@{ Item = "Site $($site.Name)"; Setting = 'Path'; Value = $site.PhysicalPath }
            [pscustomobject]@{ Item = "Site $($site.Name)"; Setting = 'Pool'; Value = $site.ApplicationPool }
            foreach ($b in Get-WebBinding -Name $site.Name) {
                [pscustomobject]@{ Item = "Site $($site.Name)"; Setting = 'Binding'; Value = "$($b.protocol) $($b.bindingInformation)" }
            }
        }
    } | Select-Object -Property Item, Setting, Value
}

$ref = Get-IisDefinition -ComputerName $ReferenceComputer
$dif = Get-IisDefinition -ComputerName $DifferenceComputer
"Comparing $ReferenceComputer (<=) with $DifferenceComputer (=>): $(@($ref).Count) and $(@($dif).Count) settings"
Compare-Object -ReferenceObject $ref -DifferenceObject $dif -Property Item, Setting, Value |
    Sort-Object -Property Item, Setting | Format-Table -Property SideIndicator, Item, Setting, Value -AutoSize
