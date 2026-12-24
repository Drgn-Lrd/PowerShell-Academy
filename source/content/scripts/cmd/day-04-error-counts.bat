@echo off
rem Count lines containing "error" (any case) in each log file.
rem find prints "---------- C:\Lab\Logs\app.log: 12" for each file.
rem findstr /v ": 0$" drops the files with no errors.
find /c /i "error" C:\Lab\Logs\*.log | findstr /v /r ": 0$" > C:\Lab\Reports\error-counts.txt
type C:\Lab\Reports\error-counts.txt
