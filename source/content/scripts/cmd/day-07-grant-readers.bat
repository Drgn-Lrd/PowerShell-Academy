@echo off
rem grant-readers.bat  -  give the local Web Readers group read access to C:\Lab\Reports, with an undo file
set FOLDER=C:\Lab\Reports
set BACKUP=C:\Lab\Backup\reports-acl.txt
if not exist C:\Lab\Backup mkdir C:\Lab\Backup
echo Saving the current permissions to %BACKUP%
icacls %FOLDER%\* /save %BACKUP% /t /q
echo Before:
icacls %FOLDER%
icacls %FOLDER% /grant "Web Readers":(OI)(CI)RX
echo After:
icacls %FOLDER%
echo To undo the folder's own entry:  icacls %FOLDER% /remove "Web Readers"
