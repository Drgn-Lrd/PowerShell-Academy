# Session 5: Documentation and Redmine notes

**Goal:** turn your rough notes into clear ticket notes, close-out summaries and how-to pages, quickly, while keeping the exact server names and facts yours.

**Time:** about 35 minutes, including the exercise.

## Read

### Writing is where AI saves the most admin time

After a long change, the notes are scattered: a few lines in a text file, a transcript, some command output. Turning them into a clear ticket note takes time, and that's exactly when people write "done" and move on. An assistant is very good at the turning-into-prose part. You stay responsible for the facts.

### What you write, and what it writes

| You write (always) | It can draft |
| --- | --- |
| The exact server names, from your own list | The wording around them |
| What was actually done and found | A clear order and structure |
| The real results and error text | A short summary at the top |
| What's still left, and who has it | A friendlier version for a non-technical reader |

**The server list comes from you, never from the assistant.** It will happily write "applied to all web servers" when your notes listed four names; that's exactly the vague wording the Sysadmin course trains out. Put the names in yourself, from your checklist (Sysadmin Day 3).

### A good request

Sanitize first (Session 2), using placeholders for servers. Then:

```text
Turn these rough notes into a Redmine close-out note. Keep it short.
Structure: one-line summary, then What was done, Result per server, Follow-up.
Keep the placeholders SERVER01..SERVER04 exactly as they are, one per line,
with the result I gave for each. Don't add anything that isn't in my notes.

Notes:
10:40 started, cert renewal per change 1234
SERVER01 bound new cert ok, 200
SERVER02 ok 200
SERVER03 bind failed - old cert still served, private key perms? fixed, rebound, 200 at 11:20
SERVER04 not reached, offline for hardware, reassigned to J
```

*"Don't add anything that isn't in my notes"* matters: assistants like to fill gaps with plausible detail. Then swap the placeholders back for the real names yourself, and check every line against what really happened.

### Other writing it helps with

- **Runbooks and how-to pages** (Sysadmin Day 5): give it your steps and the ticket history, ask for symptoms, cause, steps and a check.
- **Change summaries** for a manager or a change board: same facts, shorter, less jargon.
- **Commit messages and script comments**: describe what changed and why.

!!! warning "Security"
    Never paste a whole ticket, transcript or log without sanitizing it: they're full of real names, addresses and sometimes secrets. And never let an assistant invent or "tidy" the server list: a list it wrote can't be trusted as a record of what was done.

## Try it

Before asking for a write-up, pull your facts together in one place. This gathers a result per server from a check, as text you can paste into your notes:

```powershell
$servers = Get-Content -Path C:\Lab\servers.txt
$lines = foreach ($s in $servers) {
    $ok = Test-Connection -ComputerName $s -Count 1 -Quiet
    $result = if ($ok) { 'reached' } else { 'NOT reached' }
    "$s $result"
}
$lines
```

Those lines are your facts. The assistant can make the note around them read well; the lines themselves stay exactly as the check produced them.

## Exercise

1. Write rough notes for a pretend change on the four lab servers (or use the notes in the reading).
2. Sanitize them: placeholders for servers and anything else real.
3. Ask your approved assistant for a close-out note with the structure in the reading, keeping the placeholders exactly.
4. Check the draft line by line against your notes. Did it add anything that wasn't there? Did it merge or drop any server?
5. Put the real names back from your own list, then post the note to a lab Redmine issue.
6. Ask for a three-line version of the same note for a manager. What did it leave out, and is that OK for that reader?

## Check yourself

1. What should always come from you, never from the assistant?

    ??? question "Answer"
        The exact server names and the real facts: what was done, the results, the errors, and what's still open.

2. Why add "don't add anything that isn't in my notes" to the request?

    ??? question "Answer"
        Assistants fill gaps with plausible detail. A ticket note must only contain what really happened.

3. What do you check before posting an AI-drafted note?

    ??? question "Answer"
        Every line against your own notes, every server name against your checklist, and that nothing was added, merged or dropped.
