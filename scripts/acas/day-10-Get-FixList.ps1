<#
    ACAS Day 10 example: a fix list, grouped by fix and put in order.

    Groups findings by their solution: one line per fix, with the plugins it
    closes, the servers it's on, any IAVA, the worst severity and whether an
    exploit is public. IAVA items come first, then by severity, exploit and
    the number of servers.
#>
param(
    # 2 = Medium and up
    [ValidateRange(1, 4)]
    [int]$MinSeverity = 2
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$rows = Get-AcasVuln -Filter @{ severity = ($MinSeverity..4) -join ',' }

$fixes = foreach ($group in $rows | Group-Object -Property solution) {
    $worst = ($group.Group | ForEach-Object { [int]$_.severity.id } | Measure-Object -Maximum).Maximum
    $iava = ($group.Group.xref | Where-Object { $_ -match 'IAVA' } | Sort-Object -Unique) -join ', '
    [pscustomobject]@{
        Fix      = $group.Name
        Plugins  = ($group.Group.pluginID | Sort-Object -Unique) -join ', '
        Servers  = ($group.Group.dnsName | ForEach-Object { $_.Split('.')[0].ToUpper() } | Sort-Object -Unique) -join ', '
        IAVA     = $iava
        Severity = $worst
        Exploit  = [bool]($group.Group | Where-Object exploitAvailable -eq 'Yes')
    }
}

$fixes |
    Sort-Object -Property @{ Expression = { [bool]$_.IAVA }; Descending = $true }, @{ Expression = 'Severity'; Descending = $true },
        @{ Expression = 'Exploit'; Descending = $true }, @{ Expression = { $_.Servers.Split(',').Count }; Descending = $true } |
    Format-List -Property Fix, Plugins, Servers, IAVA, Severity, Exploit
