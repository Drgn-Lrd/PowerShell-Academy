# serverlist.py - read servers.txt, clean it up, and print a numbered list.
path = r"C:\Lab\servers.txt"

with open(path, encoding="utf-8") as f:
    lines = f.read().splitlines()

servers = []
for line in lines:
    name = line.strip().upper()
    if name == "" or name.startswith("#"):   # skip blank lines and comments
        continue
    if name not in servers:                  # keep the first of any duplicates
        servers.append(name)

servers.sort()
print(f"{len(servers)} servers from {path}:")
for number, name in enumerate(servers, start=1):
    print(f"{number:>3}. {name}")
