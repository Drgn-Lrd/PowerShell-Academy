<#
    Day 14 example: a remote report that runs as a service account,
    with no password anywhere in the script.

    The credential comes from the SecretManagement vault. If it's missing,
    the script stops with a message saying how to add it, instead of asking
    for a password (which would hang a scheduled run).
#>
[CmdletBinding()]
param(
    [string]$SecretName = 'LabSvc',
    [string]$ServerFile = 'C:\Lab\servers.txt'
)

# Get the credential from the vault. -ErrorAction Stop so a missing secret is caught.
try {
    $cred = Get-Secret -Name $SecretName -ErrorAction Stop
}
catch {
    throw "The secret '$SecretName' isn't in the vault. Add it once with: Set-Secret -Name $SecretName -Secret (Get-Credential)"
}
Write-Verbose "Running as $($cred.UserName)"     # the user name is fine to log; the password never is

$servers = Get-Content -Path $ServerFile | Where-Object { $_.Trim() }

foreach ($server in $servers) {
    try {
        $info = Invoke-Command -ComputerName $server -Credential $cred -ErrorAction Stop -ScriptBlock {
            [pscustomobject]@{ Spooler = (Get-Service -Name Spooler).Status; W32Time = (Get-Service -Name W32Time).Status }
        }
        [pscustomobject]@{ Server = $server; Result = 'OK'; Spooler = $info.Spooler; W32Time = $info.W32Time }
    }
    catch {
        [pscustomobject]@{ Server = $server; Result = 'Not reached'; Spooler = ''; W32Time = '' }
    }
}
