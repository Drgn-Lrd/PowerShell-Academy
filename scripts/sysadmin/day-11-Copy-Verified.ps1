<#
    Sysadmin Day 11 example: copy a folder to servers and prove it arrived.

    For each server: copy the folder through a remote session, hash every
    file on both ends, and report the counts and any file that doesn't
    match. Attach the output to the deployment ticket.
#>
param(
    [Parameter(Mandatory)]
    [string]$Source,

    # The folder on each server to copy into.
    [string]$Destination = 'C:\Deploy',

    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02')
)

$leaf  = Split-Path -Path $Source -Leaf
$local = Get-ChildItem -Path $Source -Recurse -File | Get-FileHash

foreach ($server in $ComputerName) {
    $session = New-PSSession -ComputerName $server
    try {
        Invoke-Command -Session $session -ArgumentList $Destination -ScriptBlock {
            param($Folder)
            New-Item -Path $Folder -ItemType Directory -Force | Out-Null
        }
        Copy-Item -Path $Source -Destination $Destination -ToSession $session -Recurse -Force

        $remote = Invoke-Command -Session $session -ArgumentList (Join-Path $Destination $leaf) -ScriptBlock {
            param($Folder)
            Get-ChildItem -Path $Folder -Recurse -File | Get-FileHash
        }
        $diff = Compare-Object -ReferenceObject $local.Hash -DifferenceObject $remote.Hash

        [pscustomobject]@{
            Server      = $server
            SourceFiles = $local.Count
            CopiedFiles = $remote.Count
            Result      = if (-not $diff -and $local.Count -eq $remote.Count) { 'MATCH' } else { 'MISMATCH' }
        }
    }
    finally {
        Remove-PSSession -Session $session
    }
}
