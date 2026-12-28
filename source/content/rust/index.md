# Rust: fast, safe command-line tools

Twenty self-paced lessons, a month of lunches: each about 20 to 25 minutes of reading and 25 to 50 minutes of lab.

**By the end** you can read and write small Rust programs, work with the compiler on ownership and borrowing instead of against it, handle errors properly, use and vendor crates, test your code, and ship a single `.exe` command-line tool. The last lesson builds a fast IIS log summary tool and times it against PowerShell and Python.

**Before Day 1:** some programming helps (PowerShell or Python is plenty). Rust asks more of you up front than a scripting language, and the lessons say so when they do.

## What this course is about

Rust compiles to a single, fast `.exe` that needs nothing installed to run, and its compiler stops whole classes of memory and threading bugs before the program ever runs. That makes it a good fit for tools you'll copy to many servers, for work over large logs, and for anything where speed or reliability matters. For a quick one-off job, PowerShell or Python is still quicker to write, and the lessons say when.

## The lab

Use a Windows lab machine or virtual machine with Rust installed from rustup and the Visual Studio Build Tools (Day 1 walks through it), never a production server. The examples use the made-up servers LAB-WEB01, LAB-WEB02, LAB-SQL01 and LAB-FS01, the addresses 10.10.20.x and 192.0.2.x, and the folder `C:\Lab`. The practice console on this site runs PowerShell, not Rust, so use a real Rust toolchain for these lessons. Each lesson's example files can be downloaded from the bottom of its page.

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
| 1 | [Why Rust, and setting it up on Windows](day-01.md) |
| 2 | [Cargo and your first program](day-02.md) |
| 3 | [Variables and types](day-03.md) |
| 4 | [Control flow](day-04.md) |
| 5 | [Functions](day-05.md) |
| 6 | [Ownership](day-06.md) |
| 7 | [Borrowing](day-07.md) |
| 8 | [Structs and methods](day-08.md) |
| 9 | [Enums and match](day-09.md) |
| 10 | [Error handling](day-10.md) |
| 11 | [Collections](day-11.md) |
| 12 | [Iterators and closures](day-12.md) |
| 13 | [Files and paths](day-13.md) |
| 14 | [Command-line arguments](day-14.md) |
| 15 | [Crates and dependencies](day-15.md) |
| 16 | [Modules and project structure](day-16.md) |
| 17 | [Traits and generics](day-17.md) |
| 18 | [Testing](day-18.md) |
| 19 | [Processes and the network](day-19.md) |
| 20 | [Capstone: a log summary tool](day-20.md) |
