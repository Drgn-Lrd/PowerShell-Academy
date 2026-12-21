# IIS administration

Fifteen lessons, one per workday, each about 15 to 20 minutes of reading and 30 to 40 minutes of lab.

**By the end** you can build, secure, tune and troubleshoot IIS sites and app pools across several servers, keep load-balanced servers identical, rebuild a server from scripts, and prove every change per server.

**Before Day 1:** finish the Sysadmin course (its IIS days especially), or be comfortable with IIS Manager, remoting and the WebAdministration cmdlets.

## What this course is about

The Sysadmin course got a site running. This one goes deeper: how IIS really handles a request, where every setting comes from, HTTPS and authentication done properly, hardening, deploying the same thing to every server, logs and traces, performance, backups and rebuilds, and configuration kept in a data file instead of in people's heads. Everything uses IIS 10 on Windows Server 2022 with the tools built in: IIS Manager, appcmd and PowerShell.

## The lab

The labs use pretend servers: LAB-WEB01 and LAB-WEB02 (two web servers behind a load balancer, running the LabApp site), LAB-WEB03 (a clean server with IIS installed, for rebuilds), and LAB-SQL01 (LabApp's database). The names, addresses, certificates, apps and problems are all made up. A few steps need IIS Manager or a real browser: those say so, and you do them on your lab VM.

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
| 1 | [How IIS handles a request](day-01.md) |
| 2 | [applicationHost.config and web.config, in depth](day-02.md) |
| 3 | [App pools: identity, recycling and health](day-03.md) |
| 4 | [Bindings, host names and SNI at scale](day-04.md) |
| 5 | [HTTPS done properly](day-05.md) |
| 6 | [Authentication and authorization](day-06.md) |
| 7 | [Hardening IIS](day-07.md) |
| 8 | [URL Rewrite and ARR](day-08.md) |
| 9 | [Deploying sites to many servers](day-09.md) |
| 10 | [Logging and log analysis](day-10.md) |
| 11 | [Failed Request Tracing and deeper troubleshooting](day-11.md) |
| 12 | [Performance](day-12.md) |
| 13 | [Backup, restore and rebuild](day-13.md) |
| 14 | [IIS configuration as code](day-14.md) |
| 15 | [Capstone: LabShop on two servers](day-15.md) |
