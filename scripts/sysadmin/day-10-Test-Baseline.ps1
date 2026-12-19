<#
    Sysadmin Day 10 example: check a baseline on every server.

    Reads the baseline from a CSV (Setting, Path, Name, Expected) and checks
    each registry value on each server. One row per server per setting:
    the value found and PASS or FAIL. A missing value is a FAIL.
#>
param(
    [string]$BaselinePath = 'C:\Lab\Baseline\baseline.csv',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01')
)

$baseline = Import-Csv -Path $BaselinePath

foreach ($server in $ComputerName) {
    foreach ($rule in $baseline) {
        $found = Invoke-Command -ComputerName $server -ArgumentList $rule.Path, $rule.Name -ScriptBlock {
            param($Path, $Name)
            (Get-ItemProperty -Path $Path -ErrorAction SilentlyContinue).$Name
        }

        if ($null -eq $found) { $result = 'FAIL (missing)' }
        elseif ("$found" -eq $rule.Expected) { $result = 'PASS' }
        else { $result = 'FAIL' }

        [pscustomobject]@{
            Server  = $server
            Setting = $rule.Name
            Found   = $found
            Result  = if ($result -eq 'PASS') { 'PASS' } else { "$result, expected $($rule.Expected)" }
        }
    }
}
