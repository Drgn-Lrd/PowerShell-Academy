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
