# SQL Server troubleshooting

Fifteen lessons, one per workday, each about 15 to 20 minutes of reading and 30 to 40 minutes of lab.

**By the end** you can check a SQL Server's health from the outside, read its logs, fix connection, permission, space, job and blocking problems, back up and restore with confidence (to a point in time), deal with corruption, keep instances patched and hardened, and run one health check across every instance.

**Before Day 1:** finish the Sysadmin course (its SQL Server days especially), or be comfortable with `Invoke-Sqlcmd` and remoting.

## What this course is about

This is a course for the people who keep SQL Server running, not for developers: it's light on writing SQL. Most checks are short queries you'll reuse, run through PowerShell so they work the same on every instance and their output goes straight into the ticket. Everything uses SQL Server 2022 on Windows Server 2022, with the SqlServer PowerShell module.

## The lab

The labs use a pretend LAB-SQL01 with two instances: the default instance (SQL Server 2022, with the LabApp, LabReports and LabArchive databases) and LAB-SQL01\TOOLS (SQL Server 2019, on a fixed port). LAB-WEB01 and LAB-WEB02 are the web servers that use LabApp. The servers, databases, builds, errors and people are all made up, and the build numbers are examples: your team's approved builds are the ones that count.

## Boxes you'll see on the pages

!!! example "Three ways"
    The same job by clicking, with one command, and at scale across every server.

!!! abstract "Ticket it"
    What goes in the ticket at this step: server and instance names, settings before and after, and the evidence.

!!! success "Name it"
    Where exact server names matter, and how to prove every one was done.

!!! info "Automate it"
    Where a check you'd do by hand can be scripted, and why that's worth it.

!!! warning "Security"
    What to watch for so the work stays safe.

## Lessons

| Day | Lesson |
| --- | --- |
| 1 | [A SQL Server from the outside](day-01.md) |
| 2 | [Reading the logs](day-02.md) |
| 3 | [Connection problems](day-03.md) |
| 4 | [Logins, users and permissions](day-04.md) |
| 5 | [Backups that work](day-05.md) |
| 6 | [Restores you've practiced](day-06.md) |
| 7 | [Disk space and file growth](day-07.md) |
| 8 | [SQL Agent jobs](day-08.md) |
| 9 | [Blocking and slow queries, without writing queries](day-09.md) |
| 10 | [Index and statistics maintenance](day-10.md) |
| 11 | [Corruption and DBCC CHECKDB](day-11.md) |
| 12 | [Patching SQL Server](day-12.md) |
| 13 | [Hardening and compliance](day-13.md) |
| 14 | [Health checks at scale](day-14.md) |
| 15 | [Capstone: the order screens incident](day-15.md) |
