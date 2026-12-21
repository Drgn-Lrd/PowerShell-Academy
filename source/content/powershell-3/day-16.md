# Day 16: .NET, classes and enums

**Goal:** use .NET types and static methods when a cmdlet doesn't do the job, and define your own classes and enums to give your module's output a fixed shape.

**Time:** about 25 minutes reading, 40 minutes lab (the class and TLS parts on your lab VM).

## Read

### PowerShell sits on .NET

Every object in PowerShell is a .NET object. A date is a `System.DateTime`, a file is a `System.IO.FileInfo`, a certificate is a `System.Security.Cryptography.X509Certificates.X509Certificate2`. `Get-Member` and `.GetType().FullName` tell you which:

```powershell
(Get-Date).GetType().FullName
Get-Item -Path C:\Lab\Config\web1.config | Get-Member -MemberType Method | Select-Object -First 5
```

Cmdlets cover most of what you need. Reach past them when:

- there's **no cmdlet** for it (checking a remote site's TLS certificate, parsing a URL into its parts),
- you need a **conversion or calculation** that's built into a type (`[datetime]::ParseExact`, `[math]::Round`),
- a hot loop is too slow with cmdlets (Day 13), and the module will run in FullLanguage.

### Static members

A **static** method belongs to the type, not to an object, and you call it with `::`:

```powershell
[math]::Round(7.4567, 2)
[datetime]::ParseExact('20261218', 'yyyyMMdd', $null)
[System.IO.Path]::GetFileNameWithoutExtension('C:\Lab\Scripts\day-11-Get-IisErrorReport.ps1')
[System.Net.IPAddress]::Parse('10.10.20.21')
[timespan]::FromMinutes(90).TotalHours
```

A **cast** turns a value into a type, and checks it at the same time:

```powershell
$u = [uri]'https://lab-web01.lab.local:8443/api/orders?id=5'
$u.Host
$u.Port
```

Type names can drop the `System.` at the front: `[System.Math]` and `[math]` are the same. To find what a type offers, use `[math] | Get-Member -Static` on your lab VM, or the .NET documentation on learn.microsoft.com.

### Add-Type

`Add-Type` does two things:

- **`-AssemblyName`** loads a .NET library that isn't loaded by default, like `System.Windows.Forms` (Day 15) or `System.Web`.
- **`-TypeDefinition`** compiles C# code into a type on the fly.

The second is powerful and risky: it's blocked under Constrained Language Mode (Day 7), it's one of the things defenders watch for, and a reviewer has to read C# as well as PowerShell. Use it only when there's no other way, and get it reviewed.

### Enums

An **enum** is a fixed list of named values. It stops a status from being any string someone happens to type:

```{.powershell .no-try}
enum CertState {
    Valid
    ExpiringSoon
    Expired
    NotFound
}
[CertState]::ExpiringSoon
[CertState]'Expired'
[CertState]'Expird'      # error: not one of the values
```

Use an enum as a parameter type and PowerShell checks the value and offers Tab completion, like `ValidateSet` but reusable across functions.

### Classes

A **class** defines the shape of an object: its properties, their types, and code that belongs with them. Compared with `[pscustomobject]@{ }`, a class guarantees every object has the same properties with the right types, and can have a constructor and methods:

```{.powershell .no-try}
class SiteCertCheck {
    [string]$Server
    [string]$Subject
    [datetime]$NotAfter
    [CertState]$State

    SiteCertCheck([string]$server, [string]$subject, [datetime]$notAfter) {
        $this.Server = $server
        $this.Subject = $subject
        $this.NotAfter = $notAfter
        $this.State = $this.GetState(30)
    }

    [CertState] GetState([int]$warnDays) {
        if ($this.NotAfter -lt (Get-Date)) { return [CertState]::Expired }
        if ($this.NotAfter -lt (Get-Date).AddDays($warnDays)) { return [CertState]::ExpiringSoon }
        return [CertState]::Valid
    }

    [string] ToString() { return "$($this.Server): $($this.State) until $($this.NotAfter.ToString('yyyy-MM-dd'))" }
}

$check = [SiteCertCheck]::new('LAB-WEB01', 'CN=lab-web01.lab.local', (Get-Date).AddDays(12))
$check.State
```

Things that catch people out:

- Methods must say what they return (`[CertState]`, `[void]`) and must use `return`; output doesn't fall out of a method the way it does from a function.
- Inside a class, refer to properties with `$this.`.
- A class defined in a module isn't visible to the caller after `Import-Module`. Use `using module LabTools` at the top of the script instead.
- Changing a class means starting a new PowerShell window: the old definition stays loaded.

For most module output, `[pscustomobject]` with a consistent set of properties is enough. Reach for a class when several functions pass the same kind of object between them, or when the object needs its own methods.

!!! warning "Security"
    A TLS check written with .NET can skip certificate validation (a callback that returns `$true` for everything). Use that only to *read* a certificate you're checking, never in code that sends data or credentials, and say so in a comment. Code that trusts every certificate is exactly what an attacker in the middle of a connection hopes for.

!!! tip "Same command, different spelling"
    You'll see objects created as `New-Object System.Net.Sockets.TcpClient`, as `[System.Net.Sockets.TcpClient]::new()`, and from a class as `[SiteCertCheck]::new(...)` or `New-Object SiteCertCheck -ArgumentList ...`. Same object; `::new()` is faster and shows the constructor's parameters with Ctrl+Space in the ISE.

## Try it

What type is it, and what can it do?

```powershell
(Get-Date).GetType().FullName
Get-Item -Path C:\Lab\Config\web1.config | Get-Member -MemberType Method | Select-Object -First 5
```

