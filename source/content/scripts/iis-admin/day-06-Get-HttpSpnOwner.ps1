<#
    IIS Day 6 example: who owns the HTTP SPNs for a web server's names?

    For each name (short and full), finds the account that owns HTTP/<name>.
    No HTTP SPN is fine for a site that runs as the computer account (HOST
    covers it). An HTTP SPN on any other account breaks Kerberos for that name.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [string]$Domain = 'lab.local'
)

foreach ($computer in $ComputerName) {
    foreach ($name in $computer.ToLower(), "$($computer.ToLower()).$Domain") {
        $lines = setspn -Q "HTTP/$name"
        $owner = $lines | Where-Object { $_ -like 'CN=*' } | Select-Object -First 1
        [pscustomobject]@{
            Server = $computer
            Spn    = "HTTP/$name"
            Owner  = if ($owner) { ($owner -split ',')[0] -replace '^CN=', '' } else { '(none: HOST covers it)' }
            Result = if (-not $owner -or $owner -like "CN=$computer,*") { 'OK' } else { 'WRONG ACCOUNT' }
        }
    }
}
