# Day 5: Script signing

**Goal:** sign a script with a code signing certificate, check a signature, and know exactly what a signature does and doesn't prove.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### What a signature is

A **digital signature** on a script is a block of text at the end of the `.ps1` file. It holds two things:

1. a **hash** of the script's contents at the moment it was signed, and
2. the **certificate** of whoever signed it, which says who that is and who vouches for them.

When PowerShell checks the signature, it hashes the script again and compares. If even one character has changed since signing, the hashes don't match and the signature is no longer valid.

### What it proves, and what it doesn't

A valid signature proves:

- **who signed it**: the holder of that certificate's private key, and
- **that it hasn't changed** since they signed it.

It does **not** prove:

- that the script is **safe** or correct. A signed script can still delete the wrong folder.
- that the signer **read** it. Signing is a step in your review process, not a replacement for one.

That's why signing belongs at the end of review: someone reads the script, tests it, and *then* it's signed, so anyone can check that what runs is exactly what was reviewed.

### Execution policy: AllSigned

The execution policy (Month 1, Day 2) decides which scripts PowerShell will run:

| Policy | Runs |
| --- | --- |
| `Restricted` | no scripts at all |
| `RemoteSigned` | local scripts; downloaded ones only if signed |
| `AllSigned` | only signed scripts, and asks the first time it meets a new signer |

On servers where only reviewed code should run, `AllSigned` plus a signing step makes "reviewed" something PowerShell checks for you. Execution policy isn't a security boundary on its own (anyone can paste the code into the console), but it stops a changed or unreviewed file from being run by accident.

### Getting a code signing certificate

A code signing certificate has **Code Signing** in its Enhanced Key Usage list. In a company, it comes from the internal certificate authority. It lives in your personal certificate store:

```powershell
Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert
```

The private key is what signs, so treat it like a password: it shouldn't leave your machine, and it should be protected with a PIN or kept on a smart card where your organization supports that.

### Signing and checking

```powershell
$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert
Set-AuthenticodeSignature -FilePath C:\Lab\Scripts\Where-AmI.ps1 -Certificate $cert
Get-AuthenticodeSignature -FilePath C:\Lab\Scripts\Where-AmI.ps1
```

The `Status` you'll see:

| Status | Means |
| --- | --- |
| `Valid` | signed, unchanged since, and the certificate is trusted |
| `NotSigned` | no signature block at all |
| `HashMismatch` | signed, but the file has changed since |
| `NotTrusted` | the signer's certificate isn't trusted on this machine |

### Timestamping

Certificates expire. Without a **timestamp**, a signature stops being valid when the certificate does, and every signed script needs signing again. Add `-TimestampServer` with your CA's timestamp address and the signature records when it was made: it stays valid as long as the certificate was valid at that time.

```{.powershell .no-try}
Set-AuthenticodeSignature -FilePath .\Deploy.ps1 -Certificate $cert -TimestampServer 'http://timestamp.example.internal'
```

!!! warning "Security"
    A valid signature means "unchanged since signed by this person", not "safe to run". Read what a signed script does before you run it, especially one that came from outside your team. And never sign a script you haven't reviewed, because your signature is how other people decide to trust it.

!!! tip "Same command, different spelling"
    You'll see the certificate picked several ways: `(Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert)[0]`, `Get-ChildItem cert:\currentuser\my -codesign` (an abbreviated parameter), or by thumbprint with `Get-Item Cert:\CurrentUser\My\<thumbprint>`. They all end up with one certificate object in `$cert`.

## Try it

The practice console has a made-up code signing certificate in `Cert:\CurrentUser\My`, so you can sign and check scripts here.

```powershell
$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert
$cert | Select-Object -Property Subject, Thumbprint, EnhancedKeyUsageList
Get-AuthenticodeSignature -FilePath C:\Lab\Scripts\Where-AmI.ps1
Set-AuthenticodeSignature -FilePath C:\Lab\Scripts\Where-AmI.ps1 -Certificate $cert
Get-Content -Path C:\Lab\Scripts\Where-AmI.ps1
```

