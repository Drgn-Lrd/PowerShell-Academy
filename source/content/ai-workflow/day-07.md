# Session 7: Building the habit

**Goal:** keep a small library of prompts that work, run a quick check before you paste anything, and know when an assistant is the wrong tool.

**Time:** about 35 minutes, including the exercise.

## Read

### From trick to habit

After six sessions you know where an assistant helps: explaining scripts, first drafts, ticket notes, and lists of causes to test. The time saved only adds up if you use it the same careful way every time, without having to think about the rules each time. Three small things make that happen: a prompt library, a pre-paste check, and a short list of times you don't use AI at all.

### A personal prompt library

A good prompt is worth keeping. When one gives you exactly what you wanted, save it with blanks where the details go. Keep the library in a place your organization allows, like a text file in your own documents or a page in your team's wiki, never inside the assistant's own history as the only copy.

A useful library has a handful of entries, each with:

| Part | Example |
| --- | --- |
| Name | Explain a script |
| When to use it | A script I didn't write, before I run it |
| The prompt, with blanks | "Explain this PowerShell script line by line for someone who knows the basics. Point out anything that changes a system, and anything that looks unsafe. Script: <SANITIZED SCRIPT>" |
| What to check after | Every cmdlet and parameter against `Get-Help` |

Start with the prompts from this course: explaining a script (Session 3), drafting a read-only report script with `-WhatIf` for anything that changes things (Session 4), the close-out note that keeps your server placeholders (Session 5), and the ranked list of causes with a read-only check for each (Session 6). Add your own as you find them, and delete the ones you stop using.

### The pre-paste check

Before anything goes into an assistant, run the same short check every time:

1. **Is this tool approved** for this kind of work, under your organization's policy?
2. **Have I removed** server names, addresses, user names, internal URLs, thumbprints and anything controlled or classified?
3. **Are there any secrets** in it: passwords, keys, tokens, connection strings?
4. **Is anyone's personal data** in it: names with details, contact information, HR or medical information?
5. **Have I read it myself**, top to bottom, after any automatic clean-up?

If any answer is wrong, fix it or don't paste. A script can help with steps 2 and 3, but step 5 is always you: automated checks only find the patterns someone thought of.

### When not to use AI

Some work goes faster and safer without an assistant:

- **Anything you can't sanitize** without losing the point, like a problem that's all about one specific server's configuration.
- **Facts you can look up directly.** `Get-Help`, the event log, the config file or Microsoft's documentation are the source; the assistant is a summary of what it remembers.
- **Decisions that are yours to own.** Whether to restart a production server, accept a risk or close a finding is a judgment for you and your approvers.
- **Security incidents.** Follow your incident process and talk to the people it names. Don't paste incident details into any tool that isn't part of that process.
- **When you're learning the basics.** If you're doing the PowerShell courses, type the commands yourself first. Use the assistant to explain what you got wrong, not to skip the practice.

### Keep checking your own results

Once a month, look back at a few things an assistant helped with. Did its answers hold up? Did you catch mistakes, and where? That tells you which prompts to keep, which to fix, and where to trust it less.

!!! warning "Security"
    A prompt library is safe only if every saved prompt is sanitized, with blanks instead of real details. Never save real server names, addresses or secrets in it, and keep it where your organization allows. Assistants and their settings change: check your organization's policy again when the tool or the policy changes.

## Try it

A script can do the boring part of the pre-paste check. This function looks for the most common things that shouldn't leave your machine, and tells you what it found:

```powershell
function Test-SafeToPaste {
    param([Parameter(Mandatory)][string]$Text)
    $checks = [ordered]@{
        'Server name'     = '\b[A-Z]{2,}-[A-Z]+\d+\b'
        'IP address'      = '\b\d{1,3}(\.\d{1,3}){3}\b'
        'Thumbprint'      = '\b[0-9A-F]{40}\b'
        'Domain account'  = '\b[a-z]+\\[a-z0-9._-]+\b'
        'Password or key' = '(password|pwd|secret|apikey|token)\s*[=:]'
        'Internal URL'    = 'https?://[a-z0-9-]+(\.[a-z0-9-]+)*\.(local|lan|internal|mil)\b'
    }
    $found = foreach ($name in $checks.Keys) {
        if ($Text -match $checks[$name]) {
            [pscustomobject]@{ Check = $name; Example = $Matches[0] }
        }
    }
    if ($found) { $found } else { 'Nothing found by the automatic checks. Read it yourself before pasting.' }
}

$draft = @'
Get-Service W3SVC -ComputerName LAB-WEB02 fails with access denied.
I'm signed in as lab\test. Connection string: Server=10.10.20.30;Password=Example1
'@
Test-SafeToPaste -Text $draft
Test-SafeToPaste -Text 'Get-Service W3SVC -ComputerName SERVER01 fails with access denied.'
```

The first draft fails four checks. The second passes, and the function still reminds you to read it yourself. Notice what it can't catch: a server name in a different naming style, a person's name, or a detail that's only sensitive because of what it's about.

## Exercise

1. Start your prompt library in a place your organization allows. Write three prompts you'll reuse at work, each with a name, when to use it, the prompt with blanks, and what to check after.
2. Write your own pre-paste checklist, starting from the five questions in the reading. Add anything your organization's policy requires.
3. Copy `Test-SafeToPaste` into your lab, and add one check for a pattern your team uses, like your own server naming style or a ticket system's URL.
4. Run it against a sanitized and an unsanitized version of the same text. Then find one sensitive detail it misses.
5. List three tasks in your own job where you won't use an assistant, and why.

## Check yourself

1. Where should your prompt library live?

    ??? question "Answer"
        Somewhere your organization allows, like your own documents or the team wiki, with blanks instead of real details. Not only inside the assistant's history.

2. Which step of the pre-paste check can a script never replace?

    ??? question "Answer"
        Reading it yourself. Automated checks only find the patterns someone thought of.

3. Name two situations where you shouldn't use an assistant.

    ??? question "Answer"
        Any two of: when you can't sanitize the problem without losing the point, facts you can look up at the source, decisions that are yours to own, security incidents, and basics you're still learning.

4. Why look back at what an assistant helped with each month?

    ??? question "Answer"
        To see which prompts and uses hold up, catch the kinds of mistakes it makes, and decide where to trust it less.
