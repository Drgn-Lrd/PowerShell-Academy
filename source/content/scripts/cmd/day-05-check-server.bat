@echo off
rem check-server.bat LAB-WEB01  -  a bottom-up network check, saved to a file
set SERVER=%1
set OUT=C:\Lab\Reports\check-%SERVER%.txt
echo Network check of %SERVER% on %DATE% %TIME% > %OUT%
echo --- Name resolution >> %OUT%
nslookup %SERVER% >> %OUT% 2>&1
echo --- Ping >> %OUT%
ping -n 2 -w 1000 %SERVER% >> %OUT% 2>&1
echo --- HTTPS status >> %OUT%
curl.exe -s -o nul -w "%%{http_code}\n" https://%SERVER%/ >> %OUT% 2>&1
type %OUT%
