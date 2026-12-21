# Day 14: Credentials done right

**Goal:** pass credentials to commands without ever writing a password in a script, a log or a transcript, using `Get-Credential` and the SecretManagement module.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The problem

Sooner or later a script needs to run something as another account, or call an API that needs a key. The quick way is to type the password into the script. That password then lives in the file, in every copy and backup of it, in source control, and in any transcript of the window that ran it. Anyone who can read any of those can use the account.

The rule: **a password never appears as plain text in a script, a log, a transcript or a command line.**

### PSCredential: a name and a protected password

A `PSCredential` object holds a user name and a password kept as a `SecureString`, which is encrypted in memory and doesn't print:

```powershell
$cred = Get-Credential -UserName 'LAB\svc-report'
$cred
$cred.UserName
$cred.Password
```

`Get-Credential` opens a window for the password. (The practice console pretends you typed one.) Commands that run as another account take the object with `-Credential`:

```powershell
Invoke-Command -ComputerName LAB-WEB01 -Credential $cred -ScriptBlock { $env:COMPUTERNAME }
```

### Asking every time doesn't work unattended

`Get-Credential` is fine when you're there to type. A scheduled script (Day 16) has nobody to type, so it needs the secret stored somewhere safe. That's what the **SecretManagement** module is for.

### SecretManagement and SecretStore

Two modules from the PowerShell Gallery work together:

- **Microsoft.PowerShell.SecretManagement** gives you the same commands whatever the storage: `Get-Secret`, `Set-Secret`, `Get-SecretInfo`.
- **Microsoft.PowerShell.SecretStore** is one place to keep them: an encrypted vault in the user's profile, only readable by that user on that computer.

Setting it up is a one-time job on your lab VM:

```{.powershell .no-try}
Install-Module -Name Microsoft.PowerShell.SecretManagement, Microsoft.PowerShell.SecretStore -Scope CurrentUser
Register-SecretVault -Name LabVault -ModuleName Microsoft.PowerShell.SecretStore -DefaultVault
```

The practice console already has a vault called `LabVault` with two secrets in it:

```powershell
Get-SecretVault
Get-SecretInfo
```

`Get-SecretInfo` shows names and types, **never** the values. Reading one gives you a `SecureString` or a `PSCredential`, ready to pass to a command:

```powershell
$svc = Get-Secret -Name LabSvc
$svc.UserName
Invoke-Command -ComputerName LAB-SQL01 -Credential $svc -ScriptBlock { $env:COMPUTERNAME }
```

Saving one is `Set-Secret`. Give it a credential object, so the password is never typed on the command line:

```powershell
Set-Secret -Name LabBackup -Secret (Get-Credential -UserName 'LAB\svc-backup')
Get-SecretInfo
```

### When you really need the text

Some things, like an API key in a web request header (Day 18), need the actual text. `Get-Secret -AsPlainText` gives it. Get it at the last moment, put it straight into the call, and never print it, log it or keep it in a variable longer than you need.

!!! warning "Security"
    Things that leak passwords without anyone meaning to:

    - `Write-Host "Using password $pw"` or any line that prints it: it lands in transcripts and logs.
    - `$cred.GetNetworkCredential().Password` shows the plain text. It has rare uses; printing it isn't one.
    - `ConvertTo-SecureString 'P@ss' -AsPlainText -Force` in a script: the password is still in the file, just with extra steps.
    - Passing a password as a command-line argument (`-Password Hunter2`): it's saved in your history and visible to other processes.

!!! tip "Same command, different spelling"
    Old scripts store a password with `ConvertFrom-SecureString` into a text file and read it back with `ConvertTo-SecureString`. That file only works for the same user on the same computer, and it's a pattern to replace with SecretManagement when you meet it.

## Try it

```powershell
$cred = Get-Credential -UserName 'LAB\svc-report'
$cred
$cred.Password
```

```powershell
Get-SecretVault
Get-SecretInfo
```

```powershell
$svc = Get-Secret -Name LabSvc
$svc.UserName
Invoke-Command -ComputerName LAB-SQL01 -Credential $svc -ScriptBlock { "Running on $env:COMPUTERNAME" }
```

