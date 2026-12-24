@echo off
rem Collect who, where and which Windows, and save it to a text file.
rem > creates the file (or replaces it); >> adds to the end of it.
echo Collected %DATE% %TIME% > %USERPROFILE%\Desktop\session-info.txt
whoami >> %USERPROFILE%\Desktop\session-info.txt
hostname >> %USERPROFILE%\Desktop\session-info.txt
ver >> %USERPROFILE%\Desktop\session-info.txt
type %USERPROFILE%\Desktop\session-info.txt