Now change one character and check again:

```powershell
(Get-Content -Path C:\Lab\Scripts\Where-AmI.ps1) -replace 'Machine', 'Machinf' | Set-Content -Path C:\Lab\Scripts\Where-AmI.ps1
(Get-AuthenticodeSignature -FilePath C:\Lab\Scripts\Where-AmI.ps1).Status
```

A server certificate isn't suitable for code signing:

```powershell
$webCert = Get-ChildItem -Path Cert:\LocalMachine\My | Select-Object -First 1
Set-AuthenticodeSignature -FilePath C:\Lab\Scripts\Where-AmI.ps1 -Certificate $webCert
```

## Example script

```powershell
<#
.SYNOPSIS
    Signs every .ps1 file in a folder, after showing which are already
    signed and which have changed since they were signed.

.DESCRIPTION
    Meant for the last step of review: run it with -WhatIf to see the list,
    then without to sign. Only unsigned or changed scripts are signed again.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
    [ValidateScript({ Test-Path -Path $_ -PathType Container })]
    [string]$Path = 'C:\Lab\Scripts'
)

$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert | Select-Object -First 1
if (-not $cert) { throw 'No code signing certificate in Cert:\CurrentUser\My. Ask for one before signing.' }
Write-Verbose "Signing with $($cert.Subject), thumbprint $($cert.Thumbprint)"

foreach ($file in Get-ChildItem -Path $Path -Filter *.ps1) {
    $sig = Get-AuthenticodeSignature -FilePath $file.FullName
    if ($sig.Status -eq 'Valid') {
        Write-Verbose "$($file.Name): already signed and unchanged"
        continue
    }
    if ($PSCmdlet.ShouldProcess($file.FullName, "Sign (status now: $($sig.Status))")) {
        $result = Set-AuthenticodeSignature -FilePath $file.FullName -Certificate $cert
        [pscustomobject]@{ Script = $file.Name; Before = $sig.Status; After = $result.Status }
    }
}
```

!!! note "More than one way"
    Two genuinely different ways to know a script hasn't changed:

    - **A signature**, as here. Travels with the file and is checked by PowerShell itself under `AllSigned`.
    - **A recorded hash** (`Get-FileHash`, Month 1) stored in the change ticket. Simple and needs no certificate, but someone has to compare it by hand.

!!! info "Automate it"
    A signing script with `-WhatIf` makes signing part of the release step: review, test, run the signing script, attach its output to the ticket.

## Lab

1. Run the first **Try it** block. What `Status` did the script have before you signed it, and after?
2. Look at the end of the signed file. Which lines are the signature block?
3. Change one character and check the status again. Then sign it again: does it go back to `Valid`?
4. Try signing with the web server certificate. Why is it refused?
5. Run the example script (`C:\Lab\Scripts\day-05-Sign-Scripts.ps1 -WhatIf -Verbose`), then without `-WhatIf`. Run it once more: what does it do the second time?
6. On your lab VM, if your lab has a code signing certificate: sign your Month 2 module, set the execution policy to `AllSigned` in a test window (`Set-ExecutionPolicy AllSigned -Scope Process`), and run it. Then change one character and run it again.

## Check yourself

1. What two things does a valid signature prove?

    ??? question "Answer"
        Who signed it (the holder of the certificate's private key), and that it hasn't changed since they signed it.

2. Does a valid signature mean a script is safe to run?

    ??? question "Answer"
        No. It means unchanged since signed. The script can still be wrong or harmful, so it still needs reading.

3. What does `HashMismatch` mean?

    ??? question "Answer"
        The script was signed, but its contents have changed since, so the signature no longer matches.

4. Why add a timestamp when you sign?

    ??? question "Answer"
        So the signature stays valid after the signing certificate expires, as long as the certificate was valid when the script was signed.
