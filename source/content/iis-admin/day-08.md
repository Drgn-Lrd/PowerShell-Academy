# Day 8: URL Rewrite and ARR

**Goal:** read and write URL Rewrite rules, tell a redirect from a rewrite, test a rule with `Invoke-WebRequest` before users meet it, and know what Application Request Routing adds.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Two add-ons, one family

**URL Rewrite** and **Application Request Routing (ARR)** are free Microsoft add-ons for IIS, installed separately (the lab servers have them). URL Rewrite changes or redirects URLs by rules; ARR uses those rules to forward requests to other servers.

### Redirect or rewrite?

| | Redirect | Rewrite |
| --- | --- | --- |
| What happens | IIS answers 301 or 302 with a `Location` header; the browser asks again at the new URL | IIS quietly serves a different path; the browser never knows |
| Address bar | Changes | Stays the same |
| Use it for | Moved pages, HTTP to HTTPS, old names to new names | Friendly URLs, hiding the real file layout |
| Status codes | 301 (permanent, browsers and search engines remember it), 302 or 307 (temporary) | Whatever the real page returns |

Use 302 while you test and 301 once you're sure: browsers cache a 301, so a wrong one is hard to take back.

### A rule, piece by piece

Rules live in `system.webServer/rewrite/rules`, usually in the site's web.config:

```{.powershell .no-try}
<rule name="Old help" stopProcessing="true">
  <match url="^old-help/(.*)" />
  <action type="Redirect" url="help/{R:1}" redirectType="Permanent" />
</rule>
```

- **match url:** a regular expression tested against the path **without** the leading slash (`old-help/tls.html`, not `/old-help/tls.html`). It ignores case unless `ignoreCase="false"`.
- **{R:1}:** the first captured group from the match, `(.*)` here. `{R:0}` is the whole match.
- **conditions** (optional): extra tests on server variables, like `{HTTPS}` is `off` or `{HTTP_HOST}` matches a name. The classic HTTP-to-HTTPS rule is a match on everything plus a condition on `{HTTPS}`.
- **action:** `Redirect`, `Rewrite`, `AbortRequest` or `CustomResponse`.
- **stopProcessing:** when this rule matches, don't run the rules after it. Rules run top to bottom, so order matters.

### Test before it goes live

`Invoke-WebRequest` follows redirects by itself, which hides them. Add `-MaximumRedirection 0` to see the redirect itself: Windows PowerShell 5.1 reports "maximum redirection count exceeded" as an error, but still gives you the response with its status code and `Location` header if you add `-ErrorAction SilentlyContinue`.

```{.powershell .no-try}
$r = Invoke-WebRequest -Uri http://lab-web01:8080/old-help/tls.html -MaximumRedirection 0 -ErrorAction SilentlyContinue
$r.StatusCode
$r.Headers.Location
```

For a rewrite, check the content: the URL you asked for, the page you meant.

### ARR in one paragraph

ARR turns a server into a **reverse proxy**: a rewrite rule whose target is another server (`http://lab-web02:8080/{R:1}`) forwards the request there and passes the answer back. With a **server farm** it can spread requests over several servers, check their health and keep a user on one server. Many sites use a dedicated load balancer instead; where ARR is used, its rules are read and tested exactly like any other rewrite rule.

!!! example "Three ways"
    Adding a redirect rule:

    - **Click:** IIS Manager > LabApp > **URL Rewrite** > **Add Rule(s)** > Blank rule, fill in the pattern and action.
    - **Command:** `Add-WebConfigurationProperty` to add the rule, then `Set-WebConfigurationProperty` for its `match` and `action`, as in Try it.
    - **At scale:** keep the rules in the site's web.config in your deployment package (Day 9), so every server gets exactly the same rules.

!!! abstract "Ticket it"
    For a rule change: the rule name, pattern and action, the server or package it went into, and the test results: each test URL with the status code and `Location` (or content) you expected and got.

!!! success "Name it"
    Test the rule on every server behind the load balancer by its own name, not just through the shared name: a rule missing from one server shows up as "it works sometimes".

