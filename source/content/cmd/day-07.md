# Day 7: Users, shares and permissions

**Goal:** look up users and groups, connect to and publish shares, and read, change, save and restore NTFS permissions with `icacls`.

**Time:** about 20 minutes reading, 30 minutes lab.

## Read

### Users and groups: net user and net localgroup

```bat
net user
net user Test
net user Test /domain
net localgroup
net localgroup Administrators
net localgroup "Remote Desktop Users"
```

- `net user` lists local accounts; with a name, it shows that account's details: when the password was last set, when it expires, last logon, and its group memberships.
- `/domain` asks the domain instead of the local machine.
- `net localgroup Administrators` shows who is a local administrator, one of the first things to check on any server.

Adding someone to a local group (as administrator):

```bat
net localgroup "Web Readers" /add
net localgroup "Web Readers" LAB\Test /add
net localgroup "Web Readers" LAB\Test /delete
```

### Drive mappings and shares: net use and net share

```bat
net use
net use Z: \\LAB-FS01\Reports /persistent:no
net use Z: /delete
net use \\LAB-WEB02\C$
net share
net share Reports=C:\Lab\Reports /grant:"LAB\Web Readers",READ
net share Reports /delete
```

- `net use` lists your connections. With a letter and a path, it maps a drive; `/persistent:no` drops it at sign-out.
- `net use \\server\C$` connects without a letter, which is enough to test that the admin share works (as a credentialed scan needs).
- `net share` lists this machine's shares (the ones ending in `$` are hidden). `net share Name=path` creates one; `/grant` sets the **share** permission.

### Two layers of permissions

A file reached over a share is checked twice: by the **share permissions** (set with `net share` or the Sharing tab) and by the **NTFS permissions** on the folder (the Security tab, or `icacls`). The stricter of the two wins. A common setup is share permissions wide open to authenticated users and the real control in NTFS, so there's one place to look.

### Reading permissions: icacls

```bat
icacls C:\Lab\Reports
```

```text
C:\Lab\Reports BUILTIN\Administrators:(OI)(CI)(F)
               LAB\Web Readers:(OI)(CI)(RX)
               NT AUTHORITY\SYSTEM:(OI)(CI)(F)
               BUILTIN\Users:(I)(OI)(CI)(RX)
```

Each line is one entry: who, then what. The letters in brackets:

| Code | Means |
| --- | --- |
| `F`, `M`, `RX`, `R`, `W` | Full control, Modify, Read and execute, Read, Write |
| `(OI)` | Object inherit: files inside get this entry |
| `(CI)` | Container inherit: folders inside get this entry |
| `(I)` | Inherited from the folder above, not set here |
| `(IO)` | Inherit only: applies to what's inside, not this folder itself |

### Changing permissions

```bat
icacls C:\Lab\Reports /grant "LAB\Web Readers":(OI)(CI)RX
icacls C:\Lab\Reports /remove "LAB\Web Readers"
icacls C:\Lab\Reports /inheritance:d
icacls C:\Lab\Reports\* /reset /t
```

- `/grant` adds an entry; with `(OI)(CI)` it flows down to everything inside. `/grant:r` replaces that account's existing entries instead of adding to them.
- `/remove` takes away every entry for that account that was set here (not inherited ones).
- `/inheritance:d` stops inheriting and **copies** the inherited entries, so nothing changes yet; `/inheritance:r` removes them, which can lock people out.
- `/reset` puts inherited defaults back. With `/t` it does every file and folder below.

### Save before you change: /save and /restore

```bat
icacls C:\Lab\Reports\* /save C:\Lab\Backup\reports-acl.txt /t
icacls C:\Lab\Reports\ /restore C:\Lab\Backup\reports-acl.txt
```

`/save` writes every entry of every item (with `/t`, all the way down) to a file. `/restore` puts them back. The paths in the file are **relative**, so restore onto the same folder you saved from (here, the items in `C:\Lab\Reports`). Do this before any bulk permission change: it's your undo.

### takeown

```bat
takeown /f C:\Lab\Orphaned /r /d y
```

When even administrators get "Access is denied" (a folder left behind by a deleted account, say), `takeown` makes the Administrators group or you the owner, and the owner can always change permissions. `/r` recurses; `/d y` answers yes to its questions.

!!! warning "Security"
    `takeown` and `icacls /reset /t` on the wrong folder can break an application or open private files to everyone. Save the permissions first, work on the lab copy, and get a change approved for anything on a real server. Never grant `Everyone` full control to "make it work".

!!! tip "Coming from PowerShell"
    `Get-Acl` and `Set-Acl` do the same in PowerShell, but they're wordier; many admins use `icacls` even from a PowerShell prompt. `Get-LocalGroupMember Administrators` matches `net localgroup Administrators`.

!!! note "More than one way"
    To change permissions you can use the Security tab in the folder's Properties (best for one folder you can see), `icacls` (best for scripts, saves and restores), or PowerShell's `Set-Acl` (best when you're building the entry from data, like a CSV of folders and groups).

## Try it

Read-only:

```bat
whoami
net user %USERNAME%
net localgroup Administrators
net share
icacls C:\Windows\Temp
```

## Example

A safe permission change on the lab folder, with the undo saved first:

```bat
@echo off
rem grant-readers.bat  -  give the local Web Readers group read access to C:\Lab\Reports, with an undo file
set FOLDER=C:\Lab\Reports
set BACKUP=C:\Lab\Backup\reports-acl.txt
if not exist C:\Lab\Backup mkdir C:\Lab\Backup
echo Saving the current permissions to %BACKUP%
icacls %FOLDER%\* /save %BACKUP% /t /q
echo Before:
icacls %FOLDER%
icacls %FOLDER% /grant "Web Readers":(OI)(CI)RX
echo After:
icacls %FOLDER%
echo To undo the folder's own entry:  icacls %FOLDER% /remove "Web Readers"
```

`/q` keeps `icacls` from printing a line for every file it saves. On a domain, you'd grant a domain group like `LAB\Web Readers` instead of a local one.

## Lab

1. List the local administrators on your lab machine. Is anyone there who shouldn't be?
2. Look up your own account with `net user`. When does your password expire?
3. Read the permissions on `C:\Lab\Reports` (make the folder first if it doesn't exist). Which entries are inherited?
4. Make a local group `Web Readers` and give it read access to the folder, inherited by everything inside.
5. Save the folder's permissions to a file, then remove the group's entry, then restore from the file. Is the entry back?
6. Share the folder as `Reports` with read for the group, then remove the share.
7. Write the ticket note: the folder, the entries before and after, and where the undo file is.

## Check yourself

1. What do `(OI)(CI)` on an entry mean?

    ??? question "Answer"
        Object inherit and container inherit: files and folders inside get the entry too.

2. A user can read a folder through NTFS but gets "Access is denied" over the share. Why?

    ??? question "Answer"
        The share permissions are stricter. Both are checked, and the stricter one wins.

3. What does `icacls ... /save ... /t` give you?

    ??? question "Answer"
        A file of every permission entry under the folder, which `/restore` can put back: an undo for a bulk change.

4. What's the difference between `/inheritance:d` and `/inheritance:r`?

    ??? question "Answer"
        `d` stops inheriting but copies the inherited entries, so access stays the same; `r` removes them, which can lock people out.
