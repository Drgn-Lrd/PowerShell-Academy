<#
.SYNOPSIS
    Finds a certificate on a server by thumbprint or by subject.

.DESCRIPTION
    Two parameter sets: ByThumbprint (the default) and BySubject.
    Thumbprints are checked for the right shape before anything runs,
    with a message that says what's wrong. Server names can come from
    the pipeline or from a CSV column called ComputerName, Server or CN.

.EXAMPLE
    Get-LabCert -Subject lab-web01

.EXAMPLE
    Import-Csv servers.csv | Get-LabCert -Thumbprint 1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D
#>
function Get-LabCert {
    [CmdletBinding(DefaultParameterSetName = 'ByThumbprint')]
    param(
        # Shape check with a clear message: thumbprints are pasted by hand,
        # and a stray space is the most common mistake.
        [Parameter(Mandatory, ParameterSetName = 'ByThumbprint')]
        [ValidateScript({
            if ($_ -match '^[0-9A-F]{40}$') { $true }
            else { throw "A thumbprint is 40 hex characters with no spaces. Got '$_'." }
        })]
        [string]$Thumbprint,

        [Parameter(Mandatory, ParameterSetName = 'BySubject')]
        [ValidateNotNullOrEmpty()]
        [string]$Subject,

        # In both sets. Takes names from the pipe or a matching CSV column.
        [Parameter(ValueFromPipeline, ValueFromPipelineByPropertyName)]
        [Alias('Server', 'CN')]
        [string]$ComputerName = $env:COMPUTERNAME
    )
    process {
        Write-Verbose "$ComputerName, using the $($PSCmdlet.ParameterSetName) set"
        $certs = Get-ChildItem -Path Cert:\LocalMachine\My
        $match = if ($PSCmdlet.ParameterSetName -eq 'BySubject') {
            $certs | Where-Object Subject -like "*$Subject*"
        } else {
            $certs | Where-Object Thumbprint -eq $Thumbprint
        }
        foreach ($c in $match) {
            [pscustomobject]@{
                ComputerName = $ComputerName
                Subject      = $c.Subject
                Thumbprint   = $c.Thumbprint
                DaysLeft     = ($c.NotAfter - (Get-Date)).Days
            }
        }
    }
}

Get-LabCert -Subject lab -Verbose
