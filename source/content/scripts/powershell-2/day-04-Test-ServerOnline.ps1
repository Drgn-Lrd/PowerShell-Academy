<#
    Day 4 example: a function that takes server names any way you like.

      Test-ServerOnline -ComputerName LAB-WEB01, LAB-SQL01
      Get-Content C:\Lab\servers.txt | Test-ServerOnline
      Import-Csv servers.csv | Test-ServerOnline   (a Server or ComputerName column)
#>

function Test-ServerOnline {
    [CmdletBinding()]
    param(
        # Takes names by parameter, straight from the pipe, or from a
        # property called ComputerName, Server or CN.
        [Parameter(Mandatory, ValueFromPipeline, ValueFromPipelineByPropertyName)]
        [Alias('Server', 'CN')]
        [string[]]$ComputerName
    )

    begin {
        # Runs once: start the tally.
        $checked = 0
        $offline = 0
    }

    process {
        # Runs once per pipeline item. When names come by parameter,
        # $ComputerName holds all of them, so loop either way.
        foreach ($name in $ComputerName) {
            $checked++
            Write-Verbose "Testing $name"
            $ok = Test-Connection -ComputerName $name -Count 1 -Quiet
            if (-not $ok) { $offline++ }
            [pscustomobject]@{ Server = $name; Online = $ok }
        }
    }

    end {
        # Runs once: a summary that goes to the screen, not the output.
        Write-Verbose "Checked $checked servers, $offline offline"
    }
}

Get-Content -Path C:\Lab\servers.txt | Test-ServerOnline -Verbose
