# Session 6: Secrets, modules and the gallery

**Goal:** get passwords out of scripts with SecretManagement, install and update modules the newer way with PSResourceGet, and run an internal repository your team trusts.

**Time:** about 40 minutes, including the exercise.

## Read

### The password in the script

Most teams have at least one script like this, usually written in a hurry years ago:

```{.powershell .no-try}
$user = 'LAB\svc-report'
$password = 'Not-A-Real-Passw0rd!'
$secure = ConvertTo-SecureString -String $password -AsPlainText -Force
```

Anyone who can read the file, its backups or the share it sits on has that password. It ends up in transcripts, in tickets when someone pastes the script, and in every copy of the folder. The Expert course showed `Get-Credential` and `Export-Clixml` for credentials stored by one user on one machine. SecretManagement is the general answer.

### SecretManagement

Two modules from Microsoft, which work in Windows PowerShell 5.1 and PowerShell 7:

- **Microsoft.PowerShell.SecretManagement:** one set of commands (`Get-Secret`, `Set-Secret`, `Get-SecretInfo`, `Remove-Secret`) that works with any **vault**.
- **A vault extension:** where the secrets really live. **Microsoft.PowerShell.SecretStore** is a local, encrypted vault for one user. Other extensions talk to enterprise vaults, so the same script can read a secret from whatever your organization runs.

```{.powershell .no-try}
# One-time setup, as the account that will run the script
Install-PSResource -Name Microsoft.PowerShell.SecretManagement, Microsoft.PowerShell.SecretStore
Register-SecretVault -Name TeamLocal -ModuleName Microsoft.PowerShell.SecretStore -DefaultVault
Set-Secret -Name svc-report -Secret (Get-Credential -UserName 'LAB\svc-report')

# In the script, no password anywhere
$cred = Get-Secret -Name svc-report
Invoke-Command -ComputerName LAB-SQL01 -Credential $cred -ScriptBlock { Get-ChildItem -Path D:\Reports }
```

The script now holds a **name**, not a password. Rotating the password means updating the vault, not editing and redeploying every script.

Two things to know:

- **SecretStore belongs to one user on one machine.** A scheduled task running as a service account needs the vault set up as that account. SecretStore asks for its own password by default; turning that off for unattended use (`Set-SecretStoreConfiguration -Authentication None`) means anyone who can run as that account can read the secrets, so it's a decision for your security team.
- **Better still is no password at all.** A group managed service account (gMSA) for the scheduled task, or Kerberos with the right group membership, removes the secret entirely. Use a vault for the secrets you genuinely can't avoid.

### PSResourceGet: the newer way to install modules

Windows PowerShell 5.1 installs modules with **PowerShellGet** (`Find-Module`, `Install-Module`, `Update-Module`). PowerShell 7.4 and later include its successor, **Microsoft.PowerShell.PSResourceGet**, which also installs on 5.1:

| Job | PowerShellGet (old) | PSResourceGet (new) |
| --- | --- | --- |
| Search | `Find-Module` | `Find-PSResource` |
| Install | `Install-Module` | `Install-PSResource` |
| Update | `Update-Module` | `Update-PSResource` |
| What's installed | `Get-InstalledModule` | `Get-InstalledPSResource` |
| Download without installing | `Save-Module` | `Save-PSResource` |
| Repositories | `Register-PSRepository` | `Register-PSResourceRepository` |

It's faster, doesn't need the old NuGet provider prompt, and installs for the current user by default.

### An internal repository

On a managed network, servers usually can't, and shouldn't, reach the public PowerShell Gallery. The usual pattern:

1. Someone approved downloads a module with `Save-PSResource`, has it scanned and reviewed, and records the version.
2. It goes into an **internal repository**: as simple as a file share, or a package server your organization runs.
3. Everyone installs from there, and the repository is marked trusted:

```{.powershell .no-try}
Register-PSResourceRepository -Name TeamRepo -Uri '\\LAB-FS01\PSRepo' -Trusted
Find-PSResource -Name LabTools -Repository TeamRepo
Install-PSResource -Name LabTools -Repository TeamRepo -Version 1.2.0
```

Your own modules can go there too, with `Publish-PSResource -Path .\LabTools -Repository TeamRepo`. Sign them first (`Set-AuthenticodeSignature` on the `.psm1` and `.psd1`, as in the Expert course), so anyone installing can check they came from your team unchanged.

!!! example "Three ways"
    Getting a password into a script that runs unattended, from worst to best:

    - **Typed into the script:** readable by anyone who can read the file. Never.
    - **From a vault with SecretManagement:** `Get-Secret -Name svc-report`. The script holds a name; the vault holds the secret.
    - **No password at all:** a group managed service account or Kerberos with the right rights, so there's nothing to steal.

!!! abstract "Ticket it"
    Removing a stored password is a change: which script and which servers it runs on, by name, where the secret moved to, who can read that vault, and that the old password was changed afterwards. A password that sat in a file has to be treated as known.

!!! warning "Security"
    Install modules only from your approved repository, at approved versions, after whatever scan or review your organization requires. Never mark the public gallery as trusted on a server. Vault access is access to every secret in it: give it to the account that needs it and no one else, and record who has it.

## Try it

First, find the problem. Search every script in the lab for passwords typed in as text:

```powershell
Select-String -Path C:\Lab\Scripts\*.ps1, C:\Lab\PS7\Scripts\*.ps1 -Pattern '(password|secret|token|apikey)\s*=\s*[''"]' |
    Select-Object -Property Filename, LineNumber, Line
```

One script has a password in it. See what the script does with it:

```powershell
Get-Content -Path C:\Lab\Scripts\Send-NightlyReport.ps1
```

It even writes the password into the verbose output, so it ends up in any transcript. Now look at where modules come from on this machine, and whether the team's scripts are signed:

```powershell
Get-PSRepository
foreach ($file in Get-ChildItem -Path C:\Lab\PS7\Scripts -Filter *.ps1) {
    Get-AuthenticodeSignature -FilePath $file.FullName | Select-Object -Property Status, Path
}
```

Only the public gallery is registered, and it's untrusted, which is what you want until an internal repository exists. None of the scripts are signed yet.

## Exercise

On your lab VM:

1. Run the password search from Try it against your own team's script folders (a copy, if you're not sure). Count what you find, without opening the secrets in a ticket or a chat.
2. Install SecretManagement and SecretStore from your approved source, register a vault, and store a lab credential with `Set-Secret`.
3. Rewrite a copy of `Send-NightlyReport.ps1` to use `Get-Secret`, and remove the line that writes the password to verbose output.
4. Make a file share repository on a lab server, `Save-PSResource` a module into it, register it with `-Trusted`, and install from it.
5. Sign a small module of your own and publish it to that repository with `Publish-PSResource`.
6. Write the ticket for removing one stored password, with everything in the Ticket it box.

## Check yourself

1. What does a script hold instead of a password when it uses SecretManagement?

    ??? question "Answer"
        The secret's name. The vault holds the secret itself, so rotating it doesn't mean editing the script.

2. Why isn't a SecretStore vault set up by you any use to a scheduled task running as a service account?

    ??? question "Answer"
        SecretStore belongs to one user on one machine. The vault has to be set up as the account that runs the task.

3. What's better than storing a password in a vault?

    ??? question "Answer"
        Not needing one: a group managed service account or Kerberos with the right rights.

4. Which command replaces `Install-Module` in PSResourceGet?

    ??? question "Answer"
        Install-PSResource.

5. After you take a password out of a script, what else has to happen?

    ??? question "Answer"
        Change the password. Anyone who read the file, a backup or a copy may know it.
