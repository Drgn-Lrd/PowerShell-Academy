# Day 19: Working with remote computers

**Goal:** run commands on other servers from your own window, and report exactly which servers answered and which didn't.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### PowerShell remoting

PowerShell talks to other Windows machines through **WinRM** (Windows Remote Management). On Windows Server 2022 it's turned on by default for domain and private networks. Test it:

```powershell
Test-WSMan -ComputerName LAB-WEB02
```

A reply with version details means remoting works. An error means it doesn't (yet), or the name is wrong, or a firewall is in the way.

If it's off on a lab server, an administrator can turn it on there with `Enable-PSRemoting`. On real servers, that's a change for whoever owns server configuration, through your normal change process.

### Three ways to work remotely

**1. One machine, interactively: `Enter-PSSession`**

```powershell
Enter-PSSession -ComputerName LAB-WEB02
[LAB-WEB02]: PS C:\> Get-Service -Name W3SVC
[LAB-WEB02]: PS C:\> Exit-PSSession
```

The prompt shows which machine you're on. It's like Remote Desktop for the command line.

**2. Many machines at once: `Invoke-Command`**

```powershell
Invoke-Command -ComputerName LAB-WEB01, LAB-WEB02 -ScriptBlock {
    Get-Service -Name W3SVC
}
```

The script block runs **on each server**, at the same time (up to 32 at once by default). Every result comes back with a `PSComputerName` property saying where it came from.

**3. Reusable connections: `New-PSSession`**

```powershell
$sessions = New-PSSession -ComputerName LAB-WEB01, LAB-WEB02
Invoke-Command -Session $sessions -ScriptBlock { Get-Date }
Invoke-Command -Session $sessions -ScriptBlock { $env:COMPUTERNAME }
Remove-PSSession -Session $sessions
```

Connecting takes time. Sessions let you connect once and run several commands. Always clean up with `Remove-PSSession`.

### Variables don't travel by themselves

The script block runs on the other machine, where your local variables don't exist. Use `$using:` to send a value along:

```powershell
$name = 'W3SVC'
Invoke-Command -ComputerName LAB-WEB02 -ScriptBlock { Get-Service -Name $using:name }
```

### Who answered?

When a server can't be reached, `Invoke-Command` shows a red error and carries on with the rest. For a report, compare the names that answered with the full list:

```powershell
$answered = $results.PSComputerName | Sort-Object -Unique
$missing  = $servers | Where-Object { $_ -notin $answered }
```

!!! info "Automate it"
    Results only contain servers that answered, so a dead server quietly vanishes from the output. Always compare against the full list. The `$missing` list is what tells you the job isn't finished.

!!! warning "Security"
    Inside a domain, remoting uses Kerberos, which proves who both sides are and encrypts the traffic. Don't add servers to `TrustedHosts`, especially not `*`, to get around a connection problem. That weakens how your machine checks who it's talking to. Fix the cause (name, DNS, firewall, rights) instead.

## Try it

```powershell
Test-WSMan -ComputerName $env:COMPUTERNAME
Invoke-Command -ComputerName $env:COMPUTERNAME -ScriptBlock { Get-Date; $env:COMPUTERNAME }
```

Remoting to your own machine needs an elevated window by default. It's a handy way to practice if you only have one lab server.

## Example script

```powershell
<#
    Day 19 example: run one read-only check on every server in the list,
    and report exactly which servers answered.

    The check: OS name and last boot time.
#>

# --- The exact names to check -------------------------------------------
$servers = Get-Content -Path 'C:\Lab\servers.txt' |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -ne '' }

# --- Run the check everywhere at once ------------------------------------
# -ErrorAction SilentlyContinue: don't fill the screen with red for dead servers.
# -ErrorVariable remoteErrors: keep those errors so we can report them.
$results = Invoke-Command -ComputerName $servers -ErrorAction SilentlyContinue -ErrorVariable remoteErrors -ScriptBlock {
    # Everything in here runs ON the remote server.
    $os = Get-CimInstance -ClassName Win32_OperatingSystem
    [PSCustomObject]@{
        OS       = $os.Caption
        LastBoot = $os.LastBootUpTime
    }
}

# --- Who answered, and who didn't? --------------------------------------
$answered = $results.PSComputerName | Sort-Object -Unique
$missing  = $servers | Where-Object { $_ -notin $answered }

# --- Report ---------------------------------------------------------------
$results | Select-Object PSComputerName, OS, LastBoot | Sort-Object PSComputerName | Format-Table -AutoSize

Write-Output "Answered: $($answered.Count) of $($servers.Count)"
if ($missing) {
    Write-Warning ("Did not answer: " + ($missing -join ', '))
}
```

## Lab

1. Run `Test-WSMan` against each name in your server list. Which ones work?
2. Use `Enter-PSSession` to connect to one lab server, run `hostname` and `Get-Service W3SVC`, then `Exit-PSSession`.
3. Run the example script. `LAB-FAKE99` should appear under "Did not answer".
4. Change the script block to also return how many services are stopped on each server.
5. Use `$using:` to pass a service name into the script block instead of writing it inside.
6. Look at `$remoteErrors[0]`. Can you find the reason the fake server failed?

## Check yourself

1. What's the difference between `Enter-PSSession` and `Invoke-Command`?

    ??? question "Answer"
        `Enter-PSSession` gives you an interactive prompt on one machine. `Invoke-Command` runs a script block on many machines at once and brings results back.

2. Why doesn't a local variable work inside a remote script block, and how do you fix it?

    ??? question "Answer"
        The block runs on the other machine, where your variable doesn't exist. Use `$using:variableName`.

3. How do you find which servers didn't answer?

    ??? question "Answer"
        Compare the full server list with the `PSComputerName` values that came back.
