# Reference picture -> new character, for Windows PowerShell.
# usage: powershell -ExecutionPolicy Bypass -File tools\build.ps1 <image> <id> "<Name>" [from=zara]
python "$PSScriptRoot\build.py" @args
exit $LASTEXITCODE
