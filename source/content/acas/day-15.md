# Day 15: Capstone

**Goal:** take a new IAVA from the notice to proof: find every affected server by exact name, make sure the scan could see them all, get what can be fixed fixed, re-scan to verify, record what can't be fixed yet, and close the loop in the ticket.

**Time:** about 10 minutes reading, 45 minutes or more for the run.

## The situation

A notice arrived yesterday: IAVA 2026-A-0907, about LabZip, an archive program (in the practice console, **Lab servers › Notices**). Your team owns LAB-WEB01, LAB-WEB02 and LAB-SQL01 (**Lab servers › Inventory**). You've been asked to find out which servers are affected, get them fixed, and report by the acknowledge date.

The notice, the plugin and the servers are made up for the course, but the steps are the real ones.

## What done looks like

- A ticket that lists **every server in the inventory by name**, each with: affected or not, how you know (credentialed scan result ID), and what happened.
- Every server you said is not affected was scanned **with credentials**.
- Every server that was fixed has a **re-scan** after the fix that no longer has plugin 900230.
- Any server that can't be fixed yet has a reason, an owner, a date, and a **POA&M entry**, and, if the ISSM approves it, the accept risk rule the ISSM creates, with the same end date.
- The ticket's last note says plainly what's done and what's still open.

## The run

Work through these in order in the practice console, and write a ticket note at each step.

1. **Read the notice.** What's affected, what's the fix, which plugin detects it, and what are the dates?
2. **Find what ACAS already knows.** Which servers show plugin 900230 in the cumulative data?
3. **Don't trust a short list.** Check every inventory server was scanned recently, at its current address, with credentials (Days 3, 5 and 6). The **Scan coverage** report is a quick way. Get fixed whatever stops a server being scanned properly.
4. **Scan.** Run the scan that will show the truth for every server, and check its results host by host: was each one credentialed?
5. **Open the ticket** with the full, true list of affected servers by name.
6. **Check with the owner.** Read the LabReports app owner's message (**Lab servers › Messages**). Which servers can be fixed now?
7. **Fix** the ones you can (on **Lab servers**), and note each server.
8. **Re-scan** the servers that were fixed, and compare by plugin ID (Days 7 and 12).
9. **Record what can't be fixed yet:** a POA&M entry, and the risk acceptance request to the ISSM with its end date (Days 13 and 14).
10. **Write the closing note** for the acknowledge date: every server, its status, the scan result IDs, and what's left with its date.

!!! abstract "Ticket it"
    The ticket for an IAVA is what an assessor reads. Every server named, every claim backed by a scan result ID, and nothing marked done that a scan didn't prove.

!!! success "Name it"
    The trap in this capstone is a server that looks unaffected because its scan couldn't see. "Not affected" needs a credentialed scan, by name, for every server.

??? example "Advanced: from the command line (RHEL first)"
    The status of every server against one plugin, from the command line. Only a recent, credentialed scan can say NOT AFFECTED; anything else is UNKNOWN.

    **On RHEL**:

    ```bash
    q() {  # q <pluginID>: one vulndetails row per host for that plugin, as JSON
        acas analysis -X POST -H 'Content-Type: application/json' -d "{
          \"type\": \"vuln\", \"sourceType\": \"cumulative\",
          \"query\": { \"type\": \"vuln\", \"tool\": \"vulndetails\",
                     \"filters\": [ { \"filterName\": \"pluginID\", \"operator\": \"=\", \"value\": \"$1\" } ] } }" |
        jq '.response.results'
    }
    info=$(q 19506); open=$(q 900230); now=$(date +%s)
    for name in LAB-WEB01 LAB-WEB02 LAB-SQL01; do
        ip=$(getent hosts "${name,,}.lab.local" | awk '{print $1}')
        jq -rn --arg n "$name" --arg ip "$ip" --argjson now "$now" --argjson info "$info" --argjson open "$open" '
          ($info | map(select(.ip == $ip)) | first) as $s |
          if ($open | any(.ip == $ip)) then "\($n) \($ip) AFFECTED"
          elif $s == null then "\($n) \($ip) UNKNOWN (no scan at this address)"
          elif (($now - ($s.lastSeen | tonumber)) / 86400) > 7 then "\($n) \($ip) UNKNOWN (no current scan)"
          elif ($s.pluginText | test("Credentialed checks : yes")) then "\($n) \($ip) NOT AFFECTED"
          else "\($n) \($ip) UNKNOWN (not credentialed)" end'
    done
    ```

    **On Windows**, the same idea with the Day 2 helpers; the lesson's example script (download below) is the full version, including servers whose risk the ISSM accepted:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    $info = Get-AcasVuln -Filter @{ pluginID = '19506' }
    $open = Get-AcasVuln -Filter @{ pluginID = '900230' }
    foreach ($server in (Import-Csv -Path C:\Lab\ACAS\inventory.csv).Name) {
        $ip = (Resolve-DnsName -Name $server).IPAddress
        $scan = $info | Where-Object ip -eq $ip | Select-Object -First 1
        $status = if ($open | Where-Object ip -eq $ip) { 'AFFECTED' }
                  elseif ($scan -and $scan.pluginText -match 'Credentialed checks : yes') { 'NOT AFFECTED' }
                  else { 'UNKNOWN' }
        [pscustomobject]@{ Server = $server; IP = $ip; Status = $status }
    }
    ```

## Lab

1. Do the run, steps 1 to 10, keeping each ticket note in your notes.
2. At step 2, which servers did the cumulative data show, and why wasn't that the answer?
3. At step 4, which scan did you run, and what did it show on LAB-WEB02 that the cumulative data didn't?
4. At step 9, which server needs a POA&M, and until when?
5. Swap notes with a classmate: could they check every claim in your ticket from the scan result IDs alone?

## Check yourself

1. Why isn't "ACAS shows plugin 900230 only on LAB-WEB01" the answer to "which servers are affected?"

    ??? question "Answer"
        Because LAB-WEB02's scan wasn't credentialed and LAB-SQL01 wasn't scanned at its current address, so neither could show the plugin. Their status was unknown.

2. What's needed before you can write "not affected" for a server?

    ??? question "Answer"
        A recent scan of that server, at its current address, with credentials, that doesn't have the plugin.

3. What proves a fix?

    ??? question "Answer"
        A credentialed re-scan after the fix that no longer has the plugin, compared by plugin ID with the scan before.

4. What does a server you can't fix yet need?

    ??? question "Answer"
        A reason, an owner, a date and a POA&M entry, and if the ISSM approves it, the ISSM's accept risk rule with the same end date.
