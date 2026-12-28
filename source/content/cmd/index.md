# Command Prompt: the Windows command line

Ten self-paced lessons, each about 20 minutes of reading and 25 to 30 minutes of lab.

**By the end** you can find your way around any Windows machine from Command Prompt, copy and search files, troubleshoot the network, check services and permissions, read and write batch files, and know when to reach for PowerShell instead.

**Before Day 1:** nothing. No PowerShell is needed, though the last lesson connects the two.

## What this course is about

`cmd.exe`, the Command Prompt, has shipped with every version of Windows. You'll still meet it in recovery and setup screens, on a new Server Core install, in scheduled tasks, in vendor install notes, and in years of batch files someone else wrote. Many of its tools (`robocopy`, `icacls`, `netstat`, `nslookup`, `schtasks`) are programs that work the same from PowerShell, so they're worth knowing either way.

## The lab

Run the labs on a lab machine or virtual machine, never on a production server. The examples use the made-up servers LAB-WEB01, LAB-WEB02, LAB-SQL01 and LAB-FS01 and the folder `C:\Lab`; use your own lab machine's names where those don't exist. The practice console on this site runs PowerShell, not Command Prompt, so open a real Command Prompt for these lessons. Each lesson's example batch file can be downloaded from the bottom of its page.

## Boxes you'll see on the pages

!!! tip "Coming from PowerShell"
    How the same job looks in PowerShell, and the traps when you switch between the two.

!!! note "More than one way"
    Genuinely different tools for the same job, and when each fits best.

!!! warning "Security"
    What to watch for so the commands, and the data they touch, stay safe.

## Lessons

| Day | Lesson |
| --- | --- |
| 1 | [Command Prompt, and why you'll still meet it](day-01.md) |
| 2 | [Finding your way around](day-02.md) |
| 3 | [Files and folders](day-03.md) |
| 4 | [Reading and searching text](day-04.md) |
| 5 | [Network troubleshooting](day-05.md) |
| 6 | [System info, processes and services](day-06.md) |
| 7 | [Users, shares and permissions](day-07.md) |
| 8 | [Batch files, part 1](day-08.md) |
| 9 | [Batch files, part 2](day-09.md) |
| 10 | [From Command Prompt to PowerShell](day-10.md) |
