<#
    IIS Day 1 example: which step failed? Status, substatus and Windows error.

    Reads a site's IIS log for today and groups the requests by status,
    substatus and Windows error code, with what each usually means and an
    example URL, worst first. For another server, point -LogRoot at its
    admin share: \\LAB-WEB02\C$\inetpub\logs\LogFiles
#>
param(
    # The site's ID: its logs are in W3SVC<ID>
    [int]$SiteId = 2,

    [datetime]$Date = (Get-Date),

    [string]$LogRoot = 'C:\inetpub\logs\LogFiles'
)

$log = Join-Path -Path $LogRoot -ChildPath "W3SVC$SiteId\u_ex$($Date.ToString('yyMMdd')).log"
if (-not (Test-Path -Path $log)) { throw "No log for site $SiteId on $($Date.ToShortDateString()): $log" }

$lines = Get-Content -Path $log
$fields = ($lines | Where-Object { $_ -like '#Fields:*' } | Select-Object -Last 1) -replace '^#Fields:\s*', ''
$rows = $lines | Where-Object { $_ -notlike '#*' } | ConvertFrom-Csv -Delimiter ' ' -Header ($fields -split ' ')

$meaning = @{
    '200.0'  = 'OK'
    '304.0'  = 'Not modified (the browser had it already)'
    '401.2'  = 'Authentication: no credentials sent, or the wrong method'
    '403.14' = 'Directory listing denied, and no default document'
    '404.0'  = 'Handler: no such file'
    '500.0'  = 'The application threw an error'
    '500.19' = 'Configuration: web.config is invalid or uses a locked section'
    '503.0'  = 'No worker: the app pool is stopped'
}

$rows | Group-Object -Property 'sc-status', 'sc-substatus', 'sc-win32-status' | ForEach-Object {
    $first = $_.Group[0]
    $code = "$($first.'sc-status').$($first.'sc-substatus')"
    [pscustomobject]@{
        Status  = "$code (win32 $($first.'sc-win32-status'))"
        Count   = $_.Count
        Meaning = if ($meaning.ContainsKey($code)) { $meaning[$code] } else { 'Look it up' }
        Example = $first.'cs-uri-stem'
    }
} | Sort-Object -Property Status -Descending
