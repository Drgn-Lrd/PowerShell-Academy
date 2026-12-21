# Day 9: Secrets at scale

**Goal:** find passwords that have leaked into scripts, transcripts and logs, move them into a vault, and know what to do when a secret has already leaked.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Where secrets leak

Month 2 introduced SecretManagement for one script. With many scripts on many servers, the question changes from "how do I store this password?" to "where has this password already ended up?" The usual places:

| Place | How it gets there |
| --- | --- |
| **The script itself** | `$password = '...'` typed in "just to test" and never removed |
| **Transcripts** | a verbose message or a variable printed to the screen while transcription was on |
| **Script block logging** | event 4104 records the code's text (Day 6), so a literal password goes into the event log |
| **Error messages** | a failed command echoes its arguments, sometimes including a connection string |
| **History** | `Get-History` and the PSReadLine history file `ConsoleHost_history.txt` keep every line typed |
| **Shared folders and tickets** | a script pasted into a ticket or copied to a share for someone else |

Every one of these is readable by more people than the password was meant for, and most are kept for a long time.

### The vault

**SecretManagement** gives every script the same commands whatever vault sits behind them:

```{.powershell .no-try}
Install-Module -Name Microsoft.PowerShell.SecretManagement, Microsoft.PowerShell.SecretStore
Register-SecretVault -Name LabVault -ModuleName Microsoft.PowerShell.SecretStore -DefaultVault
```

Then:

| Command | Does |
| --- | --- |
| `Set-Secret -Name LabSvc -Secret $cred` | stores a credential, string or SecureString |
| `Get-Secret -Name LabSvc` | returns it as a PSCredential or SecureString, never as plain text unless you ask |
| `Get-SecretInfo` | lists names and types, never values |
| `Remove-Secret -Name LabSvc` | deletes it |

The SecretStore vault is per user and per machine, and encrypted. In a company you may have a central vault instead; SecretManagement has extension modules for several, so scripts stay the same.

### Keeping secrets out of output

Getting the password from a vault isn't enough if the script then prints it. Rules for scripts that handle secrets:

- **Pass the credential object, not the password.** Most cmdlets take `-Credential`. Only call `.GetNetworkCredential().Password` when something truly needs plain text, and never print the result.
- **Never put a secret in `Write-Verbose`, `Write-Host`, `Write-Output` or an error message.** Log the account name, not the password.
- **Never use `-AsPlainText` with `Get-Secret` in a script** unless the next line hands it straight to something that needs it.
- **Use `Start-Transcript` with care** in scripts that touch secrets, and check the transcript folder's permissions.

### When a secret has leaked

Finding a password in a transcript means it has leaked, even if you think nobody read it. In order:

1. **Change the password** (rotate it). This is the only step that actually fixes the leak. Do it first.
2. **Tell the security team**, with where it was found and how long it was there. They may need to check whether the account was used.
3. **Update everything that uses it**: put the new password in the vault, and change scripts to read it from there.
4. **Remove the old copies** from scripts, transcripts and shares, and record what you removed and where.

Removing the copies without changing the password does nothing for anyone who already copied it.

!!! warning "Security"
    A password found in a file is compromised. Change it before anything else, and report it. Don't quietly delete the line and move on: logs and backups keep old copies, and the security team needs to know the account may have been used.

!!! tip "Same command, different spelling"
    You'll see secrets read as `Get-Secret -Name LabSvc`, `Get-Secret LabSvc` (positional name), or `Get-Secret -Name LabSvc -Vault LabVault` when there's more than one vault. They all return the same credential.

## Try it

Somewhere in `C:\Lab` there's a script with a password in it. Search the scripts and the transcripts:

```powershell
Select-String -Path C:\Lab\Scripts\*.ps1, C:\Lab\Transcripts\*.txt -Pattern 'passw'
```

Look at the script, and at the transcript that leaked it:

```powershell
Get-Content -Path C:\Lab\Scripts\Send-NightlyReport.ps1
Get-ChildItem -Path C:\Lab\Transcripts
```

The account it uses, `LAB\svc-report`, already has a credential in the vault:

```powershell
Get-SecretInfo
$cred = Get-Secret -Name LabSvc
$cred.UserName
```

