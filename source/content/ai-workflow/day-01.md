# Session 1: What AI is good and bad at

**Goal:** know where an AI assistant saves you real time, where it fails, and the one habit that keeps its mistakes out of your work: check before you trust.

**Time:** about 30 minutes, including the exercise.

## Read

### What an assistant is

An AI assistant is a program that writes text by predicting what's likely to come next, based on a huge amount of text it learned from. That makes it very good at producing text that *sounds* right. Most of the time, it also *is* right. Sometimes it isn't, and it sounds exactly as confident either way.

Everything in this course follows from that one fact.

### Where it saves real time

| Job | Why it works |
| --- | --- |
| **Explaining code** | "What does this line do?" is answered in seconds, in plain words, at whatever depth you ask for. |
| **First drafts** | A script outline, a ticket note, an email: a draft to edit is faster than a blank page. |
| **Summaries** | A long log, a vendor's release notes, a thread of emails, cut down to what matters. |
| **Rewording** | Making a rough note clear, shorter, or friendlier for a different reader. |
| **Ideas and checklists** | "What should I check before changing a certificate on IIS?" gives you a list to compare with your own. |

### Where it fails

| Failure | What it looks like |
| --- | --- |
| **Made-up commands and parameters** | `Get-IISCertificateBinding -Expired` looks like a real cmdlet and isn't. A real cmdlet with a parameter it doesn't have is even easier to miss. |
| **Outdated facts** | It learned from text up to a date. Newer versions, changed defaults and new security advice may be missing. |
| **Confident wrong answers** | No warning sign, no hesitation. The wrong answer reads just like the right one. |
| **Your environment** | It doesn't know your servers, your policies, your naming or your history, unless you tell it, and Session 2 limits what you may tell it. |
| **Context it was never given** | Ask a vague question, get a generic answer that may not fit your situation at all. |

### Check before you trust

The habit that makes AI safe to use: **treat every answer as a draft from a fast, well-read colleague who has never seen your environment and sometimes makes things up.** You'd check that colleague's work. Check the assistant's.

For PowerShell, checking is quick, because PowerShell documents itself:

```powershell
Get-Command -Name Get-NetIPAddress
Get-Help -Name Get-NetIPAddress -Parameter AddressFamily
```

If `Get-Command` can't find it, the command doesn't exist (or isn't installed). If `Get-Help -Parameter` can't find the parameter, the parameter doesn't exist. Thirty seconds of checking beats an afternoon of "why doesn't this work?".

!!! warning "Security"
    An assistant's script can be wrong in ways that do damage: the wrong path in a delete, a missing `-WhatIf`, a loop over more servers than you meant. Never run AI-written code you haven't read and understood, and run it in the lab first, with `-WhatIf` where it changes things. Sessions 2 and 4 cover this properly.

## Try it

Checking a command an assistant suggested. Pretend it told you to use these:

```powershell
Get-Command -Name Get-NetIPAddress
Get-Command -Name Get-NetIPConfigurationDetail
Get-Help -Name Get-Service -Parameter ComputerName
Get-Help -Name Get-Service -Parameter Server
```

One command is real and one isn't; one parameter is real and one isn't. The help tells you which.

## Exercise

1. Ask your organization's approved AI assistant: *"Give me a PowerShell command that lists the services set to start automatically that aren't running."*
2. For every command in the answer, run `Get-Command` on it. For every parameter, run `Get-Help <command> -Parameter <name>`.
3. Run the command in the lab. Does it do what was asked?
4. Ask a follow-up that needs knowledge of your environment, like *"Which of our servers run IIS?"* Notice that it can't know, and how it answers anyway.
5. Write down one thing the assistant did well and one thing you had to check or fix.

## Check yourself

1. Why does an assistant sound equally confident when it's wrong?

    ??? question "Answer"
        It writes text that's likely to come next, not text it has checked. A wrong answer is written the same way as a right one.

2. Name three jobs where an assistant reliably saves time.

    ??? question "Answer"
        Any three of: explaining code, first drafts, summaries, rewording, ideas and checklists.

3. How do you check whether a cmdlet and its parameters are real?

    ??? question "Answer"
        `Get-Command <name>` for the cmdlet, and `Get-Help <name> -Parameter <parameter>` for each parameter.
