# logcount.py - count status codes in web log lines, and find servers missing from a scan.
log_lines = [
    "2026-12-24 08:00:01 LAB-WEB01 GET /health 200",
    "2026-12-24 08:00:02 LAB-WEB02 GET /health 200",
    "2026-12-24 08:00:05 LAB-WEB01 GET /reports 500",
    "2026-12-24 08:00:09 LAB-WEB02 GET /missing 404",
    "2026-12-24 08:00:11 LAB-WEB01 GET /health 200",
    "2026-12-24 08:00:15 LAB-WEB01 GET /reports 500",
]

counts = {}
for line in log_lines:
    code = line.split()[-1]          # the status code is the last word
    counts[code] = counts.get(code, 0) + 1

print("Requests by status code:")
for code in sorted(counts):
    print(f"  {code}: {counts[code]}")

inventory = {"LAB-WEB01", "LAB-WEB02", "LAB-SQL01"}
scanned = {"lab-web01", "LAB-WEB02"}
scanned = {name.upper() for name in scanned}   # normalize before comparing

missing = inventory - scanned
extra = scanned - inventory
print("In the inventory but not scanned:", ", ".join(sorted(missing)) or "none")
print("Scanned but not in the inventory:", ", ".join(sorted(extra)) or "none")
