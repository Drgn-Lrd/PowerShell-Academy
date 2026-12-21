<#
    IIS Day 3 example: compare an app pool's settings across servers.

    Reads the settings that matter most from the pool on every server, and
    marks any setting that isn't the same everywhere. Run it before and after
    a change, and attach the output to the ticket.
#>
param(
    [string]$PoolName = 'LabAppPool',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

$rows = Invoke-Command -ComputerName $ComputerName -ArgumentList $PoolName -ScriptBlock {
    param($Name)
    $path = "IIS:\AppPools\$Name"
    [pscustomobject]@{
        Server      = $env:COMPUTERNAME
        State       = (Get-ItemProperty -Path $path).state
        Identity    = (Get-ItemProperty -Path $path -Name processModel).identityType
        StartMode   = Get-ItemProperty -Path $path -Name startMode
        IdleTimeout = Get-ItemProperty -Path $path -Name processModel.idleTimeout
        Recycle     = Get-ItemProperty -Path $path -Name recycling.periodicRestart.time
        Schedule    = (Get-ItemProperty -Path $path -Name recycling.periodicRestart.schedule).Collection.value -join ','
    }
}

# Which settings differ between servers?
foreach ($setting in 'State', 'Identity', 'StartMode', 'IdleTimeout', 'Recycle', 'Schedule') {
    $values = $rows | ForEach-Object { "$($_.Server)=$($_.$setting)" }
    $distinct = @($rows.$setting | Sort-Object -Unique)
    [pscustomobject]@{
        Setting = $setting
        Same    = $distinct.Count -le 1
        Values  = $values -join '; '
    }
}
