# Day 13: False positives and accepted risk

**Goal:** tell a false positive from a leftover and from a real finding you can't fix yet, gather the evidence for each, and use the right process: fix, recast, or a risk acceptance request to the ISSM.

**Time:** about 15 minutes reading, 30 minutes lab.

## Read

### "It's a false positive"

People say it about findings they don't want to fix. Sometimes they're right. More often the finding is one of these:

| What it really is | Example | What to do |
| --- | --- | --- |
| **Real, fixable** | An old program really is installed. | Fix it. |
| **A leftover** | The program was removed, but its registry entry wasn't, and the plugin reads the version from there. | Clean up the leftover (that's a fix), and re-scan. |
| **Real, can't fix yet** | A vendor app needs the old component until its next release. | Ask the ISSM to accept the risk, for a limited time, with a plan (a POA&M, Day 14). |
| **A true false positive** | The plugin's detection is wrong for this server, and you can show why. | Ask for a recast or false-positive rule, with the evidence. |

The plugin output is where you start every time (Day 8): what did the scanner see, where, and how did it decide?

### Evidence

"It's not installed" isn't evidence. These are:

- The **path in the plugin output** doesn't exist on the server.
- The **version** the plugin reports differs from the real file's version, and you show both.
- The **service on that port** is something else, and you show what answers.
- The vendor's statement that this build has the fix, with a link to it.

Paste it as text in the ticket, with how you got it.

### Recast and accept risk

Tenable.sc has two kinds of rule, both reached from a finding's detail and listed under the analysis rules:

- A **recast risk rule** changes a finding's severity for a host (or many), for example to Info for a false positive.
- An **accept risk rule** hides a finding from the usual views, for a host and port, until a date.

Both need a reason in the comments, and both should expire.

**Only the ISSM approves a risk acceptance and creates the accept risk rule in Tenable.sc (Security Center).** That holds even when your role, or anyone else's, has the permission to do it: having the button isn't the same as having the authority. Your part is the request: the finding, your evidence, why it can't be fixed yet, what reduces the risk meanwhile, the end date you're asking for, and the plan. The ISSM decides, sets the final date, creates the rule, and gives you the rule ID for the ticket. Many sites route recasts through the ISSM too: follow yours.

In the practice console, **Accept risk…** on a finding refuses for your account and offers **Write the request** instead. The lab ISSM answers in a few seconds (at work, in their own time): approved, or changes asked.

A rule never fixes anything. It records a decision. An accepted risk with no end date and no plan is just a hidden finding.

