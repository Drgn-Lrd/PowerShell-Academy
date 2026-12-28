@echo off
rem pingcheck.bat  -  ping every server in servers.txt, log who answered, exit with the number that didn't
setlocal enabledelayedexpansion
set "LIST=%~dp0servers.txt"
set "LOG=%~dp0pingcheck.log"
set TOTAL=0
set FAILED=0

if not exist "%LIST%" (
    echo Can't find "%LIST%".
    exit /b 99
)

for /f "usebackq delims=" %%s in ("%LIST%") do (
    set /a TOTAL+=1
    ping -n 1 -w 1000 %%s | findstr /c:"TTL=" >nul
    if errorlevel 1 (
        set /a FAILED+=1
        echo %%s  NO REPLY
        >>"%LOG%" echo %DATE% %TIME% %%s NO REPLY
    ) else (
        echo %%s  answered
        >>"%LOG%" echo %DATE% %TIME% %%s answered
    )
)

echo !FAILED! of !TOTAL! servers didn't answer.
>>"%LOG%" echo %DATE% %TIME% done: !FAILED! of !TOTAL! didn't answer
exit /b %FAILED%
