# SQL Server troubleshooting

**Stack:** SQL Server 2022 on Windows Server 2022, with SSMS and the SqlServer PowerShell module.

**By the end:** you can check a SQL Server's health, find and fix the common problems, run and test backups and restores, and read the logs that explain what happened, with very little SQL coding. More advanced and more focused than the SQL days in the Sysadmin course.

Light on T-SQL: the queries are given, explained and reused. Best taken after the Sysadmin course (Days 15 and 16).

## Day 1: A SQL Server from the outside
- **Covers:** the services (engine, Agent, Browser), instances and ports, where the files live, SQL Server Configuration Manager, and what to check first when "the database is down".
- **Lab:** check services, ports and connectivity to a lab instance from another server.

## Day 2: Reading the logs
- **Covers:** the SQL Server error log, the Agent log, Windows event logs and the default trace; searching them with SSMS and `sp_readerrorlog`; what a normal startup looks like.
- **Lab:** find the cause of a planted startup failure from the logs alone.

## Day 3: Connection problems
- **Covers:** network, firewall, name resolution, encryption and certificates, SPNs and Kerberos, and the login errors (18456 and its states) that tell you which one.
- **Lab:** fix three planted connection failures, each from its error message.

## Day 4: Logins, users and permissions
- **Covers:** logins versus database users, orphaned users after a restore, roles and least privilege, and finding who has sysadmin.
- **Lab:** fix an orphaned user and remove an unneeded sysadmin, with the change in the ticket.

## Day 5: Backups that work
- **Covers:** full, differential and log backups, recovery models and what each allows, backup schedules, compression and encryption, and checking every database is covered.
- **Lab:** find the databases with no recent backup and fix the schedule.

## Day 6: Restores you've practiced
- **Covers:** restoring to a new name, to a point in time, and to another server; WITH MOVE, NORECOVERY and tail-log backups; how long a restore really takes.
- **Lab:** restore a lab database to a point in time just before a planted mistake.

## Day 7: Disk space and file growth
- **Covers:** data and log files, autogrowth settings, why a log file grows (and why shrinking it isn't the fix), tempdb, and finding what's using the space.
- **Lab:** find why a log file filled its drive and fix the cause, not just the symptom.

## Day 8: SQL Agent jobs
- **Covers:** job steps, schedules, owners and proxies, job history, alerts and operators, and why a job that fails quietly is dangerous.
- **Lab:** fix a failing job and set up an alert so the next failure is noticed.

## Day 9: Blocking and slow queries, without writing queries
- **Covers:** Activity Monitor, the built-in reports, blocking chains, `sp_who2` and DMV queries given ready to use, and when to call the developer.
- **Lab:** find the session blocking others in a planted problem and decide what to do about it.

## Day 10: Index and statistics maintenance
- **Covers:** what indexes and statistics are for, fragmentation, maintenance jobs and how often they need to run, and checking they ran.
- **Lab:** check the maintenance history on a lab instance and fix the gap.

## Day 11: Corruption and DBCC CHECKDB
- **Covers:** what corruption looks like, running and reading CHECKDB, what to do (and not do) when it finds errors, and why tested backups matter most here.
- **Lab:** run CHECKDB on a restored copy and read a planted error report.

## Day 12: Patching SQL Server
- **Covers:** cumulative updates, checking versions across instances, patch order with availability groups, and testing after a patch.
- **Lab:** report the version of every lab instance and plan an update.

## Day 13: Hardening and compliance
- **Covers:** the DISA SQL Server STIGs, surface area, auditing, encryption, and checking settings across instances with PowerShell.
- **Lab:** check a lab instance against five STIG items and fix the failures.

## Day 14: Health checks at scale
- **Covers:** one script for every instance: services, backups, jobs, disk, versions and errors, with PASS or FAIL per instance and results in the ticket.
- **Lab:** run a health check across the lab instances and post the results.

## Day 15: Capstone
- **Run:** an app reports errors: find the cause from the logs, fix it, restore what was lost to a point in time, verify with the app owner, and close the ticket with the evidence and the prevention step.
