# about.py - which Python is this, and where is it running?
import platform  # facts about the computer and operating system
import sys       # facts about this Python itself

print("Python version:", platform.python_version())
print("Python program:", sys.executable)
print("Computer name: ", platform.node())
print("Windows:       ", platform.platform())
