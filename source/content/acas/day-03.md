# Day 3: Asset lists by exact name

**Goal:** check that the asset lists your scans use match the server inventory exactly, find the server that's missing, and fix the list so it stays right.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### What an asset list is

A scan doesn't scan "the network". It scans its **targets**: one or more **asset lists**, or a list of IPs typed into the scan. An asset list is a named set of hosts. The common kinds:

- **Static:** a list of IP addresses (or ranges) someone typed in.
- **DNS name:** a list of host names. Tenable.sc looks each one up when the scan runs.
- **Dynamic:** a rule, like "every host with Windows Server 2022 in its OS" or "every host where plugin X was found". Useful for reports; risky as a scan target, because a host that's never been scanned matches no rule.

### Why "the web subnet" isn't a scope

Day 3 of the Sysadmin course said it: a change you can't check off by exact server name isn't finished. Scanning is the same. "We scan 10.10.20.0/24" doesn't tell anyone whether LAB-WEB02 was scanned last week. An asset list that names each server, kept in step with the server inventory, does.

### How lists drift

Static IP lists go stale. A server is rebuilt and gets a new address; a new server is built and nobody adds it; an old one is retired and its address is reused. The scan keeps running, it keeps saying "Completed", and it quietly stops covering a server.

Two habits catch this:

1. **Compare the list with the inventory** by name, on a schedule and after every build or rebuild: resolve each inventory name to its address now, and check that address is in the list.
2. **Prefer DNS name lists** for servers with stable names, so a new address is picked up at the next scan. (A DNS list depends on DNS being right, so still compare.)

### Old data stays behind

When a server moves to a new IP, its old findings don't disappear from Tenable.sc: they stay in the repository under the old address until they age out. After you fix a list, filter by **last seen** to see what's current, and don't count the old address as a server.

!!! example "Three ways"
    Checking scan scope against the inventory:

    - **Click:** open the asset list under **Assets**, read its addresses, and compare by hand with the inventory.
    - **Command:** `Resolve-DnsName` for each name, then compare with the list's `definedIPs` from `/rest/asset/<id>`.
    - **At scale:** a script that does that for every name in the inventory and reports MISSING or OK, run after every build and before every scan window.

!!! abstract "Ticket it"
    A scope fix is a change: open a ticket, list the server names and addresses before and after, the asset list's name and ID, and the scan you ran to confirm it now covers every server.

!!! success "Name it"
    The inventory is the source of truth for what should be scanned. Every name in it should be in a scan, and every address in an asset list should belong to a name in the inventory.

!!! warning "Security"
    Changing an asset list changes what gets scanned, which may need approval where you work. Scanning addresses that aren't yours, or that belong to someone else's network, can be a serious problem: never add an address you can't tie to a server you own.

## Try it

The server inventory, and where each name points now:

```powershell
$inventory = Import-Csv -Path C:\Lab\ACAS\inventory.csv
$inventory | Format-Table -Property Name, Role, Notes -AutoSize
foreach ($server in $inventory) {
    Resolve-DnsName -Name $server.Name | Select-Object -Property Name, IPAddress
}
```

The asset lists your account can see, and what's in the one the weekly scan uses:

```powershell
. C:\Lab\Scripts\day-02-AcasHelpers.ps1
(Invoke-AcasApi -Path 'asset?fields=name,type').usable
$list = Invoke-AcasApi -Path 'asset/11?fields=name,type,definedIPs'
$list.definedIPs -split ','
```

Compare them: which inventory server's address isn't in the list?

```powershell
$listed = $list.definedIPs -split ','
foreach ($server in $inventory) {
    $ip = (Resolve-DnsName -Name $server.Name).IPAddress
    [pscustomobject]@{ Name = $server.Name; IPNow = $ip; InList = $listed -contains $ip }
}
```

And the address in the list that belongs to nobody now:

```powershell
$current = foreach ($server in $inventory) { (Resolve-DnsName -Name $server.Name).IPAddress }
$listed | Where-Object { $current -notcontains $_ }
```

