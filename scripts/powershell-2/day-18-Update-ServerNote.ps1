<#
    Day 18 example: write the date of the last certificate check into the
    lab inventory API, for every web server.

    Reads the key from the vault, gets the servers with role Web, changes
    each one's notes with PATCH, and reads back the answer to check it.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Api = 'http://lab-web01/api',
    [string]$Role = 'Web',
    [string]$Note = "Certificates checked $(Get-Date -Format 'yyyy-MM-dd')"
)

# The key comes from the vault, straight into the headers. It's never printed.
try {
    $headers = @{ 'X-Api-Key' = Get-Secret -Name LabApiKey -AsPlainText -ErrorAction Stop }
}
catch {
    throw "The API key isn't in the vault. Add it once with: Set-Secret -Name LabApiKey"
}

try {
    $servers = Invoke-RestMethod -Uri "$Api/servers?role=$Role" -Headers $headers -ErrorAction Stop
}
catch {
    throw "Couldn't read $Api/servers: $($_.Exception.Message)"
}
"Found $(@($servers).Count) $Role server(s)."

foreach ($s in $servers) {
    if (-not $PSCmdlet.ShouldProcess($s.name, "Set notes to '$Note'")) { continue }
    $body = @{ notes = $Note } | ConvertTo-Json
    try {
        $now = Invoke-RestMethod -Uri "$Api/servers/$($s.name)" -Method Patch -Headers $headers `
            -Body $body -ContentType 'application/json' -ErrorAction Stop
        # Read-back: the API answers with the server as it is now.
        $result = if ($now.notes -eq $Note) { 'Updated' } else { "Check: notes read '$($now.notes)'" }
    }
    catch {
        $result = "Failed: $($_.Exception.Message)"
    }
    [pscustomobject]@{ Server = $s.name; Result = $result }
}
