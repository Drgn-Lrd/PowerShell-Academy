# logline.py - take one log line apart and rebuild it as a report line.
line = "2026-12-24 08:15:02  lab-sql01   WARN  Disk D: 9% free \n"

parts = line.split()            # split() with no argument also drops extra spaces and the newline
date, time = parts[0], parts[1]
server = parts[2].upper()       # make server names consistent
level = parts[3]
message = " ".join(parts[4:])   # the rest of the line, rejoined with single spaces

print(f"{server} | {date} {time[:5]} | {level:<5} | {message}")
# LAB-SQL01 | 2026-12-24 08:15 | WARN  | Disk D: 9% free
