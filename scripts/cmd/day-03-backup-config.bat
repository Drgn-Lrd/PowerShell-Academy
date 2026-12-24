@echo off
rem Back up C:\Lab\Source to the lab file share, with a log per day.
rem Builds yyyy-mm-dd from %DATE% (US format: Thu 12/24/2026).
set STAMP=%DATE:~10,4%-%DATE:~4,2%-%DATE:~7,2%
robocopy C:\Lab\Source \\LAB-FS01\Backup\Source /E /R:2 /W:5 /NP /LOG:C:\Lab\Logs\backup-%STAMP%.log
if %ERRORLEVEL% GEQ 8 (echo Backup FAILED, see C:\Lab\Logs\backup-%STAMP%.log) else (echo Backup OK)
