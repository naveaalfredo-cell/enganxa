<p align="center"><img src="marca/png/logo-fondo-azul.png" alt="Enganxa" width="420"></p>

Panel para crear, analizar y programar videos cortos de Instagram y TikTok. Funciona en tu PC con Windows, con tus propias cuentas y tu propia IA.

## Qué hace

- **Analiza cuentas y videos:** qué se sale de lo normal en cada cuenta, cómo empieza cada video y qué se repite en los que funcionan.
- **Edita:** línea de tiempo, subtítulos dinámicos, textos, formas, transiciones y animación. Se edita a mano o pidiéndolo en un chat.
- **Da ideas y escribe guiones** a partir de lo que se comenta en los últimos 30 días y de tus propios datos.
- **Programa publicaciones** en Instagram (también Trial Reels) y TikTok.
- **Responde comentarios** con una palabra clave: mensaje privado en Instagram y respuesta pública en TikTok.
- **Se conecta por MCP** a Claude Code, Codex y Antigravity.

## Instalar

Necesitas Windows 10 u 11 actualizado, internet y `winget`, que ya viene en Windows (si falta, instala «Instalador de aplicación» desde Microsoft Store). La primera vez descarga varios cientos de MB; con tarjeta NVIDIA, más de 1 GB.

1. Descarga el proyecto: botón verde **Code**, **Download ZIP**, y descomprímelo en una carpeta tuya.
2. Haz doble clic en **`Instalar.cmd`**. Si falta alguno, instala Python 3.12, FFmpeg y yt-dlp. Windows puede avisar de que el archivo viene de internet: «Más información», «Ejecutar de todas formas».
3. Haz doble clic en **`Abrir Enganxa.cmd`** y deja esa ventana abierta. El panel se abre en `http://127.0.0.1:4310`.

La primera transcripción descarga también el modelo de voz (unos 1,6 GB).

## Conectar tus cuentas

Todo se conecta desde el panel. Cada persona usa las suyas; el proyecto no trae ninguna.

| Para | Necesitas | Dónde |
|---|---|---|
| Chat, ideas, guiones y edición con IA | [Claude Code](https://code.claude.com/docs/en/setup) o [Codex](https://developers.openai.com/codex/cli), instalado y con tu sesión abierta. Gasta los créditos de tu cuenta | Conectar IA |
| Publicar, responder comentarios y analizar Instagram | Cuenta de [Zernio](https://zernio.com). Tu Instagram tiene que ser profesional | Calendario |
| Ideas | La skill [last30days](https://github.com/mvanhorn/last30days-skill). Con [Node.js](https://nodejs.org): `npx skills add mvanhorn/last30days-skill -g -y -a claude-code` | Ideas |
| Ideas de TikTok e Instagram (opcional) | Token de [Apify](https://apify.com) | Ideas |

Analizar cuentas públicas de TikTok y editar a mano funciona sin conectar nada. Zernio, Apify, Claude y Codex son servicios de terceros con sus propios precios y límites.

## Privacidad

- Tus cuentas, videos y claves se guardan en `analizador/datos`, en tu PC. Git ignora esa carpeta: no la compartas ni la subas.
- Las claves quedan cifradas con tu usuario de Windows. Pégalas solo en el panel, nunca en un chat ni en un archivo.
- El panel solo se puede abrir desde tu propio PC.
- Lo que pides a la IA, con los datos y fotogramas que necesita, se envía al servicio que elijas. Al programar con Zernio, el video se sube a Zernio en ese momento, no el día de la publicación. Con Meta, se envía al publicar.
- De los videos ajenos que analizas se borra el archivo, pero se quedan en tu PC la miniatura, unos fotogramas, la transcripción y el análisis.

## Estado

Es un proyecto personal en desarrollo. Las respuestas automáticas y el análisis de Instagram están probados con una cuenta real. La publicación programada, las respuestas en TikTok, las ideas con Apify y la conexión con Antigravity solo se han probado con simuladores o están sin probar: haz una prueba pequeña antes de confiar en ellas.

## Actualizar

Descarga el ZIP nuevo y copia su contenido encima, sin borrar `analizador/datos`. Si TikTok deja de responder: `winget upgrade yt-dlp.yt-dlp`.

## Pruebas

```powershell
Get-ChildItem analizador\pruebas*.py | ForEach-Object { .venv\Scripts\python.exe -X utf8 $_.FullName }
```

## Créditos

- Guiones: [Matriz de Viralidad](https://github.com/soyenriquerocha/matriz-viralidad) de Enrique Rocha, licencia MIT ([copia](analizador/MATRIZ-LICENCIA.txt)).
- Letra: [Outfit](https://github.com/Outfitio/Outfit-Fonts), licencia SIL OFL 1.1 ([copia](analizador/fuentes/OFL.txt)).

## Licencia

[MIT](LICENSE) © 2026 Alfredo Navea. Las piezas de terceros conservan su propia licencia.
