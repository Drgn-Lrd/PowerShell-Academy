# Day 1: What ACAS is and what it isn't

**Goal:** know the parts of ACAS and who runs each, what a scan can and can't tell you, and find your way into the Tenable.sc web console: your account, your role and the newest scan results.

**Time:** about 15 minutes reading, 20 minutes lab.

## Read

### The parts

ACAS is a set of Tenable products put together for DoD networks:

- **Tenable.sc** (it used to be called SecurityCenter) is the web console. You plan scans there, and every scan result lands there. It keeps results in **repositories**, and your **role** and **group** decide which repositories and servers you can see.
- **Nessus scanners** do the work. Tenable.sc tells a scanner what to scan and how; the scanner connects to each server, runs its checks (called **plugins**) and sends the results back.
- **Nessus Network Monitor** (it used to be called the Passive Vulnerability Scanner) listens to network traffic and reports what it sees without touching the servers.

The ACAS servers themselves usually run **Red Hat Enterprise Linux (RHEL)**. A small team administers them: the servers, the scanners, the plugin updates, the users and roles. Everyone else **uses** ACAS through the web console, in a browser. This course is about using it: looking at vulnerabilities, running and reading scans, and making reports.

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

### Your way in: the web console

You sign in to Tenable.sc in a browser with your own account (often with your smart card). The parts you'll use most:

| Menu | What's there |
| --- | --- |
| **Dashboard** | Charts and tables of what you can see. A quick look, not evidence. |
| **Analysis > Vulnerabilities** | Every finding, grouped and filtered the way you choose (Day 2). |
| **Scans > Scan Results** | Every scan that ran: when, with what, and how many hosts. |
| **Scans > Active Scans**, **Policies**, **Credentials** | What gets scanned, how and when (Days 4 to 7). |
| **Assets** | The lists of servers that scans and reports cover (Day 3). |
| **Reporting** | Reports for managers and system owners (Day 14). |

Your user name at the top right opens a menu with your account, which shows your **role** (what you can do) and **group** (which servers you can see).

The labs use a **practice scan console** laid out the same way, with three made-up servers: LAB-WEB01, LAB-WEB02 and LAB-SQL01. It adds one page the real console doesn't have, **Lab servers**, which stands in for changes made on the servers themselves.

!!! abstract "Ticket it"
    From today on, a ticket about a finding names the **scan result ID**, the **plugin ID** and the **server name**. "ACAS says WEB02 has a problem" can't be checked. "Scan result 1205, plugin 42873, LAB-WEB02 port 443" can.

!!! success "Name it"
    ACAS reports by IP address and DNS name. Your tickets should still name each server exactly. Write both when you can: `LAB-WEB02 (10.10.20.22)`.

!!! warning "Security"
    Scan results are a map of every weakness on your network. Treat exports and screenshots as sensitive: keep them in the ticket system and approved shares, never in email to people who don't need them, and never in an AI tool. If you're given API keys (Advanced, below), they're as powerful as your password: they stay in a vault.

