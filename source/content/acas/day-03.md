# Day 3: Asset lists by exact name

**Goal:** check that the asset lists your scans use match the server inventory exactly, find the server that's missing, and fix the list so it stays right.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### What an asset list is

A scan doesn't scan "the network". It scans its **targets**: one or more **asset lists**, or addresses and names typed into the scan. An asset list is a named set of hosts, under **Assets**. The common kinds:

- **Static IP list:** addresses (or ranges) someone typed in.
- **DNS name list:** host names. Tenable.sc looks each one up when the scan runs.
- **Dynamic:** a rule, like "every host with Windows Server 2022 in its OS" or "every host where plugin X was found". Useful for reports; risky as a scan target, because a host that's never been scanned matches no rule.

### Why "the web subnet" isn't a scope

Day 3 of the Sysadmin course said it: a change you can't check off by exact server name isn't finished. Scanning is the same. "We scan 10.10.20.0/24" doesn't tell anyone whether LAB-WEB02 was scanned last week. An asset list that names each server, kept in step with the server inventory, does.

### How lists drift

Static IP lists go stale. A server is rebuilt and gets a new address; a new server is built and nobody adds it; an old one is retired and its address is reused. The scan keeps running, it keeps saying "Completed", and it quietly stops covering a server.

Two habits catch this:

1. **Compare the list with the inventory** by name, on a schedule and after every build or rebuild: look up each inventory name's address now, and check that address is in the list.
2. **Prefer DNS name lists** for servers with stable names, so a new address is picked up at the next scan. (A DNS list depends on DNS being right, so still compare.)

### Old data stays behind

When a server moves to a new address, its old findings don't disappear from Tenable.sc: they stay in the repository under the old address until they age out. After you fix a list, filter by **last observed** to see what's current, and don't count the old address as a server.

!!! abstract "Ticket it"
    A scope fix is a change: open a ticket, list the server names and addresses before and after, the asset list's name and ID, and the scan you ran to confirm it now covers every server.

!!! success "Name it"
    The inventory is the source of truth for what should be scanned. Every name in it should be in a scan, and every address in an asset list should belong to a name in the inventory.

!!! warning "Security"
    Changing an asset list changes what gets scanned, which may need approval where you work. Scanning addresses that aren't yours, or that belong to someone else's network, can be a serious problem: never add an address you can't tie to a server you own.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, compare the list with the inventory: look up each name with `getent` (it uses the same name lookup as everything else on the box), then check it against the list's addresses.

    ```bash
    listed=$(acas 'asset/11?fields=name,definedIPs' | jq -r '.response.definedIPs' | tr ',' '\n')
    for name in LAB-WEB01 LAB-WEB02 LAB-SQL01; do
        ip=$(getent hosts "${name,,}.lab.local" | awk '{print $1}')
        if grep -qx "$ip" <<<"$listed"; then echo "OK       $name $ip"; else echo "MISSING  $name $ip"; fi
    done
    ```

    And the fix, once it's approved: a `PATCH` to the list.

    ```bash
    acas asset/11 -X PATCH -H 'Content-Type: application/json' \
        -d '{"definedIPs": "10.10.20.21,10.10.20.22,10.10.20.31"}' | jq '.response | {name, definedIPs}'
    ```

    **On Windows**, `Resolve-DnsName` and the Day 2 helpers do the same:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    $listed = (Invoke-AcasApi -Path 'asset/11?fields=name,definedIPs').definedIPs -split ','
    foreach ($server in Import-Csv -Path C:\Lab\ACAS\inventory.csv) {
        $ip = (Resolve-DnsName -Name $server.Name).IPAddress
        [pscustomobject]@{ Name = $server.Name; IPNow = $ip; InList = $listed -contains $ip }
    }
    ```

    The lesson's example script (download below) reports OK, MISSING or STALE for every name and address, ready to run after every build.

## Try it

In the [practice scan console](console.html):

1. Open **Lab servers › Inventory**. Which server has a note, and what's its address now?
2. Open **Assets** and click **Lab servers** (ID 11), the list the weekly scan uses. Which address doesn't belong to any server?
3. Read **Inventory servers not in this list** at the bottom of the page.
4. Open **Analysis > Vulnerabilities**, IP Summary. Find the old address and read its **Last seen**.

## Example

The ticket note for today's fix:

```text
Asset list "Lab servers" (ID 11) had LAB-SQL01's old address 10.10.20.23.
LAB-SQL01 was rebuilt 30 days ago and is now 10.10.20.31, so the weekly scan
hasn't scanned it since: last seen 37 days ago (scan result 1102).
Changed: 10.10.20.23 -> 10.10.20.31. Added DNS name list "Lab servers (DNS)".
Confirm with the next weekly scan (ID 31): 3 of 3 targets scanned.
```

## Lab

1. Read the inventory under **Lab servers › Inventory**. Which server has a note, and what does it say?
2. Open asset list 11, **Lab servers**. Which inventory server is missing, and which address is stale?
3. On the IP Summary, find the stale address's last seen date. How long has LAB-SQL01 gone unscanned?
4. Fix the list: **Edit** it and replace the stale address with LAB-SQL01's address now.
5. Make a **DNS name list** of all three servers, so the next rebuild doesn't break the scan: **Assets › + Add asset list**, type **DNS name list**, one full name per line (like `lab-sql01.lab.local`).
6. Write the ticket note in your notes: the list's name and ID, the stale address and what replaced it, how long LAB-SQL01 went unscanned, and the scan you'd run to confirm.

## Check yourself

1. Why is a static IP asset list risky over time?

    ??? question "Answer"
        Servers get new addresses and new servers get built. The list keeps scanning old addresses and silently stops covering servers.

2. What two checks keep scan scope honest?

    ??? question "Answer"
        Every inventory name resolves to an address in the list, and every address in the list belongs to an inventory name.

3. After a server moves to a new address, why might you still see findings at its old address?

    ??? question "Answer"
        Old results stay in the repository until they age out. Filter by last observed to see what's current.

4. Why is a dynamic asset list a poor scan target?

    ??? question "Answer"
        It matches hosts by what earlier scans found, so a host that was never scanned matches no rule and is never scanned.
