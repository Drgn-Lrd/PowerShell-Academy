# Day 6: Authentication and authorization

**Goal:** choose and set how a site checks who's calling, find out why Windows authentication fails with a 401, and fix a misplaced service principal name (SPN) without breaking anything else.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### Authentication and authorization

Two different questions, often mixed up:

- **Authentication:** who are you? IIS checks it with one or more authentication methods, set per site or folder.
- **Authorization:** now that I know who you are, may you have this? IIS answers it with authorization rules, and Windows answers it again with the file permissions (NTFS) on the content.

A 401 means authentication failed. A 403 usually means authentication worked and authorization said no.

### The methods you'll meet

| Method | What it does | Where it fits |
| --- | --- | --- |
| **Anonymous** | Everyone gets in as one account (`IUSR`, or the app pool's identity) | Public pages, static content |
| **Windows** | Kerberos or NTLM, using the caller's domain account, with no password prompt on domain machines | Internal apps on a domain |
| **Basic** | User name and password in each request, only base64-encoded | Avoid; only ever over HTTPS, and only when nothing else works |

With anonymous **and** Windows both on, IIS lets everyone in anonymously and never asks who they are. To make a site identify its users, turn anonymous **off** and Windows **on**.

### Authentication is locked at the server

The authentication sections are **locked** in applicationHost.config by default (`overrideModeDefault="Deny"`), so a site's web.config can't change them. Set them in applicationHost.config with a `<location>` tag for the site:

```{.powershell .no-try}
Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location 'LabApp' `
    -Filter system.webServer/security/authentication/windowsAuthentication -Name enabled -Value True
```

Try the same with `-PSPath 'IIS:\Sites\LabApp'` (the site's web.config) and IIS refuses with "This configuration section cannot be used at this path." That error means "set it one level up", not "it's broken".

### Kerberos and SPNs, in one page

Windows authentication tries **Kerberos** first, then falls back to **NTLM**. Kerberos is faster, can pass the user on to the SQL server (delegation), and is what most STIGs expect. It works like this:

1. The browser asks the domain controller for a ticket for `HTTP/lab-web01.lab.local`: the **SPN** for the name in the URL.
2. The domain controller looks up which account owns that SPN, and encrypts the ticket with **that account's** key.
3. IIS decrypts the ticket with the key of the account it runs as: the server's computer account (with the default `ApplicationPoolIdentity`), or a domain service account if the app pool uses one and Windows authentication is set to use the app pool's credentials.

If the SPN is on the wrong account, step 2 encrypts the ticket for an account IIS doesn't run as, step 3 can't decrypt it, and the user gets a **401**. The client logs Kerberos event **4, KRB_AP_ERR_MODIFIED**, which says exactly that.

Every computer account answers for `HOST/name`, and `HOST` covers HTTP. So for a site that runs as the computer account, there should be **no** `HTTP/` SPN at all. An `HTTP/` SPN only belongs on a domain account that the app pool really runs as. The classic mistake is someone registering `HTTP/server` on a different account "to fix Kerberos", which breaks it.

`setspn` is the tool:

| Command | Does |
| --- | --- |
| `setspn -L LAB\svc-report` | Lists an account's SPNs |
| `setspn -Q HTTP/lab-web01.lab.local` | Finds which account owns an SPN |
| `setspn -S HTTP/name LAB\account` | Adds one, after checking for duplicates |
| `setspn -D HTTP/name LAB\account` | Removes one |
| `setspn -X` | Lists duplicate SPNs in the domain |

### URL authorization

Once IIS knows who the user is, authorization rules (`system.webServer/security/authorization`) say who may reach a site or folder: allow `LAB\Lab Admins` to `/admin`, deny everyone else. Keep rules simple, put them on folders rather than single files, and remember the NTFS permissions still apply underneath.

!!! example "Three ways"
    Turning on Windows authentication for LabApp:

    - **Click:** IIS Manager > LabApp > **Authentication**: disable Anonymous, enable Windows.
    - **Command:** `Set-WebConfigurationProperty` against `MACHINE/WEBROOT/APPHOST` with `-Location 'LabApp'`, as above.
    - **At scale:** the same two lines inside `Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02`, then a request to each server to prove it.

!!! abstract "Ticket it"
    For an SPN change: the SPN, the account it was on and the one it's on now (or "removed"), the `setspn -Q` output before and after, the request that failed before and works after, and who approved the change. SPN changes need domain rights, so this is often a request to the AD team.

!!! success "Name it"
    SPNs are per name: `HTTP/lab-web01` and `HTTP/lab-web01.lab.local` are two SPNs. Check every name users type, short and full, for every server.

!!! warning "Security"
    Basic authentication sends a reusable password with every request: never use it without HTTPS, and prefer not at all. Don't put service account passwords in web.config, and don't "fix" Kerberos by turning it off: NTLM is weaker, and STIGs expect Kerberos where it can work.

## Try it

How LabApp checks callers now, on LAB-WEB01:

```powershell
foreach ($method in 'anonymousAuthentication', 'windowsAuthentication', 'basicAuthentication') {
    $value = Get-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location 'LabApp' `
        -Filter "system.webServer/security/authentication/$method" -Name enabled
    '{0,-24} {1}' -f $method, $value.Value
}
```

Try to set it in the site's web.config, and see the lock:

```powershell
Set-WebConfigurationProperty -PSPath 'IIS:\Sites\LabApp' -Filter system.webServer/security/authentication/windowsAuthentication -Name enabled -Value True
```

Set it in the right place: anonymous off, Windows on.

```powershell
Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location 'LabApp' -Filter system.webServer/security/authentication/anonymousAuthentication -Name enabled -Value False
Set-WebConfigurationProperty -PSPath MACHINE/WEBROOT/APPHOST -Location 'LabApp' -Filter system.webServer/security/authentication/windowsAuthentication -Name enabled -Value True
```

A request with no credentials, then one as you:

```powershell
try { (Invoke-WebRequest -Uri http://lab-web01.lab.local:8080/).StatusCode } catch { $_.Exception.Message }
try { (Invoke-WebRequest -Uri http://lab-web01.lab.local:8080/ -UseDefaultCredentials).StatusCode } catch { $_.Exception.Message }
```

The first 401 is expected. The second shouldn't happen. What did the Kerberos client log?

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Security-Kerberos' } -MaxEvents 1 |
    Format-List -Property TimeCreated, Id, Message
```

Which account owns the SPN in that message?

```powershell
setspn -Q HTTP/lab-web01.lab.local
setspn -L LAB\svc-report
```

## Example script

```powershell
<#
    IIS Day 6 example: who owns the HTTP SPNs for a web server's names?

    For each name (short and full), finds the account that owns HTTP/<name>.
    No HTTP SPN is fine for a site that runs as the computer account (HOST
    covers it). An HTTP SPN on any other account breaks Kerberos for that name.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),
    [string]$Domain = 'lab.local'
)

