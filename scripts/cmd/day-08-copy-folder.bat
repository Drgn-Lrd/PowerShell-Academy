@echo off
rem copy-folder.bat "C:\Lab\Web Content"  -  copy a folder to the lab backup share and say whether it worked
setlocal
set "SRC=%~1"
set "DEST=C:\Lab\Backup\%~n1"
set "LOG=%~dp0copy-folder.log"

if "%SRC%"=="" goto :usage
if not exist "%SRC%\" (
    echo The folder "%SRC%" doesn't exist.
    exit /b 2
)

echo Copying "%SRC%" to "%DEST%" ...
robocopy "%SRC%" "%DEST%" /e /r:2 /w:5 /np /log+:"%LOG%" >nul
set RC=%ERRORLEVEL%

if %RC% GEQ 8 (
    echo FAILED: robocopy exit code %RC%. See "%LOG%".
    exit /b %RC%
)
echo OK: robocopy exit code %RC% ^(0 to 7 means success^).
exit /b 0

:usage
echo Usage: %~nx0 "folder to copy"
exit /b 1
