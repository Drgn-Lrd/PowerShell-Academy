# ACAS: scanning and compliance

**Tools:** ACAS (Assured Compliance Assessment Solution), the DoD's suite built on Tenable products: Tenable.sc (formerly SecurityCenter) to plan scans and read results, Nessus scanners to do the scanning, and Nessus Network Monitor for passive monitoring. This course is about **using** it through the Tenable.sc web console to look at vulnerabilities, run and read scans, and make reports, not administering the ACAS servers (which usually run on RHEL). Optional Advanced boxes show the same jobs from the command line: RHEL first, then Windows.

**By the end:** you can run the right scan against an exact list of servers, prove it was credentialed, read the results the way an assessor does, fix and re-scan to verify, handle false positives through the proper process, and attach scan evidence to every ticket.

Built from public Tenable documentation and DISA guidance. The labs use a practice scan console laid out like Tenable.sc. Every host, finding and result in the labs is made up. Best taken after the Sysadmin course.

## Day 1: What ACAS is and what it isn't
- **Covers:** the parts (Tenable.sc, Nessus scanners, Nessus Network Monitor) and who runs each; what scanning finds and what it can't; vulnerability scans versus compliance (STIG) scans; why the scan, not the patch console, is what an assessor trusts.
- **Lab:** in the practice scan console, find your role and group and the newest scan result, and list who you'd ask for access to each part.

## Day 2: Finding your way around Tenable.sc
- **Covers:** dashboards, the Scan Results list, Analysis (vulnerabilities, hosts), repositories and what your role can see; the difference between active scan results and passive data.
- **Lab:** find the newest scan result for the lab servers, and the five most severe findings on one host.

## Day 3: Asset lists by exact name
- **Covers:** static and dynamic asset lists, by IP and by DNS name; why "the web subnet" is not a scope you can check off and an exact list is; keeping the list in step with the server inventory from the Sysadmin course.
- **Lab:** build an asset list from the lab server list and find the server that's in the inventory but missing from the scan scope.

## Day 4: Scan policies and plugins
- **Covers:** what a plugin is, plugin families, scan templates and policies, which policy for which job (discovery, full vulnerability, compliance), and why you don't edit the shared policies.
- **Lab:** compare two scan policies and say which plugin families each runs.

## Day 5: Credentialed scans
- **Covers:** why an uncredentialed scan misses most of what matters; the Windows account and settings a credentialed scan needs (admin rights, SMB, the remote registry, WMI); how credentials are stored in Tenable.sc, never in a script.
- **Lab:** find the scan's evidence of a registry problem, check each lab server's Remote Registry, and get the one that would make the scan fail fixed.

## Day 6: Proving the scan was credentialed
- **Covers:** the scan information plugin (19506) and what it says about credentials; the plugins that report authentication success and failure; why a scan with failed credentials can look clean when it isn't.
- **Lab:** read the scan information for three lab hosts and find the one whose local checks didn't run.

## Day 7: Running and scheduling scans
- **Covers:** launching an active scan, scheduling it, scan windows and blackout periods, scanning one host after a fix, and telling the server owners before you scan.
- **Lab:** set up a scan of the lab asset list for a maintenance window, and a one-host re-scan for after a fix.

## Day 8: Reading results like an assessor
- **Covers:** severity, CVSS and VPR scores, the plugin output that says exactly what was found and where, first seen and last seen, and how to read a finding without guessing.
- **Lab:** for three findings, write in one line what was found, on which host, and the evidence the plugin gives.

## Day 9: Filters and the analysis tools
- **Covers:** filtering by severity, plugin, host, exploit available and age; the vulnerability summary, list and detail views; exporting results for a ticket.
- **Lab:** find every critical and high finding older than 30 days on the lab servers, and export it.

## Day 10: Patches, IAVMs and what to fix first
- **Covers:** how findings map to missing patches, DoD IAVM notices (IAVA, IAVB) and their due dates, and turning a finding list into a fix list by server.
- **Lab:** group the lab findings by the patch that fixes them, and order the fix list by IAVM due date.

## Day 11: STIG compliance scans
- **Covers:** SCAP and audit files, DISA STIG benchmarks for Windows Server, IIS and SQL Server, passed, failed and manual checks, and how compliance results relate to the baseline lesson in the Sysadmin course.
- **Lab:** read a compliance result for one lab server, get its failed checks fixed, and prove it with a compliance re-scan.

## Day 12: Fix, re-scan, verify
- **Covers:** the loop: ticket, fix (patch or setting), re-scan the host, confirm the finding is gone (not just that the scan ran), and close with the scan as proof.
- **Lab:** fix two findings on a lab server and prove both with a re-scan, by plugin ID.

## Day 13: False positives and accepted risk
- **Covers:** when a finding is wrong, when it's real but can't be fixed yet, the recast and accept-risk rules and who approves them, and why "it's a false positive" needs evidence.
- **Lab:** write up one false positive with evidence, and one finding for a risk acceptance request.

## Day 14: Reports, dashboards and POA&Ms
- **Covers:** reports for managers and for system owners, trend dashboards, and how scan results feed a Plan of Action and Milestones; the numbers people ask for and where they come from.
- **Lab:** build a one-page report of open findings by server and age for the lab.

## Day 15: Capstone
- **Run:** a new vulnerability notice arrives. Find every affected lab server by exact name, open the ticket, run a credentialed scan, prove it authenticated, fix the findings, re-scan to verify, handle the one that can't be fixed yet, and close with scan evidence a coworker or an assessor could check.
