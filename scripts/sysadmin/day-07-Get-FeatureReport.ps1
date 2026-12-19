<#
    Sysadmin Day 7 example: which servers have a feature?

    Asks every server on the list for one feature and reports one row per
    server, by exact name, including servers that didn't answer.
    Paste the output into the ticket before and after a change.
#>
param(
    # The short feature name, like Web-Http-Tracing (not the display name).
    [Parameter(Mandatory)]
    [string]$Name,

    [string[]]$ComputerName = (Get-Content -Path C:\Lab\servers.txt)
)

foreach ($server in $ComputerName) {
    try {
        $feature = Invoke-Command -ComputerName $server -ErrorAction Stop -ScriptBlock {
            param($FeatureName)
            Get-WindowsFeature -Name $FeatureName
        } -ArgumentList $Name

        [pscustomobject]@{
            Server  = $server
            Feature = $Name
            State   = $feature.InstallState
        }
    }
    catch {
        # A server that didn't answer is a finding, not something to skip.
        [pscustomobject]@{
            Server  = $server
            Feature = $Name
            State   = 'NOT REACHED'
        }
    }
}
