<#
.SYNOPSIS
    Signs every .ps1 file in a folder, after showing which are already
    signed and which have changed since they were signed.

.DESCRIPTION
    Meant for the last step of review: run it with -WhatIf to see the list,
    then without to sign. Only unsigned or changed scripts are signed again.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path = 'C:\Lab\Scripts'
)

$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert | Select-Object -First 1
if (-not $cert) { throw 'No code signing certificate in Cert:\CurrentUser\My. Ask for one before signing.' }
Write-Verbose "Signing with $($cert.Subject), thumbprint $($cert.Thumbprint)"

foreach ($file in Get-ChildItem -Path $Path -Filter *.ps1) {
    $sig = Get-AuthenticodeSignature -FilePath $file.FullName
    if ($sig.Status -eq 'Valid') {
        Write-Verbose "$($file.Name): already signed and unchanged"
        continue
    }
    if ($PSCmdlet.ShouldProcess($file.FullName, "Sign (status now: $($sig.Status))")) {
        $result = Set-AuthenticodeSignature -FilePath $file.FullName -Certificate $cert
        [pscustomobject]@{ Script = $file.Name; Before = $sig.Status; After = $result.Status }
    }
}