That's LAB-SQL01's old address. It was rebuilt last month with a new IP, so the weekly scan has been scanning an empty address ever since. The cumulative data still shows its old findings, last seen before the rebuild:

```powershell
Get-AcasVuln -Tool sumip | Select-Object -Property dnsName, ip, @{ Name = 'LastSeen'; Expression = { ConvertFrom-AcasTime $_.lastSeen } }
```

## Example script

```powershell
<#
    ACAS Day 3 example: compare an asset list with the server inventory.

    For every server in the inventory: its address now (from DNS), and whether
    the asset list has it. Then every address in the list that matches no
    inventory server. Run it after every build or rebuild, and before scans.
#>
param(
    [string]$InventoryPath = 'C:\Lab\ACAS\inventory.csv',

    # The asset list the scan uses
    [string]$AssetId = '11'
)

. C:\Lab\Scripts\day-02-AcasHelpers.ps1

$list = Invoke-AcasApi -Path "asset/$($AssetId)?fields=name,type,definedIPs,definedDNSNames"
$listed = @($list.definedIPs -split ',') + @($list.definedDNSNames -split ',') | Where-Object { $_ }

$current = @()
foreach ($server in Import-Csv -Path $InventoryPath) {
    $ip = (Resolve-DnsName -Name $server.Name -ErrorAction SilentlyContinue).IPAddress
    $current += $ip
    $dns = "$($server.Name).lab.local".ToLower()
    [pscustomobject]@{
        Server = $server.Name
        IPNow  = $ip
        Status = if ($listed -contains $ip -or $listed -contains $dns) { 'OK' } else { 'MISSING' }
    }
}

# Addresses in the list that no inventory server has now
foreach ($entry in $listed) {
    if ($entry -match '^\d+\.\d+\.\d+\.\d+$' -and $current -notcontains $entry) {
        [pscustomobject]@{ Server = '(none)'; IPNow = $entry; Status = 'STALE' }
    }
}
```

## Lab

1. Read the inventory. Which server has a note, and what does it say?
2. Resolve every inventory name to its address now.
3. Read asset list 11, "Lab servers". Which inventory server is missing, and which address is stale?
4. Run the example script (`C:\Lab\Scripts\day-03-Compare-AssetList.ps1`) and check it says the same.
5. Fix the list. Replace the stale address with the right one:

    ```powershell
    Invoke-AcasApi -Path 'asset/11' -Method PATCH -Body @{ definedIPs = '10.10.20.21,10.10.20.22,10.10.20.31' } | Select-Object -Property name, definedIPs
    ```

6. Run the example script again. Every server should be OK.
7. Make a DNS name list too, so the next rebuild doesn't break it:

    ```powershell
    $new = Invoke-AcasApi -Path asset -Method POST -Body @{ name = 'Lab servers (DNS)'; type = 'dnsname'; definedDNSNames = 'lab-web01.lab.local,lab-web02.lab.local,lab-sql01.lab.local' }
    $new | Select-Object -Property id, name, type, definedDNSNames
    ```

8. Write the ticket note: the list's name and ID, the stale address and what replaced it, how long LAB-SQL01 went unscanned (from its last seen date), and the scan you'd run to confirm.

## Check yourself

1. Why is a static IP asset list risky over time?

    ??? question "Answer"
        Servers get new addresses and new servers get built. The list keeps scanning old addresses and silently stops covering servers.

2. What two checks keep scan scope honest?

    ??? question "Answer"
        Every inventory name resolves to an address in the list, and every address in the list belongs to an inventory name.

3. After a server moves to a new IP, why might you still see findings at its old address?

    ??? question "Answer"
        Old results stay in the repository until they age out. Filter by last seen to see what's current.

4. Why is a dynamic asset list a poor scan target?

    ??? question "Answer"
        It matches hosts by what earlier scans found, so a host that was never scanned matches no rule and is never scanned.
