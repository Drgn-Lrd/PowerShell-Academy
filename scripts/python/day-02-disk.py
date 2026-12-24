# disk.py - ask for a disk's size and free space, report the percent free.

server = input("Server name: ").strip().upper()  # strip() removes stray spaces
size_gb = float(input("Disk size in GB: "))      # input() gives text; float() makes it a number
free_gb = float(input("Free space in GB: "))

used_gb = size_gb - free_gb
percent_free = free_gb / size_gb * 100

print()  # an empty line
print(f"{'Server':<12}{'Size':>8}{'Used':>8}{'Free':>8}{'% free':>8}")
print(f"{server:<12}{size_gb:>8.1f}{used_gb:>8.1f}{free_gb:>8.1f}{percent_free:>8.1f}")
