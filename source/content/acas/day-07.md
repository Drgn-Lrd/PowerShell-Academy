# Day 7: Running and scheduling scans

**Goal:** schedule a scan for a maintenance window, re-scan one host after a fix, and follow a scan from launch to finished results.

**Time:** about 15 minutes reading, 25 minutes lab.

## Read

### When scans run

Most organizations run a full credentialed scan of every server on a schedule (often weekly), and compliance scans less often (often monthly). On top of that you'll run scans on demand: after a fix, after a build, after a rebuild.

Things to agree before a scan runs:

- **The window.** Scans add load and connections. Production scans usually run in an agreed window, and the ACAS team may set **blackout windows** when no scans run at all.
- **Who to tell.** The server owners, and anyone watching monitoring: a scan can trip alerts (lots of failed connections, a flurry of logons by the scan account). A note in the change calendar or the ticket saves a call at 2 AM.
- **The targets.** Exact servers (Day 3). For a re-scan after a fix, just the hosts you fixed.

### Adding a scan

**Scans > Active Scans › Add** asks for:

- a **name** that says what and where ("LAB-WEB01 - re-scan after fix", not "test"),
- the **policy** (Day 4),
- the **targets**: asset lists, or addresses and DNS names typed in,
- the **credential** (Day 5),
- the **schedule**: on demand, once, daily, weekly or monthly, with a time.

An on-demand scan runs only when someone launches it. The **▶ Launch** button runs any scan now, whatever its schedule.

### Re-scanning one host

After a fix, don't wait for Saturday. Run the same policy against only the host you changed: a new on-demand scan with that host's name or address as its only target. It's quicker, adds less load, and gives you a scan result that's clearly about that host.

### A scan takes time

A real scan takes minutes to hours. Launching it gives you a new **scan result** at once, with the status Queued; it moves through Running to Completed (or Error, or Partial). Only read its findings once it's **Completed**: a result that's still running hasn't looked at every host yet. The practice console's scans finish in a few seconds; real ones don't.

When it's done, open the result and check its **Scanned** count against its targets. A target that didn't answer wasn't scanned, and its old findings stay as they were.

!!! abstract "Ticket it"
    Before: the window, who you told and the targets. After: the scan result ID, its status and finish time, and the hosts it actually scanned. A re-scan's result ID is the proof you'll cite when you close the ticket.

!!! success "Name it"
    When you re-scan "the servers we fixed", list them by name in the ticket and check the scan result scanned every one.

!!! warning "Security"
    Don't scan outside agreed windows or point scans at systems you don't own. Don't delete other people's scans to tidy up; remove only the on-demand scans you created, when you're done with them.

??? example "Advanced: from the command line (RHEL first)"
    In the API, a schedule is an object with a `type`: `template` (on demand), `now`, or `ical` with a start time and an iCalendar repeat rule, like `FREQ=WEEKLY;INTERVAL=1;BYDAY=SU` for every Sunday.

    **On RHEL**: create a one-host scan, launch it, and wait for the result instead of reading it too early:

    ```bash
    id=$(acas scan -X POST -H 'Content-Type: application/json' -d '{
      "name": "LAB-WEB01 - re-scan after fix", "type": "policy",
      "policy": {"id": "21"}, "credentials": [{"id": "41"}],
      "ipList": "lab-web01.lab.local", "repository": {"id": "1"},
      "schedule": {"type": "template"}
    }' | jq -r '.response.id')

    result=$(acas "scan/$id/launch" -X POST | jq -r '.response.scanResult.id')
    until status=$(acas "scanResult/$result?fields=status" | jq -r '.response.status');
          [[ $status =~ ^(Completed|Error|Partial)$ ]]; do
        echo "scan result $result: $status"; sleep 60
    done
    echo "scan result $result: $status"
    ```

    **On Windows**, the same with the Day 2 helpers:

    ```powershell
    . C:\Lab\Scripts\day-02-AcasHelpers.ps1
    $scan = Invoke-AcasApi -Path scan -Method POST -Body @{
        name = 'LAB-WEB01 - re-scan after fix'; type = 'policy'
        policy = @{ id = '21' }; credentials = @( @{ id = '41' } )
        ipList = 'lab-web01.lab.local'; repository = @{ id = '1' }; schedule = @{ type = 'template' }
    }
    $resultId = (Invoke-AcasApi -Path "scan/$($scan.id)/launch" -Method POST).scanResult.id
    do { Start-Sleep -Seconds 30; $status = (Invoke-AcasApi -Path "scanResult/$($resultId)?fields=status").status; "Status: $status" }
    until ($status -in 'Completed', 'Error', 'Partial')
    ```

    The lesson's example script (download below) does it for a list of servers and hands back the result IDs.

## Try it

In the [practice scan console](console.html):

1. Open **Scans > Active Scans** and read each scan's schedule.
2. Click **+ Add scan**. Name it `LAB-WEB01 - re-scan after fix`, policy **Lab - Basic Network Scan (credentialed)**, no asset lists, `lab-web01.lab.local` in **Addresses and DNS names**, the Lab SMB credential, schedule **On demand**. Save.
3. Click **▶ Launch** on it. Watch **Scans > Scan Results** go from Queued to Running to Completed.
4. Open the new result. How many hosts did it scan, and was it credentialed?

## Example

The note to the server owners before a scan in a window:

```text
Subject: ACAS scan, Sunday 01:00 to 03:00, LAB-WEB01, LAB-WEB02, LAB-SQL01

The weekly credentialed vulnerability scan (policy Lab - Basic Network Scan,
asset list Lab servers (DNS)) runs Sunday from 01:00. You may see logons by
LAB\svc-acas-scan and a burst of connections on 445 and 443 in monitoring.
Nothing is changed on the servers. Ticket 4821 has the details.
```

## Lab

1. Read the scans' schedules. Which day does the weekly scan run?
2. Add an on-demand scan of LAB-WEB01 only, with the credentialed policy and the Lab SMB credential.
3. Launch it and follow its status until it's Completed. Note the scan result ID.
4. Open the result: did it scan exactly one host, with credentials?
5. Add a weekly scan of the DNS name list (or the three DNS names) for a **Sunday** window, with the credentialed policy and the credential.
6. Write the note to the server owners in your notes: servers by name, window, policy, and what they might notice.

## Check yourself

1. Why do you wait for Completed instead of reading findings right after launching?

    ??? question "Answer"
        A scan takes time. Reading results before it's Completed reports nothing found on hosts that haven't been scanned yet.

2. What does an on-demand scan do?

    ??? question "Answer"
        It runs only when someone launches it.

3. After a re-scan, what do you check besides the status?

    ??? question "Answer"
        That it scanned every host you meant it to (the Scanned count and the host list), and that each was credentialed.

4. After a fix, why re-scan only the host you fixed?

    ??? question "Answer"
        It's quicker, adds less load, and gives you a scan result that's clearly about that host for the ticket.
