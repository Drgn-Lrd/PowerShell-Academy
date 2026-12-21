# Day 1: Three ways, and why tickets matter

**Goal:** know the three ways to do an admin job and when each fits, use the everyday toolbox commands, and see why a good ticket saves more time than it costs.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### Three ways to do almost anything

Nearly every admin job on Windows Server can be done three ways:

1. **The click way.** A console or GUI: Server Manager, IIS Manager, Services, SQL Server Management Studio. Easy to learn, easy to see, and fine for one server once.
2. **The command way.** One command or a short script on one server. Repeatable, exact, and it leaves a record of what you typed.
3. **The at-scale way.** The same command run against a list of servers by exact name, with the results collected in one place. The only sane way to do the same thing on many servers, and the only way to *know* it was done on each.

None of them is always right. Checking one service on one server while you're on the phone? Click. Changing a setting on twenty servers? At scale, from a list. The skill is picking the right one for the job in front of you, and this course shows all three wherever the job allows.

!!! example "Three ways"
    Checking whether the Windows Time service is running:

    - **Click:** open **Services** (`services.msc`), find **Windows Time**, read the Status column.
    - **Command:** `Get-Service -Name W32Time`
    - **At scale:** `Invoke-Command -ComputerName (Get-Content servers.txt) -ScriptBlock { Get-Service -Name W32Time }`, one result per server, each tagged with its name.

### The everyday toolbox

A few commands get typed so often they're worth knowing cold. You'll use them on almost every ticket, usually in the first two minutes:

| Command | Answers | Notes |
| --- | --- | --- |
| `whoami` | Which account am I using? | `whoami /groups` lists your groups. Check it before blaming permissions. |
| `hostname` | Which server am I on? | Write it in the ticket before you change anything. |
| `ipconfig` | My address, gateway and DNS servers | `ipconfig /all` adds the DNS suffix and adapter details. |
| `ping` | Does that server answer? | Some servers block ping, so no reply doesn't always mean down. |
| `Test-NetConnection` | Does it answer, and is a port open? | `-Port 443` tests a web port, `-Port 1433` SQL, `-Port 3389` remote desktop. |
| `nslookup` / `Resolve-DnsName` | Does this name point where it should? | Many "server is down" tickets are really DNS. |

`whoami`, `hostname`, `ipconfig`, `ping` and `nslookup` are older Windows programs: their output is **text**. `Test-NetConnection` and `Resolve-DnsName` are PowerShell cmdlets: their output is **objects** you can filter and export. For a quick look, either is fine. For a script or a report, use the cmdlet.

```powershell
Test-NetConnection -ComputerName LAB-WEB01 -Port 443
Resolve-DnsName -Name LAB-SQL01
```

### Why tickets matter

A ticket is the written record of a piece of work: what was asked, what was done, on which servers, and what happened. It feels like extra work while you're busy. It pays back three ways:

- **The next person** (often you, in six months) can find how it was fixed last time, instead of working it out again.
- **Nothing is half-done without anyone knowing.** "Patched 14 of 15, LAB-SQL01 failed, see note" is a finished record. "Patched the SQL servers" isn't.
- **Changes can be traced.** When something breaks on Tuesday, the ticket for Monday's change says exactly what changed and where.

Documenting well is a little tedious now. It lowers everyone's workload over time, because the time you spend writing a good note is much less than the time someone spends rebuilding what you knew.

!!! abstract "Ticket it"
    The habit this course builds: **open the ticket before you start, add a note at every change, close it with proof.** Day 2 covers what goes in each.

!!! success "Name it"
    Write exact server names, never groups or places: "LAB-WEB01, LAB-WEB02", not "the web servers" or "the east site". Day 3 explains why this matters so much.

!!! warning "Security"
    The toolbox commands are read-only and safe to run anywhere. Still check `whoami` before you change anything: running a change as the wrong account is a common way to make a mess, and running everything as an administrator "to be safe" is the opposite of safe.

## Try it

```powershell
whoami
hostname
ipconfig
ping LAB-WEB01 -n 2
ping LAB-FAKE99
```

```powershell
Test-NetConnection -ComputerName LAB-WEB01 -Port 443
Test-NetConnection -ComputerName LAB-SQL01 -Port 1433 -InformationLevel Quiet
Resolve-DnsName -Name LAB-SQL01
nslookup LAB-WEB02
```

Notice the difference: `ping` and `nslookup` print lines of text, while `Test-NetConnection` and `Resolve-DnsName` return objects with named properties.

## Example script

```powershell
<#
    Sysadmin Day 1 example: the toolbox at scale.

    For every server in the list: does the name resolve, does it answer,
    and are the web and remote-management ports open? One row per server,
    by exact name, ready to paste into a ticket.
#>
$servers = Get-Content -Path C:\Lab\servers.txt

foreach ($server in $servers) {
    $dns = Resolve-DnsName -Name $server -ErrorAction SilentlyContinue
    $ip  = if ($dns) { $dns.IPAddress } else { 'No DNS record' }
    [pscustomobject]@{
        Server = $server
        IP     = $ip
        Web443 = Test-NetConnection -ComputerName $server -Port 443 -InformationLevel Quiet
        WinRM  = Test-NetConnection -ComputerName $server -Port 5985 -InformationLevel Quiet
    }
}
```

!!! info "Automate it"
    The click way answers one question about one server. The example script answers four questions about every server on the list in seconds, and its output is the evidence for the ticket.

## Lab

1. Run every command in the first **Try it** block. Which account and server are you on? Which server doesn't answer?
2. Use `Test-NetConnection` to check whether LAB-SQL01 has port 1433 open and LAB-WEB01 has port 3389 open.
3. Compare `nslookup LAB-WEB02` with `Resolve-DnsName -Name LAB-WEB02`. Which one could you export to a CSV?
4. Run the example script (`C:\Lab\Scripts\day-01-Test-Toolbox.ps1`). Which server has no DNS record?
5. Read the sample incident below and list three things that would have turned it from a day into ten minutes.

    > *Monday:* "Updated the cert on the web servers." Ticket closed.
    >
    > *Thursday:* the app on one server shows a certificate warning. Nobody knows which servers "the web servers" meant, whether the new cert was bound on each, or which thumbprint was used. Two people spend the day checking every server by hand.

6. On your lab VM: check Windows Time all three ways from the **Three ways** box.

## Check yourself

1. Name the three ways to do an admin job, and one situation each fits best.

    ??? question "Answer"
        Click: a one-off look at one server. Command: a repeatable action on one server. At scale: the same action on many servers by exact name, with results collected.

2. Why prefer `Test-NetConnection` over `ping` in a script?

    ??? question "Answer"
        It returns objects you can filter and export, and it can test a specific port, not just whether the server answers ping.

3. What three things does the ticket habit come down to?

    ??? question "Answer"
        Open the ticket before you start, add a note at every change, and close it with proof.

4. Why write "LAB-WEB01, LAB-WEB02" instead of "the web servers"?

    ??? question "Answer"
        An exact list can be checked off one by one. A group name can't, and people disagree about what it includes.
