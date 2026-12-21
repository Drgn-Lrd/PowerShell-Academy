# Day 5: HTTPS done properly

**Goal:** check and set which TLS versions and ciphers a Windows web server offers, send users to HTTPS and keep them there, and check every server against a baseline.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### TLS is a Windows setting, not an IIS one

IIS doesn't choose TLS versions or ciphers: **SCHANNEL**, the Windows security provider, does, for every service on the server that uses it (IIS, RDP, SQL Server's encryption, and others). The settings are in the registry under

`HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL`

- `Protocols\<version>\Server` with `Enabled` and `DisabledByDefault`, for TLS 1.0, TLS 1.1, TLS 1.2 and TLS 1.3 (and the old SSL 2.0 and 3.0).
- `Ciphers\<cipher>` with `Enabled`, for things like `Triple DES 168` and `RC4 128/128`.
- The **cipher suite order** is a group policy setting (SSL Cipher Suite Order), or `Get-TlsCipherSuite` and `Disable-TlsCipherSuite` in PowerShell.

A missing key means Windows uses its built-in default for that version, which depends on the Windows build. So "the key isn't there" doesn't mean "it's off". Your baseline (the DISA STIG for IIS and Windows, Day 7 of this course) says what each should be, and the ACAS course's Day 12 showed how a scan finds the gaps.

Changes take effect after a **restart**, and they affect every TLS service on the server, so test old clients (monitoring tools, scripts, partner systems) before turning a version off.

### Keep users on HTTPS

- **Redirect** HTTP to HTTPS: an HTTP binding whose only job is to send a 301 to the HTTPS address. In IIS that's the URL Rewrite module or the HTTP Redirect feature.
- **HSTS** (HTTP Strict Transport Security) tells browsers to use HTTPS for this host name from now on, even if someone types `http://`. IIS 10 on Windows Server 2022 has an HSTS setting on each site (max-age, include subdomains, redirect HTTP to HTTPS). Turn it on only once HTTPS works everywhere on that host name: browsers remember it.
- **Require SSL** on the site, so nothing is served over plain HTTP by mistake.

### A baseline, checked by script

Write down the settings once (which protocols on and off, which ciphers off), then check every server against it. It's the same pattern as the Sysadmin course's baseline lesson, for SCHANNEL.

!!! example "Three ways"
    Turning off TLS 1.0 and TLS 1.1 on a web server:

    - **Click:** `regedit` (or a tool your organization approves) under the SCHANNEL Protocols key, then a restart.
    - **Command:** `New-Item` and `New-ItemProperty` for `TLS 1.0\Server` and `TLS 1.1\Server`, `Enabled` = 0 and `DisabledByDefault` = 1, through `Invoke-Command`.
    - **At scale:** a group policy (or your configuration tool) that sets them on every web server, and today's example script to prove each server matches.

!!! abstract "Ticket it"
    The baseline you checked against, each server by name with its values before and after, the restart time, and the proof after: the baseline check, plus an external test (a re-scan, Day 12 of the ACAS course, or a TLS test tool).

!!! success "Name it"
    A load balancer can hide a server with the old settings: users only hit it sometimes. Check each server directly, by name.

!!! info "Automate it"
    Reading a dozen registry values on each server by hand is how one gets missed. A baseline script reads them all, everywhere, the same way.

!!! warning "Security"
    Don't turn on HSTS for a host name until every page and every service on it works over HTTPS, and start with a short max-age: browsers enforce it for as long as you say. Never fix a certificate or TLS error by turning HTTPS off.

## Try it

