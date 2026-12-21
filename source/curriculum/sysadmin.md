# SysAdmin for Full Stack

**Stack:** Windows Server 2022, SQL Server 2022, IIS 10, Redmine, and SolarWinds for monitoring (watching and responding to alerts, not administering SolarWinds).

**By the end:** you can run a change or fix a problem across many servers from ticket to close-out: do the work the right way for the job (click, command or at scale), document every change against exact server names, attach the evidence, and leave a ticket the next person can find and learn from.

**Ticketing:** the practices here work in any ticketing system. Each ticketing lesson also shows how to do it in Redmine, the tool in use.

**Everyday toolbox:** a few commands get used constantly, so they come up early (Day 1) and appear in labs throughout: `whoami` (which account am I running as?), `ping` and `Test-NetConnection` (does the server answer, and is the port open?), `ipconfig` (what's my address, gateway and DNS?), `nslookup` or `Resolve-DnsName` (does the name point where it should?), `hostname`, and `Get-Service` and `Get-WinEvent` for a first look at a problem. The older tools give text and the cmdlets give objects, and the course shows when each is handier.

Best taken after PowerShell Month 1. It can run alongside Month 2.

## Day 1: Three ways, and why tickets matter
- **Covers:** the click way, the command way and the at-scale way, and when each fits; the everyday toolbox (whoami, ping, ipconfig, nslookup and Test-NetConnection) used on every ticket; why good tickets and exact server names matter; how documenting well is a little tedious now but lowers your workload over time.
- **Lab:** read a sample incident where a missed server and a vague ticket turned a 10-minute fix into a day, and list what would have caught it.

## Day 2: A good ticket, in any system
- **Covers:** open the ticket before you start; one note at every change (what, where, when, result); status, assignee and watchers; closing with proof. In Redmine: issues, trackers, statuses, notes (journals), watchers and the Activity view.
- **Lab:** run a pretend change on a lab Redmine issue and leave a note at every step.

## Day 3: Exact server names, not groups or locations
- **Covers:** why "all the web servers" or "the east site" can't be checked off and exact names can; building a per-server checklist from a list file; ticking each name with its result; spotting the server that was missed.
- **Lab:** turn a vague request into a ticket with a per-server checklist, then run a check that reports pass or fail for every name on it.

## Day 4: Evidence: screenshots, scripts and logs
- **Covers:** attaching screenshots of errors, the PowerShell script you ran and its output or log; why the exact error text belongs in the note as text, not only in a picture. In Redmine: attaching files, pasting images, showing an attached image inline, and code blocks for commands and output.
- **Lab:** reproduce a planted error, capture a screenshot, and attach it with the script and log to a ticket.

## Day 5: Finding past fixes
- **Covers:** writing titles and notes so the next person can find them by symptom, error code or server; searching before you start; linking related tickets; turning a repeat fix into a how-to page. In Redmine: search, issue filters and saved queries, related issues, and the project wiki.
- **Lab:** search a seeded lab Redmine for an error, find the old fix, link the tickets, and write a wiki how-to.

## Day 6: Cause and effect
- **Covers:** recording the cause, not just "fixed on this server"; a simple timeline and "five whys"; what changed, what it caused, the fix and how to stop it happening again; when an analysis is worth it and when a short note is enough.
- **Lab:** write a cause-and-effect analysis for a planted fault and attach it to the ticket.

## Day 7: Windows Server 2022, three ways
- **Covers:** roles and features three ways: Server Manager, `Get-WindowsFeature` and `Install-WindowsFeature`, and DISM; checking what's installed on every server in a list.
- **Lab:** add a feature to a lab server all three ways, then report which lab servers have it, by name, in the ticket.

## Day 8: Services, processes and event logs
- **Covers:** `Get-Service` and `Get-Process` on many servers, `Get-WinEvent` with filters, and the common event IDs worth knowing (service crashes, unexpected shutdowns, failed logons).
- **Lab:** find why a planted service keeps stopping, using its event log entries, and note the event ID and text in the ticket.

## Day 9: Patching and reboots
- **Covers:** update state with `Get-HotFix`, finding pending reboots, a patch status table for every server, and planning reboots so nothing is missed.
- **Lab:** build a per-server patch and pending-reboot report for the lab and attach it to a patching ticket.

## Day 10: Security baseline, three ways
- **Covers:** checking and setting a baseline setting through the GUI, secpol and Group Policy, the registry and PowerShell; using the public STIGs and CIS benchmarks as reference; recording which servers pass.
- **Lab:** check two baseline settings on every lab server, fix one three ways, and note the result per server.

## Day 11: Moving files between servers
- **Covers:** the three ways to copy: drag and drop over a share, `Copy-Item` through a remote session, and robocopy for large or interrupted jobs (restartable mode, retries, logs, and why `/MIR` deserves care); verifying every file with `Get-FileHash` on both ends.
- **Lab:** push a large folder to two lab servers all three ways, interrupt the robocopy and resume it, then prove every copy matches by hash and attach the log to the ticket.

## Day 12: IIS 10 fundamentals
- **Covers:** sites, application pools and bindings in IIS Manager, with appcmd, and with PowerShell (`Get-IISSite`, `Get-IISAppPool`); what each piece does and where the settings live.
- **Lab:** create a lab site and app pool all three ways, then list the bindings of every site on two lab servers.

## Day 13: Certificates and HTTPS in IIS
- **Covers:** the certificate store, certreq, private key permissions and expiry tracking; HTTPS bindings and SNI; checking which certificate a site actually serves; why some apps also keep the thumbprint in config files, and how hand-typing a 40-character value into each one causes outages that a short script prevents.
- **Lab:** renew a lab site's certificate, bind it, prove the new one is served, and document each server in the ticket.

## Day 14: IIS troubleshooting
- **Covers:** reading IIS logs and HTTP status codes, Failed Request Tracing, and when to recycle an app pool instead of running iisreset.
- **Lab:** track down a planted 500 error from the logs, fix it, and note the cause and the log lines in the ticket.

## Day 15: SQL Server 2022 for admins
- **Covers:** SSMS next to the SqlServer PowerShell module (`Invoke-Sqlcmd`), connecting with encryption, and the everyday admin queries.
- **Lab:** run the same three checks in SSMS and with PowerShell against the lab SQL server, and compare.

## Day 16: SQL health checks and backups
- **Covers:** last backup times, disk space, failed SQL Agent jobs and logins; why a backup only counts once a test restore works.
- **Lab:** run a health check on the lab SQL server, restore a backup to a test name, and attach both results to the ticket.

## Day 17: Automating ticket notes
- **Covers:** scripts that write their own change log; attaching script output to tickets automatically. In Redmine: the REST API to create issues, add notes and upload attachments, with the API key kept out of the script.
- **Lab:** have your health check post its per-server results and log file to a lab ticket.

## Day 18: SolarWinds: from alert to fix
- **Covers:** reading dashboards and alerts, acknowledging an alert, checking a node's status and history; the loop from alert to ticket, investigate, change (noted), verify the alert clears, close. No SolarWinds administration.
- **Lab:** run the full loop on a planted fault, searching past tickets first.

## Day 19: One health check for every server
- **Covers:** one script that checks services, disk, certificates, IIS and SQL, and gives pass or fail per server by exact name; output that drops straight into a ticket.
- **Lab:** run the health check against every lab server and post the per-server results to a ticket.

## Day 20: Capstone
- **Run:** a simulated incident and fix on lab servers from start to finish: search for past tickets, open a ticket with an exact-name checklist, attach screenshots and the scripts you run, make the change the right way for the job, verify per server, write the cause and effect, and close with proof that a coworker could find and reuse.
