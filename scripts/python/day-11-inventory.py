# inventory.py - add an fqdn column to servers.csv and save it as CSV and JSON.
import csv
import json
from pathlib import Path

HERE = Path(__file__).parent          # the folder this script is in
DOMAIN = "lab.local"


def load_servers(path):
    """Return the rows of a CSV file as a list of dictionaries."""
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def main():
    servers = load_servers(HERE / "servers.csv")
    for s in servers:
        s["fqdn"] = f"{s['name'].lower()}.{DOMAIN}"

    columns = list(servers[0].keys())          # the original columns, then fqdn
    with open(HERE / "servers-out.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        writer.writeheader()
        writer.writerows(servers)

    with open(HERE / "servers.json", "w", encoding="utf-8") as f:
        json.dump(servers, f, indent=2)

    roles = sorted({s["role"] for s in servers})
    print(f"{len(servers)} servers ({', '.join(roles)}): wrote servers-out.csv and servers.json")


if __name__ == "__main__":
    main()