The protocol and cipher keys on this server (no output means the key isn't there, so Windows uses its default):

```powershell
$base = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL'
foreach ($version in 'TLS 1.0', 'TLS 1.1', 'TLS 1.2') {
    $key = "$base\Protocols\$version\Server"
    [pscustomobject]@{
        Protocol = $version
        KeySet   = Test-Path -Path $key
        Enabled  = if (Test-Path -Path $key) { (Get-ItemProperty -Path $key).Enabled } else { '(default)' }
    }
}
```

The baseline, written down once:

```powershell
@'
Path,Name,Expected
Protocols\TLS 1.0\Server,Enabled,0
Protocols\TLS 1.1\Server,Enabled,0
Protocols\TLS 1.2\Server,Enabled,1
Ciphers\Triple DES 168,Enabled,0
'@ | Set-Content -Path C:\Lab\Notes\schannel-baseline.csv
Import-Csv -Path C:\Lab\Notes\schannel-baseline.csv
```

Set TLS 1.0 and 1.1 off and TLS 1.2 on, on LAB-WEB01:

```powershell
Invoke-Command -ComputerName LAB-WEB01 -ScriptBlock {
    $base = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL\Protocols'
    foreach ($version in 'TLS 1.0', 'TLS 1.1') {
        New-Item -Path "$base\$version\Server" -Force | Out-Null
        New-ItemProperty -Path "$base\$version\Server" -Name Enabled -Value 0 -PropertyType DWord -Force | Out-Null
        New-ItemProperty -Path "$base\$version\Server" -Name DisabledByDefault -Value 1 -PropertyType DWord -Force | Out-Null
    }
    New-Item -Path "$base\TLS 1.2\Server" -Force | Out-Null
    New-ItemProperty -Path "$base\TLS 1.2\Server" -Name Enabled -Value 1 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -Path "$base\TLS 1.2\Server" -Name DisabledByDefault -Value 0 -PropertyType DWord -Force | Out-Null
}
```

Check both servers against the baseline:

```powershell
C:\Lab\Scripts\day-05-Test-SchannelBaseline.ps1 -ComputerName LAB-WEB01, LAB-WEB02
```

## Example script

```powershell
<#
    IIS Day 5 example: check SCHANNEL settings against a baseline.

    The baseline CSV has Path (under the SCHANNEL key), Name and Expected.
    For each server and each line: the value now (or "not set", meaning the
    Windows default) and PASS or FAIL. A missing key fails, because the
    default isn't something you can show an assessor.
#>
param(
    [string[]]$ComputerName = @('LAB-WEB01', 'LAB-WEB02'),

    [string]$BaselinePath = 'C:\Lab\Notes\schannel-baseline.csv'
)

$baseline = Import-Csv -Path $BaselinePath | ConvertTo-Json

Invoke-Command -ComputerName $ComputerName -ArgumentList $baseline -ScriptBlock {
    param($Json)
    $root = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL'
    foreach ($line in ($Json | ConvertFrom-Json)) {
        $key = Join-Path -Path $root -ChildPath $line.Path
        $value = if (Test-Path -Path $key) { Get-ItemPropertyValue -Path $key -Name $line.Name -ErrorAction SilentlyContinue }
        [pscustomobject]@{
            Server  = $env:COMPUTERNAME
            Setting = "$($line.Path)\$($line.Name)"
            Value   = if ($null -eq $value) { 'not set' } else { $value }
            Result  = if ("$value" -eq $line.Expected) { 'PASS' } else { 'FAIL' }
        }
    }
} | Select-Object -Property Server, Setting, Value, Result
```

## Lab

1. Read the TLS protocol keys on LAB-WEB01. Which are set, and which use the Windows default?
2. Write the SCHANNEL baseline from Try it.
3. Run the example script (`C:\Lab\Scripts\day-05-Test-SchannelBaseline.ps1`) for both web servers. How many FAILs, and why do missing keys fail?
4. Set the protocols on LAB-WEB01 as in Try it, and turn off Triple DES 168 too.
5. Make LAB-WEB02 match, through `Invoke-Command`.
6. Run the baseline check again. Everything should PASS. What still has to happen on a real server before the change takes effect?
7. On your lab VM: turn on HSTS for a test site in IIS Manager (the site's **HSTS** settings), with a short max-age, and check the `Strict-Transport-Security` header with `Invoke-WebRequest`.
8. Write the ticket note: the baseline, each server before and after, the restart, and the external check you'd run.

## Check yourself

1. Which part of Windows decides the TLS versions IIS offers?

    ??? question "Answer"
        SCHANNEL, through registry settings that apply to every service on the server that uses it.

2. What does a missing SCHANNEL Protocols key mean?

    ??? question "Answer"
        Windows uses its built-in default for that version, which depends on the Windows build. It doesn't mean the version is off.

3. Why turn on HSTS only after HTTPS works everywhere on the host name?

    ??? question "Answer"
        Browsers remember it for the max-age and refuse plain HTTP to that host name, so anything that only works over HTTP breaks.

4. What else does turning off a TLS version on a server affect?

    ??? question "Answer"
        Every service on that server that uses SCHANNEL, and every client that can only speak the old version, so test first and restart in a window.
