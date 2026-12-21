# Day 1: What ACAS is and what it isn't

**Goal:** know the parts of ACAS and who runs each, what a scan can and can't tell you, and connect to the lab Tenable.sc from PowerShell.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### The parts

ACAS is a set of Tenable products put together for DoD networks:

- **Tenable.sc** (it used to be called SecurityCenter) is the web console. You plan scans there, and every scan result lands there. It keeps results in **repositories**, and your **role** and **group** decide which repositories and servers you can see.
- **Nessus scanners** do the work. Tenable.sc tells a scanner what to scan and how; the scanner connects to each server, runs its checks (called **plugins**) and sends the results back.
- **Nessus Network Monitor** (it used to be called the Passive Vulnerability Scanner) listens to network traffic and reports what it sees without touching the servers.

In most organizations a small team administers ACAS: the servers, the scanners, the plugin updates, the users and roles. Everyone else **uses** it. This course is about using it.

### What a scan finds, and what it doesn't

A scan compares what it can see on a server with a very large list of known problems. It finds:

- **Missing patches** and old software versions with known flaws.
- **Weak settings** you can see over the network, like old TLS versions or weak ciphers.
- **Compliance failures** when you scan against a security benchmark, like a STIG.

It doesn't find everything. It can't see what it isn't allowed to log in to, it doesn't know your application's business logic, and it reports what it detected, which can be wrong (Day 13). A clean scan of a server it couldn't log in to proves very little (Day 6).

### Two kinds of scan

- A **vulnerability scan** looks for known flaws and missing patches.
- A **compliance scan** checks settings against a benchmark, such as a DISA STIG, using an **audit file**. It answers "is this server configured the way the standard says?" rather than "is it missing patches?"

You'll run both. They're separate scans with separate policies.

### Why the scan is what counts

Your patching tool may say a server is up to date. An assessor will still ask for the scan. The scan checks the server itself, from outside your patch process, with the same rules for every server. If the scan and your patch tool disagree, the scan is the one you have to explain.

That's also why scope matters so much: a server that isn't in the scan isn't counted, and "we patched everything" means nothing for a server nobody scanned.

!!! example "Three ways"
    Seeing what ACAS knows about your servers:

    - **Click:** sign in to Tenable.sc, open **Scans > Scan Results** and **Analysis > Vulnerabilities**.
    - **Command:** ask the Tenable.sc REST API with `Invoke-RestMethod`, using your API keys.
    - **At scale:** a script that asks the API about every server on your list, the same way every time, and saves the answer for the ticket.

!!! abstract "Ticket it"
    From today on, a ticket about a finding names the **scan result ID**, the **plugin ID** and the **server name**. "ACAS says WEB02 has a problem" can't be checked. "Scan result 1205, plugin 42873, LAB-WEB02 port 443" can.

!!! success "Name it"
    ACAS reports by IP address and DNS name. Your tickets should still name each server exactly. Write both when you can: `LAB-WEB02 (10.10.20.22)`.

!!! warning "Security"
    Scan results are a map of every weakness on your network. Treat exports and screenshots as sensitive: keep them in the ticket system and approved shares, never in email to people who don't need them, and never in an AI tool. Your API keys are as powerful as your password: they stay in the vault.

## Try it

The lab's notes on how to reach the lab Tenable.sc:

```powershell
Get-Content -Path C:\Lab\ACAS\README.txt
```

The API wants your keys in an `x-apikey` header. Read them from the vault into a header just before the call:

```powershell
$headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
$me = Invoke-RestMethod -Uri 'https://lab-acas/rest/currentUser' -Headers $headers
$me
```

Every Tenable.sc answer has the same wrapper: `type`, `response`, `error_code`, `error_msg`, `warnings` and `timestamp`. What you want is inside `response`:

```powershell
$me.response | Select-Object -Property username, role, group
$me.response.role.name
```

Which repositories can you see?

```powershell
(Invoke-RestMethod -Uri 'https://lab-acas/rest/repository' -Headers $headers).response
```

And the newest scan results, with the fields you ask for:

```powershell
$results = (Invoke-RestMethod -Uri 'https://lab-acas/rest/scanResult?fields=name,status,startTime,scannedIPs' -Headers $headers).response.usable
$results | Select-Object -First 4
```

Times come back as **Unix time**: seconds since January 1, 1970. Turn one into a date you can read:

```powershell
[DateTimeOffset]::FromUnixTimeSeconds([int64]$results[0].startTime).LocalDateTime
```

## Example script

```powershell
<#
    ACAS Day 1 example: who am I in Tenable.sc, and what was scanned lately?

    Shows your account and role, then the newest scan results with readable
    times, so you can see at a glance whether the weekly scan ran.
#>
param(
    # How many recent scan results to show
    [int]$Last = 5
)

# The keys come out of the vault just before they're used, and only into a header
$headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
$base = 'https://lab-acas/rest'

$me = (Invoke-RestMethod -Uri "$base/currentUser" -Headers $headers).response
"Signed in as $($me.username), role $($me.role.name), group $($me.group.name)"

$results = (Invoke-RestMethod -Uri "$base/scanResult?fields=name,status,startTime,scannedIPs" -Headers $headers).response.usable

$results |
    Select-Object -First $Last -Property id, name, status,
        @{ Name = 'Started'; Expression = { [DateTimeOffset]::FromUnixTimeSeconds([int64]$_.startTime).LocalDateTime } },
        scannedIPs
```

## Lab

1. Read `C:\Lab\ACAS\README.txt`. Where is the API, and where are your keys?
2. Connect to the API and show your user name, role and group.
3. List the repositories you can see.
4. List the newest scan results. Which scan ran most recently, and when?
5. Run the example script (`C:\Lab\Scripts\day-01-Get-AcasInfo.ps1`).
6. Without the API: on your own organization's Tenable.sc (if you have an account), find the same things in the web console: your role on the user menu, and **Scans > Scan Results**.
7. Write down who administers ACAS where you work, and who to ask for an account, a role change or a new scan.

## Check yourself

1. What's the difference between Tenable.sc and a Nessus scanner?

    ??? question "Answer"
        Tenable.sc is the console that plans scans and keeps the results. A Nessus scanner does the scanning and reports back to Tenable.sc.

2. Why does an assessor trust the scan more than your patching tool?

    ??? question "Answer"
        The scan checks each server directly, independently of the patch process, with the same rules for every server.

3. What's the difference between a vulnerability scan and a compliance scan?

    ??? question "Answer"
        A vulnerability scan looks for known flaws and missing patches. A compliance scan checks settings against a benchmark like a STIG, using an audit file.

4. What three things should a ticket about a finding always name?

    ??? question "Answer"
        The scan result ID, the plugin ID and the exact server name.
