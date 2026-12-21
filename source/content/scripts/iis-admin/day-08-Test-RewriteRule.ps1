<#
    IIS Day 8 example: test URL Rewrite rules against a list of expected results.

    Each test says what a URL should do: redirect (with the status code and
    target) or answer 200 with some text in the page. Run it after every rule
    change, on every server, and attach the output to the ticket.
#>
param([string[]]$ComputerName = @('lab-web01', 'lab-web02'))

$tests = @(
    @{ Path = '/old-help/tls.html'; Status = 302; Location = '/help/tls.html' }
    @{ Path = '/h/tls'; Status = 200; Contains = 'TLS help' }
    @{ Path = '/help/index.html'; Status = 200; Contains = 'LabApp help' }
)

foreach ($server in $ComputerName) {
    foreach ($t in $tests) {
        $uri = "http://$($server):8080$($t.Path)"
        try { $r = Invoke-WebRequest -Uri $uri -MaximumRedirection 0 -ErrorAction SilentlyContinue; $got = $r.StatusCode }
        catch { $r = $null; $got = $_.Exception.Message }
        $ok = $r -and $r.StatusCode -eq $t.Status
        if ($ok -and $t.Location) { $ok = $r.Headers.Location -like "*$($t.Location)" }
        if ($ok -and $t.Contains) { $ok = $r.Content -like "*$($t.Contains)*" }
        [pscustomobject]@{ Server = $server; Path = $t.Path; Got = $got; Result = if ($ok) { 'PASS' } else { 'FAIL' } }
    }
}
