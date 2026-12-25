# Day 11: STIG compliance scans

**Goal:** read a compliance scan's results, find the failed checks on a server, get them fixed, and prove it with a compliance re-scan.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### STIGs, SCAP and audit files

A **STIG** (Security Technical Implementation Guide) is DISA's configuration standard for a product: Windows Server 2022, IIS 10, SQL Server 2022 and many more each have one. Each STIG is a list of **checks**, and each check says what to look at, what the right value is, and how to fix it. Real STIG checks have IDs like `WN22-SO-000070`, a vulnerability ID (`V-`) and a severity category: **CAT I** (high), **CAT II** (medium), **CAT III** (low).

ACAS checks STIG settings with a compliance scan: a policy that runs **audit files** (Tenable's format) or **SCAP** content (the government's standard format) against each server. It needs credentials, like any check that reads settings.

Not every check can be scanned. Some need a person to look ("is there a documented procedure for..."); those are **manual** checks, and they're recorded in the system's checklist with **STIG Viewer**, not by ACAS.

### Reading the results

In **Analysis > Vulnerabilities**, set **Plugin type** to **Compliance**. Each check shows up as its own result:

- **Passed:** the setting matches (it shows as Info).
- **Failed:** it doesn't. The output shows the **remote value** (what the server has) and the **policy value** (what the STIG wants).
- **Warning** or **manual:** the scan couldn't decide; someone has to look.

The checks in the lab are made up and labeled `LABSTIG-`; they show the idea without copying any real STIG.

### Fix it the right way

A failed setting on one server is usually a symptom: the group policy didn't apply, or the server was built from an old image. Get the server fixed, then ask why it was wrong. If the right fix is a group policy change, that's the at-scale way, and it's someone's change to make with its own ticket.

Some fixes need a restart (removing a Windows feature like SMB 1.0, for example). Plan them into a window.

This is the same idea as the Sysadmin course's baseline lesson (Day 10), with ACAS doing the checking.

!!! abstract "Ticket it"
    The check ID and title, each server by name with its remote value before, the change and how it was made, any restart, and the compliance scan result after, showing PASSED for each server.

!!! success "Name it"
    Compliance is per server. "We fixed the inactivity limit" means each server by name now shows PASSED in a compliance scan result.

!!! warning "Security"
    Don't turn a STIG setting off to make an application work without going through your organization's process: that's a deviation, and it needs approval and a record. And don't fix settings locally on a server that gets them from group policy: the policy will put them back, or worse, hide that the policy is wrong.

??? example "Advanced: from the command line (RHEL first)"
    **On RHEL**, the failed compliance checks: compliance results with the word FAILED in their output.

    ```bash
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative",
      "query": { "type": "vuln", "tool": "vulndetails",
                 "filters": [ { "filterName": "pluginText", "operator": "=", "value": "[FAILED]" } ] }
    }' | jq -r '.response.results[] | [.dnsName, .pluginName,
        (.pluginText | capture("Remote value: (?<r>.*)").r), (.pluginText | capture("Policy value: (?<p>.*)").p)] | @tsv'
    ```

    **On Windows**, the fixes on the server itself, previewed first:

    ```powershell
    # LABSTIG-0020: Do not display last user name = 1
    Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
        Set-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name DontDisplayLastUserName -Value 1
    }
    # LABSTIG-0030: remove SMB 1.0 (needs a restart: plan it into a window)
    Uninstall-WindowsFeature -Name FS-SMB1 -ComputerName LAB-SQL01 -WhatIf
    ```

    The click way on the server is **Local Security Policy** (`secpol.msc`): Security Options › **Interactive logon: Don't display last signed-in**. The at-scale way is the group policy for the server's OU. The lesson's example script (download below) turns the failed checks into a checklist.

## Try it

In the [practice scan console](console.html), **Analysis > Vulnerabilities**:

1. Set **Plugin type** to **Compliance** and use the **Vulnerability List**. Which checks passed and which failed, and on which addresses?
2. Open the failed LABSTIG-0020 finding. What are the remote value and the policy value?
3. Look at the address it's on. Is that LAB-SQL01's address now? (Day 3.)

## Example

The compliance part of the ticket:

```text
LAB-SQL01 (10.10.20.31), STIG audit policy 23
Check          Before (result 1095, at old address)    Change                         After (result 1209)
LABSTIG-0020   FAILED, remote value 0                  DontDisplayLastUserName = 1     PASSED
LABSTIG-0030   FAILED, FS-SMB1 installed               FS-SMB1 removed, restarted      PASSED
LABSTIG-0010   PASSED                                  none                           PASSED
At scale: the group policy for the SQL servers' OU sets both. Ticket 4830 for the policy owner.
```

## Lab

1. List the failed compliance checks. Which server has them, and when was it last scanned?
2. Read LABSTIG-0020's output. What's the remote value and the policy value?
3. Fix the asset list so LAB-SQL01 is scanned at its address now (Day 3).
4. Get both failed checks fixed on LAB-SQL01: on **Lab servers**, set **Don't display last user name** to 1 and remove **SMB 1.0** (a restart: on a real server this waits for a window).
5. Re-scan LAB-SQL01 with the **compliance** policy: add an on-demand scan with **Lab - DISA STIG audit**, the credential, and LAB-SQL01 as its only target, then launch it.
6. Open the new result's compliance findings. Is anything still failing?
7. Write the ticket note in your notes, with the click way and the at-scale way you'd use on a real network for each check.

## Check yourself

1. What's the difference between a passed, a failed and a manual check?

    ??? question "Answer"
        Passed matches the policy value; failed doesn't, and shows the remote and policy values; manual can't be decided by a scan and needs a person, recorded in the checklist.

2. Why does a compliance scan need credentials?

    ??? question "Answer"
        It reads settings (registry, policies, features) that can only be seen by logging in.

3. Why might fixing a setting locally be the wrong fix?

    ??? question "Answer"
        If the server gets the setting from group policy, the policy will put it back, or the real problem (the policy not applying) stays hidden.

4. What's a STIG CAT I?

    ??? question "Answer"
        The highest severity category of STIG check.