The safe version passes `$cred` straight to `-Credential`, and logs only the account name:

```powershell
Write-Verbose "Connecting to LAB-SQL01 as $($cred.UserName)" -Verbose
Invoke-Command -ComputerName LAB-SQL01 -Credential $cred -ScriptBlock { Get-ChildItem -Path D:\Reports }
```

## Example script

```powershell
<#
.SYNOPSIS
    Searches script, transcript and log files for things that look like
    passwords, keys or connection strings.

.DESCRIPTION
    Reports the file, line number and the kind of secret found. The matched
    value itself is masked, so the report is safe to attach to a ticket.
    Expect some false alarms: read each hit.

.EXAMPLE
    .\day-09-Find-LeakedSecret.ps1 -Path C:\Lab\Scripts, C:\Lab\Transcripts
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string[]]$Path
)

$patterns = [ordered]@{
    'Password in code'      = '(password|passwd|pwd)\s*=\s*[''"][^''"]+[''"]'
    'Password in output'    = '\bwith\s+\S*passw\S*|password\s*[:=]\s*\S+'
    'Plain text conversion' = 'ConvertTo-SecureString\s+.*-AsPlainText'
    'Connection string'     = 'Password=[^;]+;'
    'API key'               = '(api[_-]?key|token)\s*[:=]\s*[''"]?[A-Za-z0-9]{16,}'
}

$files = Get-ChildItem -Path $Path -File -Include *.ps1, *.psm1, *.txt, *.log, *.config, *.json -Recurse
foreach ($file in $files) {
    foreach ($kind in $patterns.Keys) {
        Select-String -Path $file.FullName -Pattern $patterns[$kind] -AllMatches | ForEach-Object {
            $masked = $_.Line
            foreach ($m in $_.Matches) {
                $masked = $masked.Replace($m.Value, ($m.Value.Substring(0, [Math]::Min(6, $m.Value.Length)) + '****'))
            }
            [pscustomobject]@{
                File = $file.FullName
                Line = $_.LineNumber
                Kind = $kind
                Text = $masked.Trim()
            }
        }
    }
}
```

!!! note "More than one way"
    Two genuinely different ways to keep a service account's password out of scripts:

    - **A vault**, as here: the script asks SecretManagement for the credential at run time.
    - **A group managed service account (gMSA)**: Active Directory manages the password and changes it automatically, and a scheduled task or service runs as that account with no password anywhere. Best for jobs that run on a schedule, but it needs AD setup by the domain admins.

!!! info "Automate it"
    Run the example script across your script share every week and before every review (Day 19). A secret found the week it was added has leaked to far fewer places than one found a year later.

## Lab

1. Run the first **Try it** block. Which files and lines mention a password?
2. Read `Send-NightlyReport.ps1`. List every line that leaks the password, and where each leak ends up (the file, the transcript, the event log).
3. Run the example script against `C:\Lab\Scripts` and `C:\Lab\Transcripts`. Is the masked report safe to paste into a ticket? Why does the example script report a line in itself?
4. Write the fixed script: read the credential with `Get-Secret -Name LabSvc`, pass it to `-Credential`, and log only the account name. Save it over `Send-NightlyReport.ps1` and run the example script again. What's left?
5. The transcript still holds the old password. Write down, in order, the four steps from **When a secret has leaked** as they'd apply here. Which step actually stops someone using the password?
6. On your lab VM: search your own script folders with the example script. For anything real you find, follow the four steps and tell your security team.

## Check yourself

1. Name three places a password typed into a script can end up besides the script.

    ??? question "Answer"
        Any three of: transcripts, the PowerShell event log (script block logging), error messages, command history, tickets or shared folders the script was copied to.

2. What does `Get-Secret -Name LabSvc` return for a stored credential?

    ??? question "Answer"
        A PSCredential object, with the password as a SecureString, not plain text.

3. You find a password in a transcript. What's the first thing to do?

    ??? question "Answer"
        Change the password. Removing the copies doesn't help if someone has already read it.

4. Why log `$cred.UserName` and not the password?

    ??? question "Answer"
        The account name tells someone reading the log what happened. The password tells them nothing useful and leaks it to everyone who can read the log.
