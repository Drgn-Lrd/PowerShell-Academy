<#
    IIS Day 11 example: the newest Failed Request Traces from every web server, side by side.

    For each server, reads the newest trace files for a site and pulls out the
    URL, status, time taken, and the module, stage and error code from the
    event that set the error.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [int]$SiteId = 1,
    [int]$Newest = 1
)

foreach ($server in $ComputerName) {
    $folder = "\\$server\C$\inetpub\logs\FailedReqLogFiles\W3SVC$SiteId"
    if (-not (Test-Path -Path $folder)) {
        Write-Warning "$server : no traces for site $SiteId (is tracing on, and has a request matched a rule?)"
        continue
    }
    $files = Get-ChildItem -Path $folder -Filter 'fr*.xml' | Sort-Object -Property LastWriteTime -Descending | Select-Object -First $Newest
    foreach ($file in $files) {
        [xml]$trace = Get-Content -Path $file.FullName
        $fail = $trace.failedRequest.Event | Where-Object { $_.RenderingInfo.Opcode -eq 'MODULE_SET_RESPONSE_ERROR_STATUS' } | Select-Object -First 1
        $data = @{}
        if ($fail) { foreach ($d in $fail.EventData.Data) { $data[$d.Name] = $d.'#text' } }
        [pscustomobject]@{
            Server       = $server
            Trace        = $file.Name
            Written      = $file.LastWriteTime
            Url          = $trace.failedRequest.url
            Status       = $trace.failedRequest.statusCode
            TimeTakenMs  = $trace.failedRequest.timeTaken
            Module       = $data['ModuleName']
            Stage        = $data['Notification']
            ErrorCode    = $data['ErrorCode']
            ConfigError  = $data['ConfigExceptionInfo']
        }
    }
}
