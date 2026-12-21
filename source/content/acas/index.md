# ACAS: scanning and compliance

Fifteen lessons, one per workday, each about 15 minutes of reading and 25 to 35 minutes of lab.

**By the end** you can run the right scan against an exact list of servers, prove it was credentialed, read the results the way an assessor does, fix and re-scan to verify, handle false positives and accepted risk through the proper process, and attach scan evidence to every ticket.

**Before Day 1:** finish the Sysadmin course, or be comfortable with remoting, the registry, services and Redmine tickets from it.

## What this course is about

ACAS (Assured Compliance Assessment Solution) is the Department of Defense's scanning suite, built on Tenable products: **Tenable.sc** to plan scans and read results, **Nessus** scanners to do the scanning, and **Nessus Network Monitor** for passive monitoring. This course is about **using** it: scanning your servers, reading what it finds and fixing it. Running the ACAS servers themselves is a different job, for the people who administer them.

Each lesson shows the same job three ways where it can: in the Tenable.sc web console (the click way), with PowerShell and the Tenable.sc REST API (the command way), and across every server in a list (the at-scale way). The API isn't a replacement for the console. It's how you turn "check the scan for these servers" into something you can repeat, and attach to a ticket.

## The lab

The labs use a pretend Tenable.sc at `https://lab-acas` that answers the same kinds of REST requests the real one does, scanning the lab servers LAB-WEB01, LAB-WEB02 and LAB-SQL01. Your account is `lab.test`, a Security Analyst, and your API keys are in the vault as `LabAcasApiKey`.

Everything in the labs is made up: the servers, the findings, every plugin ID above 900000, every CVE that starts `CVE-LAB`, every IAVA number and every score. The plugin IDs below 900000 (like 19506, Nessus Scan Information) and the way the API works come from Tenable's public documentation. Your organization's ACAS will differ in its policies, roles and procedures: follow its rules where they differ from these lessons.

## Boxes you'll see on the pages

!!! example "Three ways"
    The same job in the web console, with the API, and at scale.

!!! abstract "Ticket it"
    What goes in the ticket at this step: scan IDs, plugin IDs, server names and the evidence.

!!! success "Name it"
    Where exact server names matter, and how to prove every one was scanned.

!!! info "Automate it"
    Where a check you'd do by hand can be scripted, and why that's worth it.

!!! warning "Security"
    What to watch for so the scanning, and the data it collects, stay safe.

## Lessons

| Day | Lesson |
| --- | --- |
| 1 | [What ACAS is and what it isn't](day-01.md) |
| 2 | [Finding your way around Tenable.sc](day-02.md) |
| 3 | [Asset lists by exact name](day-03.md) |
| 4 | [Scan policies and plugins](day-04.md) |
| 5 | [Credentialed scans](day-05.md) |
| 6 | [Proving the scan was credentialed](day-06.md) |
| 7 | [Running and scheduling scans](day-07.md) |
| 8 | [Reading results like an assessor](day-08.md) |
| 9 | [Filters and the analysis tools](day-09.md) |
| 10 | [Patches, IAVMs and what to fix first](day-10.md) |
| 11 | [STIG compliance scans](day-11.md) |
| 12 | [Fix, re-scan, verify](day-12.md) |
| 13 | [False positives and accepted risk](day-13.md) |
| 14 | [Reports, dashboards and POA&Ms](day-14.md) |
| 15 | [Capstone: a new IAVA from notice to proof](day-15.md) |
