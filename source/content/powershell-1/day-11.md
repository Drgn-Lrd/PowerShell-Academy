# Day 11: Providers and drives

**Goal:** move around the registry and the certificate store the same way you move around folders, and know what a thumbprint is.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Not just files

In PowerShell, `C:` isn't the only drive. **Providers** let you browse other kinds of data as if they were folders:

```powershell
Get-PSProvider    # the kinds of data PowerShell can browse
Get-PSDrive       # the drives you can use right now
```

| Drive | What's in it |
| --- | --- |
| `C:` | Files and folders |
| `HKLM:` and `HKCU:` | The registry (local machine, current user) |
| `Cert:` | Certificates |
| `Env:` | Environment variables |

The same commands work on all of them:

```powershell
Set-Location HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion
Get-ItemProperty -Path . -Name ProductName, CurrentBuild
Get-ChildItem Env:
Set-Location C:\
```

`Get-ChildItem` lists what's inside, `Get-Item` gets one item, and `Get-ItemProperty` reads registry values.

!!! warning "Security"
    The registry controls how Windows behaves. Reading it is safe. Changing it is not something to do casually. Today's lab only reads.

### The certificate store

`Cert:\LocalMachine\My` is the **Personal** store for the computer. This is where server certificates for HTTPS usually live.

```powershell
Get-ChildItem -Path Cert:\LocalMachine\My
```

### What's a thumbprint?

Every certificate has a **thumbprint**: a 40-character code (hexadecimal, so 0 to 9 and A to F) calculated from the certificate itself. It uniquely identifies that certificate, like a fingerprint. Example of the format (not a real one):

```text
1234567890ABCDEF1234567890ABCDEF12345678
```

Software uses thumbprints to say "use *this* certificate". IIS bindings point to a certificate by thumbprint, and some applications store the thumbprint in their own config files. When a certificate is renewed, the new one has a **new** thumbprint, and everything that pointed to the old one has to be updated.

!!! info "Automate it"
    Forty characters is a lot to copy by hand. Copying from the certificate dialog in Windows can even pick up an invisible character at the start that breaks the value. Reading the thumbprint with PowerShell and passing it straight on avoids both problems.

## Try it

```powershell
Get-PSDrive
Get-ChildItem -Path Cert:\LocalMachine\My
Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -Name ProductName
$env:COMPUTERNAME    # an environment variable, read directly
```

## Example script

```powershell
<#
    Day 11 example: certificate report for this machine.

    Lists every certificate in the computer's Personal store with:
      - who it's for (Subject)
      - when it expires (NotAfter) and how many days are left
      - whether the private key is present (needed for HTTPS)
      - its thumbprint
#>

# The store to read. LocalMachine\My = the computer's Personal store.
$store = 'Cert:\LocalMachine\My'

Get-ChildItem -Path $store |
    Select-Object -Property Subject,
        NotAfter,
        @{ Name = 'DaysLeft'; Expression = { ($_.NotAfter - (Get-Date)).Days } },
        HasPrivateKey,
        Thumbprint |
    Sort-Object -Property NotAfter

# DaysLeft subtracts today from the expiry date. The result is a
# "TimeSpan" (a length of time), and .Days gives whole days.
# A negative number means it has already expired.
```

!!! note "More than one way"
    Two ways to find certificates expiring within 60 days, both common:

    ```powershell
    Get-ChildItem Cert:\LocalMachine\My | Where-Object { $_.NotAfter -lt (Get-Date).AddDays(60) }
    Get-ChildItem Cert:\LocalMachine\My -ExpiringInDays 60
    ```

    The second uses a parameter that only exists on the `Cert:` drive. Filtering in the command itself (Day 9's "filter left") is shorter, but the first form works the same way on any drive and any kind of object.

    A third way, from the same prompt, is the older `certutil -store My`. It prints text rather than objects, but it's on every Windows machine and you'll see it in older scripts and instructions.

## Lab

1. Run `Get-PSDrive`. Which drives aren't file system drives?
2. In the registry, read `ProductName` and `CurrentBuild` from `HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion`.
3. If your lab machine has no certificates, make two test ones in an **elevated** window. One expires in 30 days:
    ```powershell
    New-SelfSignedCertificate -DnsName 'lab-web01.lab.local' -CertStoreLocation 'Cert:\LocalMachine\My'
    New-SelfSignedCertificate -DnsName 'lab-test.lab.local'  -CertStoreLocation 'Cert:\LocalMachine\My' -NotAfter (Get-Date).AddDays(30)
    ```
4. Run the example script. Which certificate expires first?
5. Find the expiring certificate both ways from the **More than one way** box. Do they agree?

## Check yourself

1. What's a provider?

    ??? question "Answer"
        Something that lets you browse a kind of data, like the registry or certificates, with the same commands you use for folders.

2. What is a certificate thumbprint, and why does it change on renewal?

    ??? question "Answer"
        A 40-character code calculated from the certificate that uniquely identifies it. A renewed certificate is a new certificate, so its thumbprint is different.

3. Which store holds a server's HTTPS certificates?

    ??? question "Answer"
        `Cert:\LocalMachine\My`, the computer's Personal store.
