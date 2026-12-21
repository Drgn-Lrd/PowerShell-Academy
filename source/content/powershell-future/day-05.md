# Session 5: Remoting over SSH and cross-platform

**Goal:** know the two ways PowerShell 7 does remoting, reach PowerShell 7 on a server over WinRM or SSH, and write scripts that don't break on a machine that isn't Windows.

**Time:** about 40 minutes, including the exercise.

## Read

### Two ways to connect

| | WinRM | SSH |
| --- | --- | --- |
| Works in | 5.1 and 7 | 7 only |
| Parameter | `-ComputerName` | `-HostName` (and `-UserName`) |
| Port | 5985 (HTTP), 5986 (HTTPS) | 22 |
| Sign-in | Kerberos (domain), certificates | SSH keys or password |
| Targets | Windows | Windows, Linux, macOS |
| Server side | WinRM service, on by default on Windows Server | OpenSSH server, which you install and configure |

On a Windows domain, WinRM is still the normal choice: it's on already, uses Kerberos, and is what your logging and STIGs expect. SSH matters for machines outside the domain, Linux and network appliances, and places where WinRM isn't allowed.

### WinRM into PowerShell 7

`Enter-PSSession -ComputerName LAB-WEB01` from PowerShell 7 still lands in **Windows PowerShell 5.1** on the server, because the default endpoint is 5.1's. To get PowerShell 7 on the other end:

1. On the server, run `Enable-PSRemoting` **from PowerShell 7** (or tick the option in the MSI). That registers an endpoint named for the version, like `PowerShell.7`.
2. Connect to that endpoint by name:

```{.powershell .no-try}
Enter-PSSession -ComputerName LAB-WEB01 -ConfigurationName PowerShell.7
Invoke-Command -ComputerName LAB-WEB01 -ConfigurationName PowerShell.7 -ScriptBlock { $PSVersionTable.PSVersion }
```

`Get-PSSessionConfiguration` on the server lists the endpoints.

### SSH remoting

On the server (Windows Server 2019 and later):

1. Install the OpenSSH server, an optional Windows feature (`Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0`), and start the `sshd` service.
2. Tell SSH how to start PowerShell: in `C:\ProgramData\ssh\sshd_config`, add a subsystem line pointing at `pwsh.exe` with `-sshs` (the PowerShell documentation gives the exact line for your version), then restart `sshd`.
3. Set up key sign-in: `ssh-keygen` on your machine, and your public key on the server (for administrators, in `C:\ProgramData\ssh\administrators_authorized_keys`, with permissions locked down).

Then from PowerShell 7:

```{.powershell .no-try}
Enter-PSSession -HostName lab-web01.lab.local -UserName Test
$s = New-PSSession -HostName lab-web01.lab.local, lab-linux01.lab.local -UserName Test
Invoke-Command -Session $s -ScriptBlock { $PSVersionTable.OS }
```

Everything you learned about sessions still applies: `Invoke-Command`, `Copy-Item -ToSession`, `Remove-PSSession`.

### Cross-platform scripts

PowerShell 7 runs on Linux and macOS, and a script that's fine on Windows can break there:

- **Paths:** use `Join-Path` and `[System.IO.Path]` rather than gluing strings with `\`. Linux uses `/` (PowerShell accepts `/` on Windows too).
- **Case:** Linux file names are case-sensitive: `Report.csv` and `report.csv` are different files.
- **Line endings:** Windows uses CRLF, Linux LF. Most tools cope; some don't, so set your editor deliberately for files that go to Linux.
- **Aliases:** `ls`, `cat`, `cp`, `rm` and `ps` aren't PowerShell aliases on Linux. They run the Linux programs, which take different options and return text, not objects. Another reason to write full cmdlet names in scripts.
- **Windows-only commands:** services, the registry, CIM, event logs and IIS don't exist on Linux. Check before you use them:

```{.powershell .no-try}
if ($IsWindows) { Get-Service -Name W3SVC }
elseif ($IsLinux) { systemctl status nginx }
```

`$IsWindows`, `$IsLinux` and `$IsMacOS` exist only in PowerShell 7; in 5.1 they're `$null`.

!!! example "Three ways"
    Running a command on a remote server from PowerShell 7:

    - **WinRM, default endpoint:** `Invoke-Command -ComputerName`: Windows PowerShell 5.1 on the server, works from 5.1 too.
    - **WinRM, PowerShell 7 endpoint:** `Invoke-Command -ComputerName ... -ConfigurationName PowerShell.7`: PowerShell 7 on the server.
    - **SSH:** `Invoke-Command -HostName ... -UserName ...`: PowerShell 7 on the server, works for non-Windows machines.

!!! abstract "Ticket it"
    Opening a new way into a server is a change: the server by name, the service and port opened (sshd on 22, or a new remoting endpoint), who can sign in and how, the firewall rule, and who approved it.

!!! warning "Security"
    Don't install the SSH server or add endpoints on servers without approval. Each one is a new way in that needs its STIG settings, firewall scope, logging and key management. Protect private keys like passwords: on your machine only, with a passphrase, never in a script, a share or a ticket.

## Try it

The lab console is 5.1 and uses WinRM, so here's the WinRM side. What runs at the other end of a normal session, and which remoting ports answer?

```powershell
Invoke-Command -ComputerName LAB-WEB01 -ScriptBlock { $PSVersionTable.PSVersion.ToString() }
Test-NetConnection -ComputerName LAB-WEB01 -Port 5985 | Select-Object -Property ComputerName, RemotePort, TcpTestSucceeded
Test-NetConnection -ComputerName LAB-WEB01 -Port 22 | Select-Object -Property ComputerName, RemotePort, TcpTestSucceeded
```

Port 5985 answers and 22 doesn't: WinRM is on, SSH isn't installed. Building paths the cross-platform way, in either version:

```powershell
Join-Path -Path C:\Lab -ChildPath Notes
[System.IO.Path]::Combine('C:\Lab', 'Notes', 'status.csv')
```

## Exercise

On your lab VM (and a second lab machine if you have one):

1. From PowerShell 7, run `Invoke-Command -ComputerName <lab server> -ScriptBlock { $PSVersionTable.PSVersion }`. Which version answers?
2. On the server, run `Enable-PSRemoting` from PowerShell 7, then `Get-PSSessionConfiguration`. Connect with `-ConfigurationName` and check the version again.
3. If your lab allows it: install the OpenSSH server, add the PowerShell subsystem line from the documentation, set up a key, and connect with `Enter-PSSession -HostName`.
4. Take one of your scripts and list what would break on Linux: paths, aliases, Windows-only commands.
5. Write the change request for turning on SSH remoting on one server, with everything in the Ticket it box.

## Check yourself

1. Which parameter makes `Invoke-Command` use SSH instead of WinRM?

    ??? question "Answer"
        -HostName (with -UserName), instead of -ComputerName.

2. You connect from PowerShell 7 with `Enter-PSSession -ComputerName`. Which PowerShell runs on the server?

    ??? question "Answer"
        Windows PowerShell 5.1, unless you connect to a PowerShell 7 endpoint with -ConfigurationName.

3. Why can `ls -l` behave differently on Linux?

    ??? question "Answer"
        On Linux ls isn't a PowerShell alias, so it runs the Linux program, which returns text, not objects.

4. What should you use instead of joining paths with `\`?

    ??? question "Answer"
        Join-Path or [System.IO.Path]::Combine, which use the right separator.
