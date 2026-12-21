<#
    ACAS Day 2 example: helper functions for the Tenable.sc REST API.

    Dot-source this file to load them:   . C:\Lab\Scripts\day-02-AcasHelpers.ps1

    Invoke-AcasApi      one request, with the key header and the JSON body done for you
    Get-AcasVuln        an analysis query (cumulative, or one scan result)
    ConvertFrom-AcasTime  Unix seconds to a readable date
#>

function Invoke-AcasApi {
    param(
        # The part after /rest/, like 'scanResult?fields=name,status'
        [Parameter(Mandatory)]
        [string]$Path,

        [ValidateSet('GET', 'POST', 'PATCH', 'DELETE')]
        [string]$Method = 'GET',

        # A hashtable; it's turned into JSON here
        [object]$Body
    )
    $headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
    $params = @{ Uri = "https://lab-acas/rest/$Path"; Method = $Method; Headers = $headers }
    if ($Body) {
        $params.Body = $Body | ConvertTo-Json -Depth 6
        $params.ContentType = 'application/json'
    }
    # Every answer is wrapped; hand back just the response part
    (Invoke-RestMethod @params).response
}

function Get-AcasVuln {
    param(
        # Filters as name = value, like @{ severity = '3,4'; dnsName = 'lab-web01.lab.local' }
        [hashtable]$Filter = @{},

        [ValidateSet('vulndetails', 'listvuln', 'sumid', 'sumip')]
        [string]$Tool = 'vulndetails',

        # Give a scan result ID to see only that scan; leave it out for cumulative
        [string]$ScanResultId
    )
    $filters = foreach ($name in $Filter.Keys) {
        @{ filterName = $name; operator = '='; value = [string]$Filter[$name] }
    }
    $body = @{
        type        = 'vuln'
        sourceType  = 'cumulative'
        startOffset = 0
        endOffset   = 1000
        query       = @{ type = 'vuln'; tool = $Tool; filters = @($filters) }
    }
    if ($ScanResultId) {
        $body.sourceType = 'individual'
        $body.scanID = $ScanResultId
        $body.view = 'all'
    }
    (Invoke-AcasApi -Path analysis -Method POST -Body $body).results
}

function ConvertFrom-AcasTime {
    param([Parameter(Mandatory)][string]$UnixTime)
    [DateTimeOffset]::FromUnixTimeSeconds([int64]$UnixTime).LocalDateTime
}
