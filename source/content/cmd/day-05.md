# Day 5: Network troubleshooting

**Goal:** check a server's network settings, test whether names resolve and hosts answer, find which program is listening on a port, and check a website responds, all from the classic command-line tools.

**Time:** about 20 minutes reading, 25 minutes lab.

## Read

These tools are programs, not part of `cmd.exe`, so every command here works the same in PowerShell. The fake lab servers are LAB-WEB01 (10.10.20.21), LAB-WEB02 (10.10.20.22) and LAB-SQL01 (10.10.20.31).

### Work from the bottom up

When "the site is down", check in order, and stop at the first thing that's wrong:

1. **This machine's settings:** address, gateway, DNS servers (`ipconfig /all`).
2. **Name resolution:** does the name turn into the right address (`nslookup`)?
3. **Reachability:** does the address answer (`ping`, `tracert`)?
4. **The service:** is something listening on the port, and does it answer (`netstat`, `curl.exe`)?

Write down each command and what it showed. That's your ticket note.

### ipconfig: this machine's settings

```bat
ipconfig
ipconfig /all
ipconfig /displaydns
ipconfig /flushdns
```

`/all` adds the DNS servers, DHCP details and the MAC address. `/displaydns` shows names this machine has cached, and `/flushdns` clears that cache (it needs an administrator prompt) so the next lookup asks the DNS server again.

### nslookup: name resolution

```bat
nslookup LAB-WEB01
nslookup LAB-WEB01 10.10.20.5
nslookup 10.10.20.21
```

The first asks the default DNS server. The second asks a specific server, useful when you suspect one DNS server has old data. The third does a reverse lookup, address to name.

!!! tip "Coming from PowerShell"
    `nslookup` has its own resolver and ignores the hosts file and the DNS cache, while Windows programs (and PowerShell's `Resolve-DnsName`) use them. If `nslookup` and a browser disagree, check `C:\Windows\System32\drivers\etc\hosts` and `ipconfig /displaydns`.

### ping and tracert: reachability

```bat
ping LAB-WEB01
ping -n 2 -w 1000 10.10.20.21
ping -4 LAB-SQL01
tracert -d LAB-WEB02
pathping -n LAB-WEB02
```

- `-n 2` sends two pings instead of four, `-w 1000` waits one second for each reply, `-4` forces IPv4.
- `tracert` lists each router on the way; `-d` skips the slow name lookups.
- `pathping` combines both and measures loss at each hop. It takes a few minutes.

A failed ping doesn't prove a server is down: many servers and firewalls block ping. Treat "no reply" as a clue, not an answer, and test the actual service port too.

### netstat: what's listening and connected

```bat
netstat -ano
netstat -ano | findstr ":443"
netstat -ano | findstr "LISTENING"
tasklist /fi "PID eq 4321"
```

`-a` shows all connections and listening ports, `-n` shows numbers instead of names (much faster), `-o` adds the process ID (PID). Match the PID to a program with `tasklist`. On a web server, port 443 owned by PID 4 means the request goes through Windows' HTTP.sys, which IIS uses.

### Checking a website: curl.exe

Windows 10, 11 and Server 2019 and later include `curl.exe`:

```bat
curl.exe -I https://lab-web01.lab.local/
curl.exe -s -o nul -w "%{http_code}\n" https://lab-web01.lab.local/health
curl.exe -v https://lab-web01.lab.local/ 2>&1 | findstr /i "subject expire"
```

`-I` fetches only the headers. The second line prints just the HTTP status code. `-v` shows the TLS handshake, including the certificate's subject and expiry date.

!!! warning "Security"
    Don't add `-k` (ignore certificate errors) to make a check pass: that hides exactly the problem you're looking for, an expired or wrong certificate. In a batch file, `%` must be doubled (`%%{http_code}`), because cmd reads `%` as the start of a variable.

!!! note "More than one way"
    To test whether a port answers at all, PowerShell's `Test-NetConnection LAB-SQL01 -Port 1433` is the easiest. From cmd alone, `curl.exe -v telnet://10.10.20.31:1433` connects and reports success or a refusal; press Ctrl+C to stop it.

### arp and route

`arp -a` shows which MAC address this machine has for each local IP address; two IPs with the same MAC can point to an address conflict. `route print` shows the routing table, including the default gateway (the `0.0.0.0` line).

## Try it

All read-only. Use your lab machine's own names if the LAB names don't exist on your network.

```bat
ipconfig /all | findstr /i "IPv4 Gateway DNS"
nslookup localhost
ping -n 2 127.0.0.1
netstat -ano | findstr LISTENING
route print -4 | more
```

## Example

A quick check of one server, saved to a file for the ticket. Each step prints a header so the file reads in order. Doubled `%%` keeps curl's format string intact inside a batch file; typed at the prompt, use single `%`.

```bat
@echo off
rem check-server.bat LAB-WEB01  -  a bottom-up network check, saved to a file
set SERVER=%1
set OUT=C:\Lab\Reports\check-%SERVER%.txt
echo Network check of %SERVER% on %DATE% %TIME% > %OUT%
echo --- Name resolution >> %OUT%
nslookup %SERVER% >> %OUT% 2>&1
echo --- Ping >> %OUT%
ping -n 2 -w 1000 %SERVER% >> %OUT% 2>&1
echo --- HTTPS status >> %OUT%
curl.exe -s -o nul -w "%%{http_code}\n" https://%SERVER%/ >> %OUT% 2>&1
type %OUT%
```

Day 8 covers `%1`, `set` and batch files properly.

## Lab

1. Record your lab machine's IPv4 address, gateway and DNS servers with one `ipconfig` command and `findstr`.
2. Look up a lab server name with `nslookup`, then ask a different DNS server. Do they agree?
3. Add a wrong entry for a lab name to the hosts file (lab only, as administrator), and compare `ping` with `nslookup`. Which one used the hosts file? Remove the entry afterwards and run `ipconfig /flushdns`.
4. Find what's listening on port 443 or 80 on a lab web server, and name the program from its PID.
5. Check a lab site's HTTPS status code with `curl.exe`, and its certificate's expiry date with `-v`.
6. Write the ticket note: each command, what it showed, and what you concluded.

## Check yourself

1. A server doesn't answer ping. Is it down?

    ??? question "Answer"
        Not necessarily. Ping (ICMP) is often blocked by firewalls. Test the service port too, for example with `curl.exe` or `Test-NetConnection`.

2. Which command shows the process ID behind a listening port?

    ??? question "Answer"
        `netstat -ano`, then `tasklist /fi "PID eq <number>"` to name the program.

3. `nslookup` gives the right address but the browser goes to the wrong server. What do you check?

    ??? question "Answer"
        The hosts file and the DNS cache (`ipconfig /displaydns`), because `nslookup` ignores both while Windows programs use them. `ipconfig /flushdns` clears the cache.

4. Why should you avoid `curl.exe -k` in a health check?

    ??? question "Answer"
        It ignores certificate errors, so an expired or wrong certificate would pass the check unnoticed.