```powershell
$key = Get-Secret -Name LabApiKey
$key
$key.Length
```

```powershell
Set-Secret -Name LabBackup -Secret (Get-Credential -UserName 'LAB\svc-backup')
Get-SecretInfo | Select-Object -Property Name, Type
```

## Example script

```powershell
<#
    Day 14 example: a remote report that runs as a service account,
    with no password anywhere in the script.

    The credential comes from the SecretManagement vault. If it's missing,
    the script stops with a message saying how to add it, instead of asking
    for a password (which would hang a scheduled run).
#>
[CmdletBinding()]
param(
    [string]$SecretName = 'LabSvc',
    [string]$ServerFile = 'C:\Lab\servers.txt'
)

# Get the credential from the vault. -ErrorAction Stop so a missing secret is caught.
try {
    $cred = Get-Secret -Name $SecretName -ErrorAction Stop
}
catch {
    throw "The secret '$SecretName' isn't in the vault. Add it once with: Set-Secret -Name $SecretName -Secret (Get-Credential)"
}
Write-Verbose "Running as $($cred.UserName)"     # the user name is fine to log; the password never is

$servers = Get-Content -Path $ServerFile | Where-Object { $_.Trim() }

foreach ($server in $servers) {
    try {
        $info = Invoke-Command -ComputerName $server -Credential $cred -ErrorAction Stop -ScriptBlock {
            [pscustomobject]@{ Spooler = (Get-Service -Name Spooler).Status; W32Time = (Get-Service -Name W32Time).Status }
        }
        [pscustomobject]@{ Server = $server; Result = 'OK'; Spooler = $info.Spooler; W32Time = $info.W32Time }
    }
    catch {
        [pscustomobject]@{ Server = $server; Result = 'Not reached'; Spooler = ''; W32Time = '' }
    }
}
```

!!! note "More than one way"
    Where an unattended script's credentials can come from, best first:

    - **No password at all**: run the scheduled task as a group managed service account (gMSA, Day 16), whose password Windows looks after. Nothing to store.
    - **SecretManagement**, as here: one set of commands, and the vault can be SecretStore, or a company vault like Azure Key Vault or a password manager through its extension.
    - **An encrypted file** from `ConvertFrom-SecureString`: works, but only for one user on one computer, and easy to get wrong. Replace it when you can.

!!! info "Automate it"
    A script that can't find its secret should fail loudly with the fix in the message, as the example does. Never let an unattended script fall back to `Get-Credential`: it waits forever for someone to type, and the scheduled task just hangs.

## Lab

1. Run the `Get-Credential` block. What does PowerShell show for the password, and why?
2. List the vaults and the secrets in `LabVault`. Can you see any secret's value?
3. Read `LabSvc` and use it with `Invoke-Command` against LAB-SQL01.
4. Open `C:\Lab\Scripts\day-14-Old-Report.ps1` (a script with a password typed into it). Find the password line, then rewrite the script to use `Get-Secret -Name LabSvc` instead.
5. Run the example script (`C:\Lab\Scripts\day-14-Get-ServiceReport.ps1`) with `-Verbose`. Then run it with `-SecretName Missing` and read the error.
6. On your lab VM: install SecretManagement and SecretStore, register a vault, and store a credential in it.

## Check yourself

1. Name three places a password typed into a script ends up.

    ??? question "Answer"
        Any three of: the script file, its copies and backups, source control, transcripts of the window that ran it, and the console history if it was typed on the command line.

2. What does `Get-SecretInfo` show, and what doesn't it show?

    ??? question "Answer"
        It shows each secret's name and type. It never shows the values.

3. Why shouldn't an unattended script fall back to `Get-Credential`?

    ??? question "Answer"
        Nobody is there to type, so it waits forever and the scheduled run hangs instead of failing with a clear message.

4. When is `Get-Secret -AsPlainText` the right thing to use?

    ??? question "Answer"
        Only when a command needs the actual text, like an API key in a request header. Get it at the last moment, pass it straight in, and never print or log it.
