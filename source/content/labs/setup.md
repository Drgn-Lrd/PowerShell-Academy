# Lab setup

Every lab in these courses runs on a lab machine. Never run a lab on a production server, even when the lab only reads.

## What you need

| Item | Minimum | Better |
| --- | --- | --- |
| Lab machine | One Windows Server 2022 VM | Two or three VMs, so remote labs have real targets |
| PowerShell | Windows PowerShell 5.1 (built in) | 5.1 plus PowerShell 7 side by side |
| Editor | Windows PowerShell ISE (built in) | VS Code with the PowerShell extension, if your organization allows it |

The lessons call the lab machines `LAB-WEB01`, `LAB-WEB02` and `LAB-SQL01`. Use whatever names your lab machines have, and put them in your server list file (below).

## The lab folder

Every lab works in `C:\Lab`. Create it once:

```powershell
# Make the lab folder and the subfolders the labs use.
# -Force means "don't complain if it already exists".
New-Item -Path 'C:\Lab', 'C:\Lab\Reports', 'C:\Lab\Logs', 'C:\Lab\Scripts', 'C:\Lab\Notes' -ItemType Directory -Force
```

## The server list file

Many labs read a plain text file of exact server names, one per line. Create `C:\Lab\servers.txt`:

```text
LAB-WEB01
LAB-WEB02
LAB-SQL01
```

If you only have one lab machine, list its real name and add one name that doesn't exist, like `LAB-FAKE99`. That fake name is useful: it shows you what failure looks like and teaches you to report it.

Scripts read only the names in the file, so every report shows exactly which names were checked.

## For the sysadmin course

The sysadmin course also uses a ticketing system. A lab Redmine project is best, so you can practice attaching files, linking issues and searching. If you don't have one, keep notes as text files in `C:\Lab\Notes`. The sysadmin course's first lessons cover what a good ticket holds.
