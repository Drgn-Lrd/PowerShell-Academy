# Day 18: REST APIs

**Goal:** read data from a web API, filter it, and send a small change back, with the API key kept in the secret vault.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### What a REST API is

Many tools you use (monitoring, ticketing, inventory, cloud services) have a **REST API**: web addresses that a script can call to read or change data, instead of clicking through the web page. You send a request to a URL, and it answers with data, almost always as **JSON** (Day 10).

| Part | Example | Meaning |
| --- | --- | --- |
| URL | `http://lab-web01/api/servers` | what you're asking about |
| method | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | read, create, replace, change part, delete |
| headers | `X-Api-Key: ...` | extra details, like who you are |
| body | `{"notes":"Cert renewed"}` | the data you send with a `POST`, `PUT` or `PATCH` |

The practice console has a small lab API at `http://lab-web01/api`. It lists the lab servers and lets you change their notes and patch group.

### Invoke-RestMethod

`Invoke-RestMethod` calls the API and turns the JSON answer straight into objects:

```powershell
Invoke-RestMethod -Uri http://lab-web01/api/health
```

Most APIs need you to prove who you are. This one wants a key in an `X-Api-Key` header. Without it, you get `(401) Unauthorized`:

```powershell
Invoke-RestMethod -Uri http://lab-web01/api/servers
```

### The key lives in the vault

The key is a secret, so it lives in the vault (Day 14), never in the script. `-AsPlainText` gives the text the header needs. Get it at the last moment and put it straight into the headers:

```powershell
$headers = @{ 'X-Api-Key' = Get-Secret -Name LabApiKey -AsPlainText }
$servers = Invoke-RestMethod -Uri http://lab-web01/api/servers -Headers $headers
$servers | Format-Table -Property name, role, patchGroup, lastPatched
```

The answer is ordinary objects, so everything from Month 1 works on it:

```powershell
$servers | Where-Object role -eq 'Web' | Select-Object -Property name, patchGroup
```

Many APIs also filter for you in the URL, which saves sending data you'll throw away: `http://lab-web01/api/servers?role=Web`.

### Sending a change

To change something, send the new values as JSON in the body, with the right method. Build the JSON with `ConvertTo-Json`; don't type it by hand, where one missing quote breaks it:

```powershell
$headers = @{ 'X-Api-Key' = Get-Secret -Name LabApiKey -AsPlainText }
$body = @{ notes = 'Certificate renewed' } | ConvertTo-Json
Invoke-RestMethod -Uri http://lab-web01/api/servers/LAB-WEB02 -Method Patch -Headers $headers -Body $body -ContentType 'application/json'
```

The API answers with the server as it is now, which is your read-back (Day 13): check the field you changed says what you sent.

### Invoke-WebRequest: when you need the whole answer

`Invoke-WebRequest` gives you the raw response instead of objects: the status code, the headers and the text of the body. Use it when the status code matters, or the answer isn't JSON:

```powershell
$r = Invoke-WebRequest -Uri http://lab-web01/api/health -UseBasicParsing
$r.StatusCode
$r.Content
```

`-UseBasicParsing` stops Windows PowerShell 5.1 trying to use Internet Explorer to read the page, which fails on servers where it's never been run.

### When it fails

An API error comes back as a status code in the error message. The common ones:

| Code | Means |
| --- | --- |
| 400 | your request was wrong, often bad JSON in the body |
| 401 | missing or wrong key |
| 403 | the key is fine, but it isn't allowed to do this |
| 404 | there's no such thing at that URL |
| 500 | the API itself broke |

Wrap calls in `try`/`catch` (Day 6) and put the code and the URL in the message.

!!! warning "Security"
    The key goes in a header, never in the URL (`?apikey=...`): URLs are written to web server logs and proxy logs. Never print the headers or the key, and never keep the key in a variable for the whole script. Use `https://` for any real API, so the key isn't sent across the network as plain text; the lab API uses `http://` only because it's pretend.

!!! tip "Same command, different spelling"
    `irm` is `Invoke-RestMethod`, and `iwr`, `curl` and `wget` are all `Invoke-WebRequest` in Windows PowerShell 5.1. That last one surprises people: `curl` in a 5.1 window isn't the real curl program unless you type `curl.exe`.

## Try it

```powershell
Invoke-RestMethod -Uri http://lab-web01/api/health
Invoke-RestMethod -Uri http://lab-web01/api/servers
```

The second one fails with 401: no key.

```powershell
$headers = @{ 'X-Api-Key' = Get-Secret -Name LabApiKey -AsPlainText }
$servers = Invoke-RestMethod -Uri http://lab-web01/api/servers -Headers $headers
$servers | Format-Table -Property name, role, patchGroup, lastPatched
$servers | Where-Object role -eq 'Web' | Select-Object -Property name, patchGroup
```

```powershell
$headers = @{ 'X-Api-Key' = Get-Secret -Name LabApiKey -AsPlainText }
$body = @{ notes = 'Certificate renewed' } | ConvertTo-Json
$body
Invoke-RestMethod -Uri http://lab-web01/api/servers/LAB-WEB02 -Method Patch -Headers $headers -Body $body -ContentType 'application/json'
```

```powershell
$r = Invoke-WebRequest -Uri http://lab-web01/api/health -UseBasicParsing
$r.StatusCode
$r.Content
```

## Example script

```powershell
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
```

!!! note "More than one way"
    Getting data out of a tool that has a web page:

    - **`Invoke-RestMethod` against its API**, as here: you get objects, and changes are one call. The best choice when the tool has an API.
    - **A PowerShell module from the vendor**, if there is one: it wraps the API in cmdlets with help and tab completion. Check the PowerShell Gallery before writing your own calls.
    - **An export file** (CSV or JSON) from the tool's web page, read with `Import-Csv` or `ConvertFrom-Json`: no key needed, but someone has to click Export each time.

!!! info "Automate it"
    An API turns a manual step in a web page into one line in a script. If you find yourself copying the same values into the same web form every week, check whether the tool has an API.

## Lab

1. Call `/api/health` and `/api/servers` without a key. What status code does the second give, and what does it mean?
2. Read the servers with the key from the vault. Which servers are in patch group A?
3. Get just the web servers two ways: with `Where-Object`, and with `?role=Web` in the URL. Which one sends less data across the network?
4. Change LAB-WEB02's `patchGroup` to `C` with a `PATCH`, then read LAB-WEB02 back with a `GET` to check it.
5. Run the example script (`C:\Lab\Scripts\day-18-Update-ServerNote.ps1`) with `-WhatIf`, then without. What did the read-back say?
6. Send a `PATCH` with a body that isn't valid JSON (type it by hand and leave out a quote). Read the error code.

## Check yourself

1. What's the difference between `Invoke-RestMethod` and `Invoke-WebRequest`?

    ??? question "Answer"
        `Invoke-RestMethod` turns the answer into objects. `Invoke-WebRequest` gives you the raw response: status code, headers and the body as text.

2. Where does an API key belong in a script?

    ??? question "Answer"
        In the secret vault, read with `Get-Secret -AsPlainText` just before the call and put straight into a header. Never in the script, the URL or a log.

3. Why build a request body with `ConvertTo-Json` instead of typing the JSON?

    ??? question "Answer"
        It always produces valid JSON, with the quotes and escaping right. A hand-typed body breaks on one missing quote and the API answers 400.

4. What do 401 and 404 mean?

    ??? question "Answer"
        401: the key is missing or wrong. 404: there's nothing at that URL, like a server name the API doesn't know.
