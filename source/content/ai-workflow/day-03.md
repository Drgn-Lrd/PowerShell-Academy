# Session 3: Reading and explaining scripts

**Goal:** use an assistant as a study partner: get a script explained line by line, ask good follow-up questions, and check the explanation against what the code really does.

**Time:** about 35 minutes, including the exercise.

## Read

### The best first use of AI for admins

Reading scripts is where an assistant helps most and risks least. You're not running anything it wrote. You're asking it to explain something you already have, and you can check every claim against the code and against `Get-Help`.

It's also how the PowerShell courses stick. When a script uses something you haven't met yet, ask.

### Ask for the explanation you need

Vague questions get vague answers. Say what you want, at what depth, for whom:

```text
Explain this PowerShell script line by line for someone who has done a month of
PowerShell. For each line, say what it does and why it might be written that way.
Point out anything that changes the system, and anything that could fail.

<sanitized script here>
```

Good follow-ups:

- *"What does `$using:` mean on line 14?"*
- *"Why is there a `-ErrorAction Stop` here but not there?"*
- *"Rewrite line 20 without the aliases so I can read it."*
- *"What happens if the server list is empty?"*
- *"Which lines would I need to change to run this against a different folder?"*

### Check the explanation

The explanation can be wrong, especially about details. Three quick checks:

1. **Compare with the comments.** If the script has good comments, they're a second opinion written by a person who knew what they meant.
2. **Check every cmdlet and parameter it mentions** with `Get-Help`. "This parameter makes it recursive" is easy to verify.
3. **Run the read-only parts in the lab** and see if the output matches what the explanation said.

When the explanation and the code disagree, the code wins. Ask the assistant about the disagreement: it's usually where you learn the most.

### Reading other people's style

Assistants are good at translating style. Paste a dense one-liner full of aliases and ask for it in full: `gci -r | ? {$_.Length -gt 1mb} | % {$_.FullName}` becomes the readable `Get-ChildItem -Recurse | Where-Object ...` version. That's exactly the skill the "Same command, different spelling" boxes build, with a helper.

!!! warning "Security"
    Sanitize before you paste (Session 2). A script often holds more real detail than you notice: server names in comments, paths, account names, sometimes a password someone left in. Read it first.

## Try it

Check an explanation an assistant gave. Suppose it said: *"`-Filter` and `Where-Object` do the same thing here, but `-Filter` is faster because the file system does the filtering."* Check it:

```powershell
Get-Help -Name Get-ChildItem -Parameter Filter
Measure-Command { Get-ChildItem -Path C:\Windows -Recurse -Filter *.log -ErrorAction SilentlyContinue }
Measure-Command { Get-ChildItem -Path C:\Windows -Recurse -ErrorAction SilentlyContinue | Where-Object Extension -eq '.log' }
```

## Exercise

1. Take a script from PowerShell Month 1 (the Day 17 or Day 20 example works well). It already uses made-up names.
2. Ask your approved assistant to explain it line by line, at your level.
3. Compare its explanation with the comments in the script. Mark every place they agree, and every place they don't.
4. Check two cmdlets or parameters it mentioned with `Get-Help`.
5. Ask it one "what happens if" question (an empty list, a server that doesn't answer) and check the answer by running the read-only part in the lab.
6. Ask it to rewrite one aliased one-liner from the Beginner course in full. Is the full version right?

## Check yourself

1. Why is explaining scripts a low-risk use of AI?

    ??? question "Answer"
        You're not running anything it wrote, and every claim can be checked against the code, the comments and `Get-Help`.

2. When the explanation and the code disagree, which wins?

    ??? question "Answer"
        The code. Then ask about the disagreement, because it's usually where you learn something.

3. What should a good request for an explanation include?

    ??? question "Answer"
        What you want explained, at what depth, for what level of reader, and what to point out (changes to the system, things that could fail).
