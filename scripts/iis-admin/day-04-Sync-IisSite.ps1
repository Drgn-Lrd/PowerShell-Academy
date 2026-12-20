<#
    IIS Day 4 example: add the sites in a CSV to every server, then compare.

    The CSV has Name, HostName, Port and Folder. On each server, any site
    that's missing gets its folder, its own app pool and its binding. Sites
    that already exist are left alone, so it's safe to run again. Then it
    lists every binding on every server and marks any that aren't on all of them.
#>
param(
    [Parameter(Mandatory)]
    [string]$CsvPath,

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

# The list travels to each server as JSON text, and is turned back into objects there
$json = Import-Csv -Path $CsvPath | ConvertTo-Json

foreach ($server in $ComputerName) {
    Invoke-Command -ComputerName $server -ArgumentList $json -ScriptBlock {
        param($Json)
        foreach ($site in ($Json | ConvertFrom-Json)) {
            if (Get-IISSite -Name $site.Name -WarningAction SilentlyContinue) { continue }
            if (-not (Test-Path -Path $site.Folder)) { New-Item -Path $site.Folder -ItemType Directory | Out-Null }
            $pool = "$($site.Name)Pool"
            if (-not (Get-IISAppPool -Name $pool -WarningAction SilentlyContinue)) { New-WebAppPool -Name $pool | Out-Null }
            New-IISSite -Name $site.Name -PhysicalPath $site.Folder -BindingInformation "*:$($site.Port):$($site.HostName)" | Out-Null
            Set-ItemProperty -Path "IIS:\Sites\$($site.Name)" -Name applicationPool -Value $pool
            "$env:COMPUTERNAME : added $($site.Name)"
        }
    }
}

# Every binding on every server; which ones aren't everywhere?
$all = Invoke-Command -ComputerName $ComputerName -ScriptBlock {
    Get-WebBinding | ForEach-Object { [pscustomobject]@{ Server = $env:COMPUTERNAME; Binding = "$($_.protocol) $($_.bindingInformation)" } }
}
$all | Group-Object -Property { $_.Binding -replace 'lab-web0\d', 'lab-webNN' } | ForEach-Object {
    [pscustomobject]@{
        Binding   = $_.Name
        OnServers = ($_.Group.Server | Sort-Object -Unique) -join ', '
        Same      = @($_.Group.Server | Sort-Object -Unique).Count -eq $ComputerName.Count
    }
}
