# Day 11: Certificates with PowerShell

**Goal:** find certificates by subject, expiry and purpose, clean up thumbprints copied from other tools, and check for a private key.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The certificate drive

You've used `Cert:\LocalMachine\My` since Month 1. It's the computer's **Personal** store, the one IIS and most services use. Each item is a certificate object with properties you can filter on:

| Property | What it is |
| --- | --- |
| `Subject` | who the certificate is for, like `CN=lab-web01.lab.local` |
| `Issuer` | who signed it. Same as `Subject` means **self-signed** |
| `NotAfter` | when it expires |
| `Thumbprint` | its 40-character fingerprint, used to pick exactly this certificate |
| `HasPrivateKey` | whether this computer holds the private key. Without it, a web server can't use the certificate |
| `DnsNameList` | every name the certificate covers (its subject alternative names) |
| `EnhancedKeyUsageList` | what it's for, like Server Authentication |

### Finding certificates

```powershell
Get-ChildItem -Path Cert:\LocalMachine\My -ExpiringInDays 60      # expiring in the next 60 days
Get-ChildItem -Path Cert:\LocalMachine\My -DnsName 'lab-web01*'   # covers this name
Get-ChildItem -Path Cert:\LocalMachine\My -SSLServerAuthentication  # can be used for HTTPS
Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object { -not $_.HasPrivateKey }
```

`-ExpiringInDays`, `-DnsName` and `-SSLServerAuthentication` only exist on the certificate drive. Elsewhere you filter with `Where-Object`, which always works.

How many days are left is a date sum:

```powershell
Get-ChildItem -Path Cert:\LocalMachine\My |
    Select-Object -Property Subject, NotAfter, @{ Name = 'DaysLeft'; Expression = { ($_.NotAfter - (Get-Date)).Days } }
```

### Thumbprint traps

A thumbprint is 40 hexadecimal characters (0 to 9 and A to F). Copy one from the certificate console (`certlm.msc`) and you often get extra baggage:

- **spaces** between pairs: `1a 2b 3c ...`
- **lower case** letters
- an **invisible character** at the start (a left-to-right mark, `U+200E`) that you can't see but that breaks every comparison

Clean a thumbprint before you use it: keep only the hex characters, and make them upper case.

```powershell
$copied = [char]0x200E + '1a 2b 3c 4d 5e 6f 70 81 92 a3 b4 c5 d6 e7 f8 09 1a 2b 3c 4d'
$copied.Length                                   # 60, not 40
$clean = ($copied -replace '[^0-9A-Fa-f]', '').ToUpper()
$clean.Length                                    # 40
Test-Path -Path "Cert:\LocalMachine\My\$clean"
```

`-replace '[^0-9A-Fa-f]', ''` means "remove every character that is **not** 0 to 9, A to F or a to f". The `^` inside the brackets means "not".

!!! warning "Security"
    A thumbprint that's off by one invisible character finds no certificate, and a script that doesn't check will happily write it into a config file anyway. Always clean a thumbprint, check it's 40 characters, and check `Test-Path Cert:\LocalMachine\My\<thumbprint>` before you use it.

### Templates

Certificates from a Windows certificate authority carry the **template** they were made from, like "Web Server". In Windows PowerShell 5.1 it's not a simple property; it's in the certificate's extensions:

```{.powershell .no-try}
$cert.Extensions | Where-Object { $_.Oid.FriendlyName -match 'Template' } |
    ForEach-Object { $_.Format($false) }
```

That works on a real certificate on your lab VM. The practice console's certificates don't carry a template.

!!! tip "Same command, different spelling"
    `dir Cert:\LocalMachine\My` and `gci cert:\localmachine\my` are the same as `Get-ChildItem -Path Cert:\LocalMachine\My`. The drive name ignores case. `certutil -store My` is the old Windows tool for the same store; it gives text, not objects.

## Try it

```powershell
Get-ChildItem -Path Cert:\LocalMachine\My |
    Select-Object -Property Subject, NotAfter, HasPrivateKey, @{ Name = 'DaysLeft'; Expression = { ($_.NotAfter - (Get-Date)).Days } }
```

```powershell
Get-ChildItem -Path Cert:\LocalMachine\My -ExpiringInDays 60 | Select-Object -Property Subject, NotAfter
Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object { -not $_.HasPrivateKey } | Select-Object -Property Subject, Thumbprint
Get-ChildItem -Path Cert:\LocalMachine\My | Where-Object { $_.Subject -eq $_.Issuer } | Select-Object -Property Subject
```

