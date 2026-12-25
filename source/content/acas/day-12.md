# Day 12: Fix, re-scan, verify

**Goal:** work the whole loop for two findings on one server: ticket, fix, re-scan, compare the results by plugin ID, and close with the scan as proof.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### The loop

1. **Ticket:** the findings by plugin ID, the server, the scan result they came from, and the plan.
2. **Before:** note the scan result ID that shows the findings now.
3. **Fix:** the change, with notes as you go (Sysadmin Day 2), on a test server first if the change could break something.
4. **Re-scan** just that server with the same policy (Day 7), credentialed (Day 6).
5. **Compare** the new scan result with the old one by plugin ID: each finding is **fixed**, **still open**, or **new**.
6. **Close** with the new scan result ID and the comparison. If anything is still open, the ticket stays open.

In the practice console, a scan result's page has a **Compare with** box: pick the earlier result and it lists each finding as FIXED, STILL OPEN or NEW. In the real console you get the same answer by opening each result in Analysis, filtered to the host, side by side (or with the mitigated view).

### Gone means gone from a credentialed scan

A finding missing from a scan isn't fixed unless the scan could have seen it. Check three things before you call it fixed:

- The new scan result **scanned the host** (it's in the result at all).
- It was **credentialed** (plugin 19506, if the finding needs credentials).
- It used **the same kind of policy** as the scan that found it.

### Today's two findings

LAB-WEB01's HTTPS service offers TLS 1.0 (plugin 104743) and 3DES ciphers (plugin 42873). On Windows, both are controlled by **SCHANNEL** registry settings, and on a real server the change takes effect after a **restart**. Turning off an old protocol can break old clients that connect to the server, so it's tested first and the restart planned into a window. (The lab's scan sees the change straight away.)

!!! abstract "Ticket it"
    The before scan result ID and the findings by plugin; each change with the server name; the restart time; the after scan result ID; and the comparison table: plugin, before, after, status.

!!! success "Name it"
    LAB-WEB02 has the same two findings. Fixing LAB-WEB01 doesn't close them there. Name each server in the ticket, and close each one with its own re-scan.

!!! warning "Security"
    Some old applications and monitoring tools still only speak TLS 1.0. Check what connects to the server (IIS logs, the app owner) before turning it off on production, and have a way back. Don't fix this by stopping HTTPS or blocking the scanner: the finding goes away and the weakness stays.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, compare two scan results for one host by plugin ID (the individual source takes the scan result's ID):

    ```bash
    plugins() {  # plugins <scan result id>: the medium-and-up plugin IDs for LAB-WEB01
        acas analysis -X POST -H 'Content-Type: application/json' -d "{
          \"type\": \"vuln\", \"sourceType\": \"individual\", \"scanID\": \"$1\", \"view\": \"all\",
          \"query\": { \"type\": \"vuln\", \"tool\": \"listvuln\", \"filters\": [
            { \"filterName\": \"dnsName\", \"operator\": \"=\", \"value\": \"lab-web01.lab.local\" },
            { \"filterName\": \"severity\", \"operator\": \"=\", \"value\": \"2,3,4\" } ] } }" |
        jq -r '.response.results[].pluginID' | sort -u
    }
    comm <(plugins 1205) <(plugins 1207) --output-delimiter=' | ' |
        awk -F' \\| ' '{ if ($1) print $1, "FIXED"; else if ($2) print $2, "NEW"; else print $3, "STILL OPEN" }'
    ```

    You can also check the fix itself from RHEL before the re-scan: `openssl s_client -connect lab-web01.lab.local:443 -tls1` should fail once TLS 1.0 is off.

    **On Windows**, the SCHANNEL settings on the server (then a planned restart):

    ```powershell
    Invoke-Command -ComputerName LAB-WEB01 -ScriptBlock {
        $base = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\SCHANNEL'
        New-Item -Path "$base\Protocols\TLS 1.0\Server" -Force | Out-Null
        New-ItemProperty -Path "$base\Protocols\TLS 1.0\Server" -Name Enabled -Value 0 -PropertyType DWord -Force
        New-ItemProperty -Path "$base\Protocols\TLS 1.0\Server" -Name DisabledByDefault -Value 1 -PropertyType DWord -Force
        New-Item -Path "$base\Ciphers\Triple DES 168" -Force | Out-Null
        New-ItemProperty -Path "$base\Ciphers\Triple DES 168" -Name Enabled -Value 0 -PropertyType DWord -Force
    }
    ```

    The at-scale fix is the group policy or configuration baseline that sets SCHANNEL on every web server. The lesson's example script (download below) compares two scan results the same way every time.

## Try it

In the [practice scan console](console.html):

1. Open **Scans > Scan Results** and the newest weekly result. Click LAB-WEB01's row to see its findings in that result.
2. Open plugin 104743 and plugin 42873 for LAB-WEB01: port and evidence.
3. On **Lab servers**, read LAB-WEB01's TLS 1.0 and Triple DES lines.

## Example

The closing note:

```text
LAB-WEB01 (10.10.20.21): TLS 1.0 and 3DES turned off in SCHANNEL, restarted Sunday 01:10.
Before: scan result 1205   After: scan result 1207 (credentialed, same policy)
Plugin  Name                         Before  After  Status
42873   SWEET32 (3DES)               yes     no     FIXED
104743  TLS 1.0                      yes     no     FIXED
900230  LabZip < 24.07               yes     yes    STILL OPEN (separate fix, Day 10 line 2)
LAB-WEB02 still has 42873 and 104743: next step in this ticket, its own re-scan.
```

## Lab

1. Find the newest weekly scan result, and LAB-WEB01's medium-and-up findings in it. Note the result ID: that's your "before".
2. Read plugins 104743 and 42873 on LAB-WEB01: port and evidence.
3. Get the fix made: on **Lab servers**, turn off TLS 1.0 and 3DES on LAB-WEB01 (on a real server, in a window, with a restart).
4. Re-scan LAB-WEB01 only, with the credentialed policy (Day 7), and note the new scan result ID.
5. Open the new result and use **Compare with** to compare it with your "before" result. Which plugins are FIXED, and what's STILL OPEN?
6. Why didn't today's change touch the LabZip finding?
7. Write the closing note in your notes: the before and after scan result IDs, the comparison, and that LAB-WEB02 still needs the same fix.

## Check yourself

1. Name the three checks before calling a finding fixed because it's missing from a scan.

    ??? question "Answer"
        The scan scanned the host, it was credentialed (if the finding needs credentials), and it used the same kind of policy.

2. Why compare scan results by plugin ID instead of counting findings?

    ??? question "Answer"
        Counts can stay the same while one finding is fixed and another appears. By plugin you see exactly what's fixed, still open and new.

3. What usually has to happen after an SCHANNEL change on a real server?

    ??? question "Answer"
        A restart, planned into a window.

4. What's the at-scale fix for SCHANNEL findings?

    ??? question "Answer"
        A group policy or configuration baseline that sets SCHANNEL on every web server, so new servers don't come back with the same findings.
