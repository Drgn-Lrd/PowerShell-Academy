<#
.SYNOPSIS
    Connects to each site's HTTPS port, reads the certificate the site
    actually presents, and returns one SiteCertCheck object per site.

.DESCRIPTION
    Run this on your lab VM: it uses .NET network classes and a PowerShell
    class, which the practice console doesn't have.
    Certificate validation is turned off for this connection ONLY so an
    expired or untrusted certificate can still be read and reported.
    No data is sent over the connection.

.EXAMPLE
    .\day-16-Test-SiteCertificate.ps1 -Site lab-web01.lab.local, lab-web02.lab.local -WarnDays 30
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$Site,

    [int]$Port = 443,

    [int]$WarnDays = 30
)

enum CertState { Valid; ExpiringSoon; Expired; Unreachable }

class SiteCertCheck {
    [string]$Site
    [string]$Subject
    [string]$Thumbprint
    [Nullable[datetime]]$NotAfter
    [CertState]$State
    [string]$Detail
}

foreach ($name in $Site) {
    $result = [SiteCertCheck]::new()
    $result.Site = "${name}:$Port"
    $tcp = $null; $ssl = $null
    try {
        $tcp = [System.Net.Sockets.TcpClient]::new()
        $tcp.ReceiveTimeout = 5000
        $tcp.Connect($name, $Port)
        # Read-only check: accept any certificate so expired ones can be reported. Never reuse this callback to send data.
        $ssl = [System.Net.Security.SslStream]::new($tcp.GetStream(), $false, { $true })
        $ssl.AuthenticateAsClient($name)
        $cert = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($ssl.RemoteCertificate)

        $result.Subject = $cert.Subject
        $result.Thumbprint = $cert.Thumbprint
        $result.NotAfter = $cert.NotAfter
        $result.State = if ($cert.NotAfter -lt (Get-Date)) { [CertState]::Expired }
                        elseif ($cert.NotAfter -lt (Get-Date).AddDays($WarnDays)) { [CertState]::ExpiringSoon }
                        else { [CertState]::Valid }
        $result.Detail = "$([int]($cert.NotAfter - (Get-Date)).TotalDays) days left"
    } catch {
        $result.State = [CertState]::Unreachable
        $result.Detail = $_.Exception.InnerException.Message
        if (-not $result.Detail) { $result.Detail = $_.Exception.Message }
    } finally {
        if ($ssl) { $ssl.Dispose() }
        if ($tcp) { $tcp.Dispose() }
    }
    $result
}
