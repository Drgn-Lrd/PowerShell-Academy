<#
    Day 2 example: one job split into small functions.

    Reads the lab server list, tests each name, and reports which answered.
    Each function does one thing, so each can be tested on its own.
#>

function Get-ServerName {
    # Reads exact server names from a file, skipping blank lines and spaces.
    param(
        [string]$Path = 'C:\Lab\servers.txt'
    )
    Get-Content -Path $Path |
        ForEach-Object { $_.Trim() } |
        Where-Object { $_ -ne '' }
}

function Test-ServerOnline {
    # Returns $true or $false for one server. Only the answer goes out.
    param(
        [Parameter(Mandatory)]
        [string]$ComputerName
    )
    Test-Connection -ComputerName $ComputerName -Count 1 -Quiet
}

function Get-ServerStatus {
    # Builds one result object per server. This is the only function that
    # knows about the others, so the order of work is easy to follow.
    param(
        [string]$Path = 'C:\Lab\servers.txt'
    )
    foreach ($name in Get-ServerName -Path $Path) {
        [pscustomobject]@{
            Server = $name
            Online = Test-ServerOnline -ComputerName $name
        }
    }
}

# ---- the script itself is now one line ----
Get-ServerStatus | Sort-Object -Property Online, Server
