@echo off
rem server-facts.bat  -  who, what and what's running, saved to a file
set OUT=C:\Lab\Reports\facts-%COMPUTERNAME%.txt
echo Server facts for %COMPUTERNAME%, taken %DATE% %TIME% by %USERNAME% > "%OUT%"
echo --- Windows >> "%OUT%"
systeminfo | findstr /b /c:"OS Name" /c:"OS Version" /c:"System Boot Time" >> "%OUT%"
echo --- Processes over 200 MB >> "%OUT%"
tasklist /fi "memusage gt 200000" >> "%OUT%"
echo --- Web and remote registry services >> "%OUT%"
sc query W3SVC >> "%OUT%" 2>&1
sc qc RemoteRegistry >> "%OUT%" 2>&1
type "%OUT%"