```powershell
$cert = Get-ChildItem -Path Cert:\LocalMachine\My -DnsName 'lab-web01*'
$cert.DnsNameList
$cert.EnhancedKeyUsageList
```

```powershell
$copied = [char]0x200E + '1a 2b 3c 4d 5e 6f 70 81 92 a3 b4 c5 d6 e7 f8 09 1a 2b 3c 4d'
$copied.Length
$clean = ($copied -replace '[^0-9A-Fa-f]', '').ToUpper()
$clean
$clean.Length
Test-Path -Path "Cert:\LocalMachine\My\$clean"
```

## Example script

```powershell
<#
    Day 11 example: a certificate report you can run on any server.

    Get-CertReport lists every certificate in the computer's Personal store
    with its days left and a state: Expired, Warning (inside -WarnDays) or
    OK. It also flags certificates with no private key and self-signed ones.
#>
function Get-CertReport {
    [CmdletBinding()]
    param(
        [ValidateRange(1, 365)]
        [int]$WarnDays = 60
    )
    $now = Get-Date
    foreach ($cert in Get-ChildItem -Path Cert:\LocalMachine\My) {
        $daysLeft = ($cert.NotAfter - $now).Days
        $state = if ($daysLeft -lt 0) { 'Expired' } elseif ($daysLeft -le $WarnDays) { 'Warning' } else { 'OK' }

        # Things worth a second look, even when the date is fine.
        $flags = @()
        if (-not $cert.HasPrivateKey)       { $flags += 'NoPrivateKey' }
        if ($cert.Subject -eq $cert.Issuer) { $flags += 'SelfSigned' }

        [pscustomobject]@{
            Computer   = $env:COMPUTERNAME
            Subject    = $cert.Subject
            Thumbprint = $cert.Thumbprint
            Expires    = $cert.NotAfter
            DaysLeft   = $daysLeft
            State      = $state
            Flags      = $flags -join ', '
        }
    }
}

# Cleans a thumbprint copied from the certificate console, and checks it.
function ConvertTo-CleanThumbprint {
    param([Parameter(Mandatory)][string]$Thumbprint)
    $clean = ($Thumbprint -replace '[^0-9A-Fa-f]', '').ToUpper()
    if ($clean.Length -ne 40) { throw "That thumbprint has $($clean.Length) hex characters after cleaning, not 40. Copy it again." }
    $clean
}

Get-CertReport -WarnDays 60 | Sort-Object -Property DaysLeft |
    Format-Table -Property Subject, DaysLeft, State, Flags -AutoSize
```

!!! note "More than one way"
    Finding certificates that expire soon:

    - **`-ExpiringInDays 60`** on the certificate drive: short, but only on that drive and only "in the next N days" (already expired ones are left out).
    - **`Where-Object` with a date sum**: works anywhere and can include expired ones: `Where-Object { $_.NotAfter -lt (Get-Date).AddDays(60) }`.
    - **`certutil -store My`**: the old tool, handy on a machine without PowerShell remoting, but you have to read its text yourself.

!!! info "Automate it"
    `Get-CertReport` is the heart of the Month 2 capstone. Day 15 runs it on every server at once, Day 16 schedules it, and Day 17 turns it into a module.

## Lab

1. List every certificate with its days left. Which one expires first, and which has already expired?
2. Find the certificate with no private key. Could IIS use it for HTTPS? Why not?
3. Find the self-signed certificate. How can you tell from its properties?
4. Clean the copied thumbprint from **Try it**, and check it with `Test-Path`. What were the three things wrong with it?
5. Run the example script (`C:\Lab\Scripts\day-11-Get-CertReport.ps1`). Then call `Get-CertReport -WarnDays 90`. Which state changed, and why?
6. Use `ConvertTo-CleanThumbprint` from the example on a thumbprint with one character missing. Read the error: does it tell you what to do?

## Check yourself

1. What does it mean when a certificate's `Subject` and `Issuer` are the same?

    ??? question "Answer"
        It's self-signed: it signed itself, so nothing outside the computer vouches for it.

2. Why does `HasPrivateKey` matter for a web server?

    ??? question "Answer"
        A server needs the private key to prove it owns the certificate. Without it, IIS can't use the certificate for HTTPS.

3. Name three things that can be wrong with a thumbprint copied from the certificate console.

    ??? question "Answer"
        Spaces between the pairs, lower-case letters, and an invisible character at the start.

4. What does `-replace '[^0-9A-Fa-f]', ''` do?

    ??? question "Answer"
        It removes every character that isn't a hexadecimal digit, leaving only 0 to 9 and A to F (either case).