??? example "Advanced: from the command line (RHEL first)"
    Everything in the console is also in the Tenable.sc **REST API**, at `https://<your-tenable-sc>/rest/`. You don't need it for this course, but it's how you'd ask the same question the same way every time. You'd need **API keys** for your account (an access key and a secret key), and your ACAS team has to allow them.

    **On RHEL** (where the ACAS servers run), with `curl` and `jq` (`sudo dnf install jq` if it's missing). Ask for the keys without showing them or saving them in your shell history, then make a small function for the calls:

    ```bash
    read -rsp 'Access key: ' AK; echo
    read -rsp 'Secret key: ' SK; echo

    # acas <path> [extra curl options]: one call to the lab Tenable.sc.
    # The header comes from a pipe, so the keys never show up in the process list.
    acas() {
        local path=$1; shift
        curl -sS -H @<(printf 'x-apikey: accesskey=%s; secretkey=%s\n' "$AK" "$SK") \
            "https://lab-acas/rest/$path" "$@"
    }

    acas currentUser | jq '.response | {username, role: .role.name, group: .group.name}'
    acas repository  | jq -r '.response[] | .name'
    acas 'scanResult?fields=name,status,startTime,scannedIPs' |
        jq -r '.response.usable[:4][] | [.id, .name, .status, (.startTime | tonumber | todate)] | @tsv'
    ```

    Every answer has the same wrapper (`type`, `response`, `error_code`, `error_msg`, `warnings`, `timestamp`); what you want is inside `response`. Times are **Unix time**, seconds since 1970, which `jq`'s `todate` turns into a date. Never add `-k` to skip the certificate check: if `curl` doesn't trust the server, ask your ACAS team for the CA certificate, put it in `/etc/pki/ca-trust/source/anchors/` and run `sudo update-ca-trust`.

    If you're on the ACAS admin team, the same RHEL servers answer `sudo systemctl status SecurityCenter` (Tenable.sc) and `sudo systemctl status nessusd` (a scanner). Users don't need those.

    **On Windows**, the same calls with PowerShell, the keys straight from the vault (Try it runs these against the lab):

    ```powershell
    $headers = @{ 'x-apikey' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }
    (Invoke-RestMethod -Uri 'https://lab-acas/rest/currentUser' -Headers $headers).response |
        Select-Object -Property username, @{ Name = 'Role'; Expression = { $_.role.name } }
    $results = (Invoke-RestMethod -Uri 'https://lab-acas/rest/scanResult?fields=name,status,startTime,scannedIPs' -Headers $headers).response.usable
    $results | Select-Object -First 4 -Property id, name, status,
        @{ Name = 'Started'; Expression = { [DateTimeOffset]::FromUnixTimeSeconds([int64]$_.startTime).LocalDateTime } }
    ```

    The lesson's example script (download below) does the same in PowerShell.

## Try it

[Open the practice scan console](console.html) and look around:

1. On the **Dashboard**, read the four severity tiles and the **Servers in the inventory** table. Which server has no credentialed scan on record?
2. Click **lab.test ▾** at the top right. What's your role and group?
3. Open **Scans > Scan Results**. Which scan ran most recently, and how many of its targets did it scan?
4. Open **Analysis > Vulnerabilities**. It opens on the **IP Summary**: one row per address.

Nothing you do here can break anything. **lab.test ▾ › Reset lab** starts it over.

## Example

What you'd write down on your first day, from the console alone:

```text
Tenable.sc account:  lab.test, role Security Analyst, group Lab Servers
Repository:          Lab-Repo (IPv4)
Newest scan result:  1205, Lab servers - weekly credentialed, 2 days ago, 2 of 3 targets scanned
Ask about:           why 1 of 3 targets wasn't scanned (Day 3)
```

## Lab

1. Open the user menu (**lab.test ▾**) and write down your role, group and repository.
2. Open **My account**. What can your role do, and what can't it?
3. Open **Scans > Scan Results**. Which scan ran most recently, when, and how many of its targets did it scan?
4. Open that scan result and read its hosts. Which inventory server isn't in it?
5. Open the **Dashboard**. When was each server last scanned, and last scanned with credentials?
6. In your notes, write down who administers ACAS where you work, and who to ask for an account, a role change or a new scan.

## Check yourself

1. What's the difference between Tenable.sc and a Nessus scanner?

    ??? question "Answer"
        Tenable.sc is the web console that plans scans and keeps the results. A Nessus scanner does the scanning and reports back to Tenable.sc.

2. Why does an assessor trust the scan more than your patching tool?

    ??? question "Answer"
        The scan checks each server directly, independently of the patch process, with the same rules for every server.

3. What's the difference between a vulnerability scan and a compliance scan?

    ??? question "Answer"
        A vulnerability scan looks for known flaws and missing patches. A compliance scan checks settings against a benchmark like a STIG, using an audit file.

4. What three things should a ticket about a finding always name?

    ??? question "Answer"
        The scan result ID, the plugin ID and the exact server name.
