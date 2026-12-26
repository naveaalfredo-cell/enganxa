<p align="center"><img src="marca/png/logo-fondo-azul.png" alt="Enganxa" width="420"></p>

<p align="center"><b><a href="https://enganxa.pages.dev">Abrir Enganxa</a></b></p>

Crea, edita y programa videos cortos de Instagram y TikTok desde el navegador. No hay que instalar nada: cada persona entra con sus propias cuentas y usa su propia IA.

## Qué hace

- **Calendario:** programa publicaciones en Instagram (también Trial Reels) y TikTok.
- **Respuestas:** alguien comenta una palabra clave y recibe un mensaje privado en Instagram o una respuesta pública en TikTok.
- **Métricas:** qué videos se salen de lo normal en tus cuentas y en otras de Instagram.
- **Ideas y guiones** a partir de lo que se publica en tu nicho.
- **Chat** para preguntar por tus videos, pedir ganchos o buscar cuentas parecidas.
- **Editor de video:** pide la edición en un chat o hazla a mano, con línea de tiempo, subtítulos dinámicos, textos, formas, transiciones y animación.

## Empezar

1. Abre [enganxa.pages.dev](https://enganxa.pages.dev) y pulsa **Conectar con Zernio**.
2. Conecta tu Instagram y tu TikTok. El Instagram tiene que ser profesional.
3. Para usar la IA, pulsa **Conectar mi IA** en Ideas, Guiones, Chat o Editor.

| Servicio | Para qué | Quién paga |
|---|---|---|
| [Zernio](https://zernio.com) | Entrar, publicar, responder y ver métricas | Tú, según su plan |
| [OpenRouter](https://openrouter.ai) | La IA y la transcripción de la voz | Tú, por uso y con el tope que elijas |
| [Apify](https://apify.com) (opcional) | Leer videos públicos de TikTok e Instagram | Tú, según su plan |

Son servicios de terceros, con sus propios precios y límites. Editar a mano no gasta IA.

## Límites del editor

- Para exportar hace falta Chrome o Edge, con la página abierta hasta que termine.
- Cada toma admite hasta 700 MB (300 en el móvil) y 15 minutos. El video final, 5 minutos.
- Los proyectos se guardan solo en tu navegador y se borran al pulsar **Salir**. Descarga lo que quieras conservar.

## Privacidad

- Enganxa no tiene base de datos. Tus permisos van cifrados en cookies de tu navegador que la página no puede leer.
- Tus ideas, guiones, chats y proyectos de video se guardan en tu navegador.
- Lo que pides a la IA, con las transcripciones, los fotogramas y el sonido que necesita, se envía a OpenRouter. El video se sube a Zernio cuando lo publicas o programas.

## Estado

Es un proyecto personal en desarrollo. El calendario y las métricas se han usado con una cuenta real. La IA, Apify y el editor solo se han probado con simuladores y tomas de prueba: empieza con algo pequeño.

## Código

- [`web`](web): la web, sin dependencias, en Cloudflare Pages. Pruebas: `node pruebas.mjs` dentro de esa carpeta.
- [`analizador`](analizador): un panel para Windows, aparte, que funciona en tu PC. [Cómo instalarlo](analizador/README.md).
- [`marca`](marca): logos y colores.

## Créditos

- Guiones: [Matriz de Viralidad](https://github.com/soyenriquerocha/matriz-viralidad) de Enrique Rocha, licencia MIT ([copia](analizador/MATRIZ-LICENCIA.txt)).
- Letra: [Outfit](https://github.com/Outfitio/Outfit-Fonts), licencia SIL OFL 1.1 ([copia](analizador/fuentes/OFL.txt)).

## Licencia

[MIT](LICENSE) © 2026 Alfredo Navea. Las piezas de terceros conservan su propia licencia.
