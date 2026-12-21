# Session 2: Rules first: what never goes in

**Goal:** know exactly what you may and may not put into an AI assistant, and how to clean up a script or log so it's safe to share.

**Time:** about 40 minutes, including the exercise.

## Read

### Why this session comes before everything else

Whatever you type or paste into an assistant leaves your hands. Depending on the tool, it may be stored, reviewed or used in ways you can't see. Once it's sent, you can't take it back. So the rules come before the tips.

### Rule 1: use only approved tools, and follow the policy

Use only the AI tools your organization has approved, in the way its policy says. Approval covers where the data goes, who can see it and how long it's kept. A free tool you found online has none of those answers.

If you're not sure whether a tool or a use is allowed, ask before you use it, not after.

### Rule 2: some things never go in

Never paste any of these into an assistant, approved or not, unless your policy says otherwise in writing:

| Never | Examples |
| --- | --- |
| **Secrets** | passwords, API keys, private keys, connection strings with credentials, tokens, recovery codes |
| **Real infrastructure details** | real server names, IP addresses, internal URLs and domain names, network layouts |
| **Controlled or classified information** | anything marked controlled, sensitive or classified, or that you'd need clearance or a need-to-know to see |
| **Personal data** | names with personal details, contact information, HR or medical information about anyone |
| **Certificate details** | real thumbprints, serial numbers, private key files |

When in doubt, leave it out. The assistant almost never needs the real value to help you.

### How to sanitize

**Sanitizing** means replacing real details with obvious placeholders before you share. Keep the shape (so the question still makes sense) and lose the facts.

| Real | Replace with |
| --- | --- |
| a real server name | `SERVER01`, `WEB01`, `SQL01` |
| an IP address | `10.0.0.1`, `192.0.2.10` (a range reserved for examples) |
| a domain or URL | `example.internal`, `https://app.example.internal` |
| a username | `user1`, `svc-account` |
| a thumbprint | `AAAA...` or `<THUMBPRINT>` |
| a password or key | delete it, or `<REDACTED>` |

Then **read the whole thing once more** before sending. Comments, file paths, error messages and log lines are where real names hide.

Keep your own mapping (`SERVER01` = the real name) on your side, so you can translate the answer back.

### What's usually fine

Generic questions are almost always fine: "How do I find expired certificates with PowerShell?", "What does `-ErrorAction Stop` do?", "Explain this regular expression." So is code you've sanitized, and course material like this site, which already uses made-up names.

!!! warning "Security"
    "It's an approved tool" doesn't mean "anything goes in". Approval sets where data may go; the never-list still applies inside an approved tool unless your policy explicitly says otherwise.

## Try it

PowerShell can help you sanitize. This replaces server names, IP addresses and thumbprint-like strings in a log line with placeholders:

```powershell
$line = 'Error on LAB-WEB01 (10.10.20.21): cert 1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D expired, user lab\test'
$line -replace 'LAB-[A-Z]+\d+', 'SERVER01' `
      -replace '\b\d{1,3}(\.\d{1,3}){3}\b', '192.0.2.10' `
      -replace '\b[0-9A-F]{40}\b', '<THUMBPRINT>' `
      -replace '\b[a-z]+\\[a-z0-9.-]+\b', 'DOMAIN\user1'
```

Automated replacement catches the patterns you thought of. It doesn't catch the ones you didn't, so always read the result yourself too.

## Exercise

1. Copy `C:\Lab\Scripts\Get-CertState.ps1` (or your Month 1 capstone) into a new file.
2. Sanitize it: replace every server name, path that names a real system, address, thumbprint and username with placeholders from the table. Keep a private list of what you replaced.
3. Read it again from the top, slowly, looking only for anything you missed. Check the comments.
4. Do the same for 20 lines of a real error log from your lab VM.
5. Swap with a colleague and check each other's sanitized files. Did either of you miss something?

## Check yourself

1. What does "approved tool" cover, and what doesn't it?

    ??? question "Answer"
        It covers where the data goes, who can see it and how long it's kept. It doesn't mean any data may go in: the never-list still applies.

2. Name four kinds of thing that never go into an assistant.

    ??? question "Answer"
        Any four of: secrets (passwords, keys), real server names and IP addresses, internal URLs, controlled or classified information, personal data, real certificate details.

3. Why read a sanitized file again by hand after using find-and-replace?

    ??? question "Answer"
        Automated replacement only catches the patterns you thought of. Real details hide in comments, paths and messages.