Static methods:

```powershell
[math]::Round(7.4567, 2)
[datetime]::ParseExact('20261218', 'yyyyMMdd', $null)
[System.IO.Path]::GetFileNameWithoutExtension('C:\Lab\Scripts\day-11-Get-IisErrorReport.ps1')
[System.IO.Path]::GetExtension('C:\Lab\Config\web1.config')
[timespan]::FromMinutes(90).TotalHours
```

A cast as a check:

```powershell
$u = [uri]'https://lab-web01.lab.local:8443/api/orders?id=5'
$u | Select-Object -Property Scheme, Host, Port, AbsolutePath, Query
[System.Net.IPAddress]::Parse('10.10.20.21')
[System.Net.IPAddress]::Parse('10.10.20.300')
```

The practice console doesn't have PowerShell classes, enums, or network sockets. Run the **Read** examples for those on your lab VM.

## Example script

```powershell
<#
.SYNOPSIS
    Connects to each site's HTTPS port, reads the certificate the site
    actually presents, and returns one SiteCertCheck object per site.

.DESCRIPTION
    Run this on your lab VM: it uses .NET network classes and a PowerShell
    class, which the practice console doesn't have.
    Certificate validation is turned off for this connection ONLY so an
    expired or untrusted certificate can still be read and reported.
    No data is sent over the connection.

.EXAMPLE
    .\day-16-Test-SiteCertificate.ps1 -Site lab-web01.lab.local, lab-web02.lab.local -WarnDays 30
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$Site,

    [int]$Port = 443,

    [int]$WarnDays = 30
)

enum CertState { Valid; ExpiringSoon; Expired; Unreachable }

class SiteCertCheck {
    [string]$Site
    [string]$Subject
    [string]$Thumbprint
    [Nullable[datetime]]$NotAfter
    [CertState]$State
    [string]$Detail
}

foreach ($name in $Site) {
    $result = [SiteCertCheck]::new()
    $result.Site = "${name}:$Port"
    $tcp = $null; $ssl = $null
    try {
        $tcp = [System.Net.Sockets.TcpClient]::new()
        $tcp.ReceiveTimeout = 5000
        $tcp.Connect($name, $Port)
        # Read-only check: accept any certificate so expired ones can be reported. Never reuse this callback to send data.
        $ssl = [System.Net.Security.SslStream]::new($tcp.GetStream(), $false, { $true })
        $ssl.AuthenticateAsClient($name)
        $cert = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($ssl.RemoteCertificate)

        $result.Subject = $cert.Subject
        $result.Thumbprint = $cert.Thumbprint
        $result.NotAfter = $cert.NotAfter
        $result.State = if ($cert.NotAfter -lt (Get-Date)) { [CertState]::Expired }
                        elseif ($cert.NotAfter -lt (Get-Date).AddDays($WarnDays)) { [CertState]::ExpiringSoon }
                        else { [CertState]::Valid }
        $result.Detail = "$([int]($cert.NotAfter - (Get-Date)).TotalDays) days left"
    } catch {
        $result.State = [CertState]::Unreachable
        $result.Detail = $_.Exception.InnerException.Message
        if (-not $result.Detail) { $result.Detail = $_.Exception.Message }
    } finally {
        if ($ssl) { $ssl.Dispose() }
        if ($tcp) { $tcp.Dispose() }
    }
    $result
}
```

!!! note "More than one way"
    Two genuinely different ways to check a site's certificate:

    - **Connect and read what the site presents**, as here, with .NET: proves what clients actually see, including a wrong certificate bound to the site.
    - **Read the certificate store on the server**: `Get-ChildItem Cert:\LocalMachine\My` (Month 1) or `Get-LabCertStatus`. Simple, works in Constrained Language Mode, but shows what's installed, not what IIS is serving.

!!! info "Automate it"
    Run the site check against every site, by name, once a week, and compare it with the store check. When they disagree, IIS is serving a different certificate from the one you think, which is exactly what goes wrong after a certificate renewal.

## Lab

1. Run the **Try it** blocks. What type does `Get-Date` return? What does the bad IP address do?
2. Use `[datetime]::ParseExact` to turn `18/12/2026 08:12` into a date. What format string do you need?
3. Pull the host and port out of `https://lab-sql01.lab.local:1433/` with a `[uri]` cast.
4. On your lab VM: create the `CertState` enum and the `SiteCertCheck` class from **Read**. Make one with a date 12 days away and one 60 days away, and check their `State`. Try casting `'Expird'` to `[CertState]`.
5. On your lab VM: run the example script against your lab web server and a name that doesn't exist. What `State` and `Detail` does each get?
6. On your lab VM: compare the example script's thumbprint with `Get-ChildItem Cert:\LocalMachine\My` on the same server. Do they match?

## Check yourself

1. When should you reach past cmdlets to .NET?

    ??? question "Answer"
        When there's no cmdlet for the job, when a type has a built-in conversion or calculation you need, or when a hot loop is too slow, as long as the code won't run under Constrained Language Mode.

2. What's the difference between `[math]::Round(2.5)` and `$x.Round()`?

    ??? question "Answer"
        `::` calls a static method on the type itself. `.` calls a method on an object. `Round` is static, so it's called on `[math]`.

3. What does an enum give you over a plain string?

    ??? question "Answer"
        Only the listed values are accepted, a typo is an error, and it works as a parameter type with Tab completion.

4. A class method outputs a value but the caller gets nothing. Why?

    ??? question "Answer"
        Class methods don't send output like functions do. The method must declare a return type and use `return`.