!!! warning "Security"
    Never redirect to a URL built from the user's input without checking it: an open redirect lets attackers send your users to their site through your trusted name. Test patterns for what they match by accident, not just what you meant.

## Try it

The site's web.config has no rules yet:

```powershell
Get-Content -Path C:\inetpub\LabApp\web.config
```

Add a redirect from the old help address to the new one, as a temporary redirect (302) while you test:

```powershell
$site = 'IIS:\Sites\LabApp'
Add-WebConfigurationProperty -PSPath $site -Filter system.webServer/rewrite/rules -Name . -Value @{ name = 'Old help'; stopProcessing = 'True' }
Set-WebConfigurationProperty -PSPath $site -Filter "system.webServer/rewrite/rules/rule[@name='Old help']/match" -Name url -Value '^old-help/(.*)'
Set-WebConfigurationProperty -PSPath $site -Filter "system.webServer/rewrite/rules/rule[@name='Old help']/action" -Name . -Value @{ type = 'Redirect'; url = 'help/{R:1}'; redirectType = 'Found' }
```

Test the redirect itself, then follow it:

```powershell
$r = Invoke-WebRequest -Uri http://lab-web01:8080/old-help/tls.html -MaximumRedirection 0 -ErrorAction SilentlyContinue
'{0} -> {1}' -f $r.StatusCode, $r.Headers.Location
(Invoke-WebRequest -Uri http://lab-web01:8080/old-help/tls.html).Content
```

A rewrite: short addresses like `/h/tls` serve `/help/tls.html`, and the address stays the same.

```powershell
Add-WebConfigurationProperty -PSPath $site -Filter system.webServer/rewrite/rules -Name . -Value @{ name = 'Short help'; stopProcessing = 'True' }
Set-WebConfigurationProperty -PSPath $site -Filter "system.webServer/rewrite/rules/rule[@name='Short help']/match" -Name url -Value '^h/(\w+)$'
Set-WebConfigurationProperty -PSPath $site -Filter "system.webServer/rewrite/rules/rule[@name='Short help']/action" -Name . -Value @{ type = 'Rewrite'; url = 'help/{R:1}.html' }
(Invoke-WebRequest -Uri http://lab-web01:8080/h/tls).Content
```

## Example script

```powershell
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
```

## Lab

1. Read LabApp's web.config on LAB-WEB01. Is there a `rewrite` section?
2. Add the "Old help" redirect as a 302, and test it with and without `-MaximumRedirection 0`.
3. Add the "Short help" rewrite and test it. How can you tell it was a rewrite, not a redirect?
4. Run the example script (`C:\Lab\Scripts\day-08-Test-RewriteRule.ps1`). LAB-WEB02 answers 503: its app pool is still stopped by the database name typo from Day 1. Fix `Database.Name` in its `appsettings.json` (it should be `LabApp`), keeping a backup, and start `LabAppPool` there. Why does LAB-WEB02 still fail the rule tests?
5. Copy LabApp's web.config to LAB-WEB02 (keeping a backup of its old one), and run the tests again.
6. Change the redirect to 301 (`redirectType = 'Permanent'`) on both servers, now that it's tested, and update the test.
7. On your lab VM, if URL Rewrite is installed: write the HTTP-to-HTTPS rule in IIS Manager with a condition on `{HTTPS}`, and read the XML it wrote.
8. Write the ticket note: the two rules, where they live, and the test results per server.

## Check yourself

1. What's the difference between a redirect and a rewrite?

    ??? question "Answer"
        A redirect sends the browser a 301 or 302 to ask again at a new URL. A rewrite serves a different path without the browser knowing.

2. Why start with a 302 and switch to 301 later?

    ??? question "Answer"
        Browsers cache a 301, so a wrong permanent redirect is hard to take back.

3. What does `{R:1}` mean in a rule's action?

    ??? question "Answer"
        The first group captured by the match pattern's regular expression.

4. Why does `Invoke-WebRequest` need `-MaximumRedirection 0` to test a redirect?

    ??? question "Answer"
        Otherwise it follows the redirect and you only see the final page.
