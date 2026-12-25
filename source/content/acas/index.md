# ACAS: scanning and compliance

Fifteen lessons, one per workday, each about 15 minutes of reading and 20 to 30 minutes of lab.

**By the end** you can run the right scan against an exact list of servers, prove it was credentialed, read the results the way an assessor does, fix and re-scan to verify, handle false positives and accepted risk through the proper process, and attach scan evidence to every ticket.

**Before Day 1:** the Sysadmin course helps (services, the registry and tickets), but isn't required: the main path is the web console.

## What this course is about

ACAS (Assured Compliance Assessment Solution) is the Department of Defense's scanning suite, built on Tenable products: **Tenable.sc** to plan scans and read results, **Nessus** scanners to do the scanning, and **Nessus Network Monitor** for passive monitoring. This course is about **using** it: scanning your servers, reading what it finds and fixing it. Running the ACAS servers themselves is a different job, for the people who administer them.

Each lesson works in the **Tenable.sc web console**, the way most people use ACAS: looking at vulnerabilities, running and reading scans, and making reports. Where the command line helps, an **Advanced** box at the end of the lesson shows the same job with the Tenable.sc REST API: on **RHEL** first (where the ACAS servers run), with `curl` and `jq`, then on **Windows** with PowerShell. You can skip every Advanced box and still finish the course.

## The lab

The labs use a **practice scan console** laid out like the Tenable.sc web console, with three made-up servers: LAB-WEB01, LAB-WEB02 and LAB-SQL01. Your account is `lab.test`, a Security Analyst. One page, **Lab servers**, stands in for changes made on the servers themselves (by you or the server team), so a re-scan has something to find. Open it any time from [Practice scan console](console.html), or from each lesson's guided lab, where every step ticks itself when you do it. Nothing leaves your browser.

The PowerShell in the Advanced boxes runs against a pretend Tenable.sc API at `https://lab-acas`, with the same made-up servers; your API keys are in the vault as `LabAcasApiKey`.

Everything in the labs is made up: the servers, the findings, every plugin ID above 900000, every CVE that starts `CVE-LAB`, every IAVA number and every score. The plugin IDs below 900000 (like 19506, Nessus Scan Information) and the way the console and the API work come from Tenable's public documentation. Your organization's ACAS will differ in its policies, roles and procedures: follow its rules where they differ from these lessons.

## Boxes you'll see on the pages

!!! abstract "Ticket it"
    What goes in the ticket at this step: scan IDs, plugin IDs, server names and the evidence.

!!! success "Name it"
    Where exact server names matter, and how to prove every one was scanned.

!!! warning "Security"
    What to watch for so the scanning, and the data it collects, stay safe.

??? example "Advanced: from the command line (RHEL first)"
    The same job with the Tenable.sc REST API: `curl` and `jq` on RHEL, then PowerShell on Windows. Optional.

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
