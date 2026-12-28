# Python for Windows admins

Twenty self-paced lessons, a month of lunches: each about 20 to 25 minutes of reading and 25 to 45 minutes of lab.

**By the end** you can read and write Python scripts that work with files, folders, CSV, JSON, logs, other programs and web APIs, handle errors properly, package a script so others can run it, test it, and know when Python is a better fit than PowerShell. The last lesson builds a certificate expiry report for the lab servers.

**Before Day 1:** no programming is needed, though PowerShell experience helps, and every lesson points out where the two differ.

## What this course is about

Python is one of the most widely used languages in the world, and it's very good at the jobs that sit between systems: reading logs and reports, reshaping CSV and JSON, calling web APIs and gluing tools together. It runs the same on Windows and Linux, which makes it handy next to RHEL servers. It isn't a replacement for PowerShell on Windows: for services, event logs, IIS and Active Directory, PowerShell is still the better tool, and Day 17 shows how the two work together.

## The lab

Use a Windows lab machine or virtual machine with Python 3 from python.org (Day 1 walks through it), never a production server. The examples use the made-up servers LAB-WEB01, LAB-WEB02, LAB-SQL01 and LAB-FS01, the addresses 10.10.20.x and 192.0.2.x, and the folder `C:\Lab`. The practice console on this site runs PowerShell, not Python, so use a real Python for these lessons. Each lesson's example files can be downloaded from the bottom of its page.

## Boxes you'll see on the pages

!!! tip "Coming from PowerShell"
    How the same job looks in PowerShell, and the traps when you switch between the two.

!!! note "More than one way"
    Genuinely different tools for the same job, and when each fits best.

!!! warning "Security"
    What to watch for so your code, and the data it touches, stay safe.

## Lessons

| Day | Lesson |
| --- | --- |
| 1 | [Why Python, and setting it up on Windows](day-01.md) |
| 2 | [Values, variables and printing](day-02.md) |
| 3 | [Working with text](day-03.md) |
| 4 | [Lists and loops](day-04.md) |
| 5 | [Decisions](day-05.md) |
| 6 | [Dictionaries and sets](day-06.md) |
| 7 | [Functions](day-07.md) |
| 8 | [Reading and writing files](day-08.md) |
| 9 | [Folders and file housekeeping](day-09.md) |
| 10 | [Errors and exceptions](day-10.md) |
| 11 | [CSV and JSON](day-11.md) |
| 12 | [Scripts with arguments](day-12.md) |
| 13 | [Running other programs](day-13.md) |
| 14 | [Logs and regular expressions](day-14.md) |
| 15 | [Packages, pip and virtual environments](day-15.md) |
| 16 | [Talking to web services](day-16.md) |
| 17 | [Python and Windows](day-17.md) |
| 18 | [Dates, times and scheduling](day-18.md) |
| 19 | [Readable, tested code](day-19.md) |
| 20 | [Capstone: certificate expiry report](day-20.md) |
