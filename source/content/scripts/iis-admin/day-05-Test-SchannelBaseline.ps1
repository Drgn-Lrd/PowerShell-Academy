<#
    IIS Day 5 example: check SCHANNEL settings against a baseline.

    The baseline CSV has Path (under the SCHANNEL key), Name and Expected.
    For each server and each line: the value now (or "not set", meaning the
    Windows default) and PASS or FAIL. A missing key fails, because the
    default isn't something you can show an assessor.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    [string]$BaselinePath = 'C:\Lab\Notes\schannel-baseline.csv'
)

$baseline = Import-Csv -Path $BaselinePath | ConvertTo-Json

Invoke-Command -ComputerName $ComputerName -ArgumentList $baseline -ScriptBlock {
    param($Json)
    $root = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL'
    foreach ($line in ($Json | ConvertFrom-Json)) {
        $key = Join-Path -Path $root -ChildPath $line.Path
        $value = if (Test-Path -Path $key) { Get-ItemPropertyValue -Path $key -Name $line.Name -ErrorAction SilentlyContinue }
        [pscustomobject]@{
            Server  = $env:COMPUTERNAME
            Setting = "$($line.Path)\$($line.Name)"
            Value   = if ($null -eq $value) { 'not set' } else { $value }
            Result  = if ("$value" -eq $line.Expected) { 'PASS' } else { 'FAIL' }
        }
    }
} | Select-Object -Property Server, Setting, Value, Result