foreach ($computer in $ComputerName) {
    foreach ($name in $computer.ToLower(), "$($computer.ToLower()).$Domain") {
        $lines = setspn -Q "HTTP/$name"
        $owner = $lines | Where-Object { $_ -like 'CN=*' } | Select-Object -First 1
        [pscustomobject]@{
            Server = $computer
            Spn    = "HTTP/$name"
            Owner  = if ($owner) { ($owner -split ',')[0] -replace '^CN=', '' } else { '(none: HOST covers it)' }
            Result = if (-not $owner -or $owner -like "CN=$computer,*") { 'OK' } else { 'WRONG ACCOUNT' }
        }
    }
}
```

## Lab

1. Read the three authentication methods for LabApp on LAB-WEB01. Which would let anyone in?
2. Try to set Windows authentication in the site's web.config. Read the error: what does it tell you to do?
3. Turn anonymous off and Windows on, in applicationHost.config, for LabApp.
4. Request the site without credentials and with `-UseDefaultCredentials`. Which 401 is expected, and which isn't?
5. Read the Kerberos event. Which account does it say the SPN is on, compared with the one IIS uses?
6. Run the example script (`C:\Lab\Scripts\day-06-Get-HttpSpnOwner.ps1`) and save its output for the ticket.
7. Remove the two misplaced SPNs from `LAB\svc-report` with `setspn -D`, run `klist purge` so you get a new ticket, and request the site again with your credentials.
8. Run the example script again. Everything should be OK.
9. Write the ticket note: the symptom, the event, the SPN owner before and after, and the test that proves it.

## Check yourself

1. What's the difference between a 401 and a 403?

    ??? question "Answer"
        401: authentication failed (IIS doesn't know who you are). 403: authentication worked, but authorization or file permissions said no.

2. Why can't you turn on Windows authentication in the site's web.config?

    ??? question "Answer"
        The authentication sections are locked at the server by default. Set them in applicationHost.config with a location tag for the site.

3. Why does an HTTP SPN on the wrong account cause a 401?

    ??? question "Answer"
        The domain controller encrypts the Kerberos ticket for the account that owns the SPN. IIS runs as a different account, can't decrypt it, and rejects it.

4. A site runs as ApplicationPoolIdentity. Which HTTP SPN should exist for its name?

    ??? question "Answer"
        None. The computer account's HOST SPN covers HTTP for that name.