!!! abstract "Ticket it"
    For a false positive or leftover: the plugin output, your evidence, and the fix or rule. For a risk acceptance: the request you sent the ISSM (why it can't be fixed now, what reduces the risk meanwhile, the end date asked for, the plan or POA&M), then the ISSM's decision. When the ISSM approves, record the rule ID and the final end date they give you; the ticket number goes in the rule's comments.

!!! success "Name it"
    Rules are per host and port. An approval for LAB-SQL01 port 1433 says nothing about any other server. Ask for exactly the hosts and ports you mean, and check the ISSM's rule names them.

!!! warning "Security"
    Never create an accept risk rule yourself, even if your role allows it: only the ISSM does. And never ask for one, or recast a finding, just to make a report or a dashboard look better. Assessors read the rules, their reasons and their dates. When a rule expires, the finding comes back: that's the point.

??? example "Advanced: from the command line (RHEL first)"
    The command line is for reading here, never for creating an accept risk rule: that's the ISSM's.

    **On RHEL**, the evidence for the request, and a check that the ISSM's rule is in place afterward:

    ```bash
    # The finding and its plugin output, for the request
    acas analysis -X POST -H 'Content-Type: application/json' -d '{
      "type": "vuln", "sourceType": "cumulative",
      "query": { "type": "vuln", "tool": "vulndetails", "filters": [
        { "filterName": "pluginID", "operator": "=", "value": "57582" },
        { "filterName": "dnsName",  "operator": "=", "value": "lab-sql01.lab.local" } ] }
    }' | jq -r '.response.results[] | "\(.dnsName) \(.ip) port \(.port)\n\(.pluginText)"'

    # After the ISSM approves: the accept risk rules, who made them and when they end
    acas acceptRiskRule | jq -r '.response[] |
        [.plugin.id, .hostValue, .port, .user.username, (.expires | tonumber | todate), .comments] | @tsv'
    ```

    **On Windows**, the evidence on the server for a suspected leftover:

    ```powershell
    Invoke-Command -ComputerName LAB-SQL01 -ScriptBlock {
        Test-Path -Path 'C:\Program Files\LabReader'
        Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\LabReader' -ErrorAction SilentlyContinue |
            Select-Object -Property DisplayName, DisplayVersion, InstallLocation
    }
    ```

    The lesson's example script (download below) builds the request text from the finding and saves it for the ISSM; it never creates the rule.

## Try it

In the [practice scan console](console.html):

1. Open plugin 900301 (LabReader) for LAB-SQL01. Where did the scanner get the version? (Read the last line of the output.)
2. Check **Lab servers** for LAB-SQL01's LabReader line. Is the program there? Is its uninstall entry?
3. Open plugin 57582 (self-signed certificate) on LAB-SQL01 and click **Accept risk…**. Read what it says.
4. Open **Analysis > Accept and recast rules**. Who created each rule there?

## Example

The risk acceptance request for the ISSM:

```text
Finding:   57582 SSL Self-Signed Certificate, LAB-SQL01 (10.10.20.31), port 1433
Ticket:    4821
Why not now:     SQL Server uses the certificate it made itself. A certificate from the lab CA
                 needs a change window and an app restart: the quarterly window, in about 8 weeks.
Meanwhile:       only the application servers connect to 1433, from inside the lab network.
Evidence:        plugin output (CN=SSL_Self_Signed_Fallback); database team's note of the plan.
Until:           the day after the quarterly window. POA&M entry to match (Day 14).
```

## Lab

1. Read plugin 900301's output on LAB-SQL01. Where did the scanner get the version?
2. Check the server on **Lab servers**: is the program there? Is its uninstall entry?
3. Decide: false positive, leftover, real-fixable or can't-fix-yet? Write your evidence in your notes as you would in the ticket.
4. Get the leftover cleaned up (on **Lab servers**, remove the leftover entry), make sure LAB-SQL01 is scanned at its address now (Day 3), re-scan it, and check 900301 is gone.
5. Read plugin 57582 on LAB-SQL01 and the database team's message (**Lab servers › Messages**). Why is it real, and what's the real fix?
6. Click **Accept risk…** on it, then **Write the request**: the ticket number, why it can't be fixed yet, what reduces the risk, the evidence and an end date. Send it to the ISSM.
7. Once the ISSM has approved it, find the rule under **Accept and recast rules**. Who created it, and when will the finding come back?

## Check yourself

1. The plugin reports a version from the registry, but the program's folder is gone. What is it, and what's the fix?

    ??? question "Answer"
        A leftover: the uninstall entry wasn't removed. The fix is to remove the leftover entry (with a ticket) and re-scan, not to call it a false positive.

2. What's the difference between a recast rule and an accept risk rule?

    ??? question "Answer"
        A recast changes the finding's severity. An accept risk hides it from the usual views until a date. Both record a decision; neither fixes anything.

3. Name two kinds of evidence for a false positive.

    ??? question "Answer"
        Any two: the path in the output doesn't exist; the real file version differs from the reported one; something else answers on that port; the vendor's statement that this build is fixed.

4. Why must an accepted risk have an end date?

    ??? question "Answer"
        So the decision is reviewed and the finding comes back if the plan slipped. Without one, it's just a hidden finding.

5. Your role in Tenable.sc has the Accept Risk permission. Should you create the rule for a finding your team can't fix yet?

    ??? question "Answer"
        No. Only the ISSM approves a risk acceptance and creates the rule, even when others have the permission. You send the ISSM the request with the evidence, the mitigation, the end date asked for and the plan, then record the ISSM's decision and rule ID in the ticket.
