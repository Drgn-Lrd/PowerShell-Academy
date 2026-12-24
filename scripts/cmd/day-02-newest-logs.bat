@echo off
rem Newest log files first, full paths, under C:\Lab\Logs and every subfolder.
rem /a:-d leaves out folders, /o:-d puts the newest first, /b gives bare paths.
dir C:\Lab\Logs\*.log /s /b /a:-d /o:-d > %TEMP%\newest-logs.txt
more %TEMP%\newest-logs.txt
