# Prepara Enganxa en este PC: Python y sus piezas en la carpeta .venv, y FFmpeg y yt-dlp con winget.
# No pide ni guarda ninguna clave.
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot

function Update-Ruta {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Install-Programa($nombre, $id) {
    Write-Host "Instalando $nombre..."
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        Write-Host "No encuentro winget. Instala 'Instalador de aplicación' desde Microsoft Store y repite." -ForegroundColor Red
        exit 1
    }
    winget install --id $id --exact --source winget
    if ($LASTEXITCODE -ne 0) { Write-Host "winget no pudo instalar $nombre. Mira el mensaje de arriba." -ForegroundColor Red }
    Update-Ruta
}
function Find-Python {
    foreach ($v in '3.12', '3.13', '3.11') {
        if (Get-Command py -ErrorAction SilentlyContinue) {
            $r = & py "-$v" -c "import sys; print(sys.executable)" 2>$null
            if ($LASTEXITCODE -eq 0 -and $r) { return $r }
        }
        $r = "$env:LOCALAPPDATA\Programs\Python\Python$($v -replace '\.')\python.exe"
        if (Test-Path $r) { return $r }
    }
}

Update-Ruta
$py = '.venv\Scripts\python.exe'
if (-not (Test-Path $py)) {
    $base = Find-Python
    if (-not $base) { Install-Programa 'Python 3.12' 'Python.Python.3.12'; $base = Find-Python }
    if (-not $base) { Write-Host 'No se pudo instalar Python 3.12.' -ForegroundColor Red; exit 1 }
    & $base -m venv .venv
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $py)) { Write-Host "No se pudo preparar la carpeta .venv. Mueve Enganxa a una carpeta tuya, por ejemplo Documentos, y repite." -ForegroundColor Red; exit 1 }
}
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) { Install-Programa 'FFmpeg' 'Gyan.FFmpeg' }
if (-not (Get-Command yt-dlp -ErrorAction SilentlyContinue)) { Install-Programa 'yt-dlp' 'yt-dlp.yt-dlp' }

Write-Host 'Instalando la transcripción...'
& $py -m pip install --disable-pip-version-check -r requirements.txt
$bien = $LASTEXITCODE -eq 0
if ($bien -and (Get-Command nvidia-smi -ErrorAction SilentlyContinue)) {
    Write-Host 'Hay una tarjeta NVIDIA: instalo lo necesario para transcribir más rápido.'
    & $py -m pip install --disable-pip-version-check -r requirements-nvidia.txt
    if ($LASTEXITCODE -ne 0) { Write-Host 'No se pudo. Enganxa transcribirá con el procesador, más despacio.' -ForegroundColor Yellow }
}

$falta = @('ffmpeg', 'ffprobe', 'yt-dlp') | Where-Object { -not (Get-Command $_ -ErrorAction SilentlyContinue) }
Write-Host ''
if (-not $bien -or $falta) {
    Write-Host "Quedó algo sin instalar: $(if (-not $bien) { 'la transcripción ' })$($falta -join ', '). Cierra esta ventana y ejecuta Instalar.cmd otra vez." -ForegroundColor Red
    exit 1
}
Write-Host 'Enganxa está lista. Haz doble clic en "Abrir Enganxa.cmd".' -ForegroundColor Green
if (-not (Get-Command claude -ErrorAction SilentlyContinue) -and -not (Get-Command codex -ErrorAction SilentlyContinue)) {
    Write-Host 'Para el chat, las ideas, los guiones y la edición con IA te falta Claude Code o Codex. En analizador\README.md está cómo ponerlo.' -ForegroundColor Yellow
}
