# MySpace

Tu espacio de trabajo personal: una página de inicio con estética macOS y un **Dock** que te acompaña mientras navegas.

Un único código sirve para dos fases:

| Fase | Qué es | Estado |
| --- | --- | --- |
| 1 · **MySpace Web** | `index.html` servido como página (HTML, CSS y JS sin dependencias) | ✅ |
| 2 · **MySpace Extension** | La misma carpeta cargada como extensión de Chrome (Manifest V3): pestaña nueva + Dock en todas las webs | ✅ |
| 3 · **MySpace Desktop** | App de Windows (Electron): Dock global y apps en ventanas flotantes que se pueden fijar encima | ✅ ([desktop/README.md](desktop/README.md)) |

## Funciones

**Página de inicio**
- Nombre arriba a la izquierda, configuración arriba a la derecha (también con <kbd>Ctrl</kbd>+<kbd>,</kbd>).
- Reloj con dígitos animados, saludo según la hora, fecha y buscador de Google (<kbd>/</kbd> para enfocarlo; si escribes una URL, navega a ella).
- Cuatro tarjetas idénticas en 2 × 2: **DAM**, **Pokémon TCG**, **Herramientas** y **YouTube**. Los enlaces se editan con el lápiz de cada tarjeta.
- Reproductor de YouTube compacto con campo **«Pega la URL del vídeo»** siempre visible (también acepta Ctrl+V o arrastrar un enlace): miniatura ligera hasta reproducir, controles propios, progreso, volumen, cola de vídeos, directos y reanudación donde lo dejaste.
- **Iconos temáticos**: todas las webs y apps (tarjetas, Dock, ventanas) comparten el mismo estilo de icono. Tres estilos: *Unificados* (degradado con el tono de cada servicio), *Cristal* (monocromo) u *Originales* (favicons).
- Fondos (6 degradados propios, imagen por URL o subida), tema claro/oscuro/automático, color de acento, intensidad del cristal y oscurecimiento del fondo.
- Exportar/importar la configuración en JSON.

**Dock**
- Oculto por defecto; aparece al acercar el cursor al borde izquierdo y se oculta al alejarse. Opción "Mostrar siempre".
- Ampliación de iconos al pasar el ratón (configurable), etiquetas, indicador de app abierta y contador de pendientes.
- WhatsApp, Spotify, Discord y Gmail de serie. **Añadir** (botón `+`, con sugerencias), **reordenar** (arrastrar), **quitar** (arrastrar fuera o clic derecho, con "Deshacer") y **editar** (clic derecho).
- Cada app se abre como **ventana flotante**, **pestaña** o **panel integrado**.
- Vive en un Shadow DOM con `position: fixed`: no desplaza ni se ve afectado por el contenido de la página.

**Extensión (además)**
- Dock en todas las webs compatibles, sincronizado al instante entre pestañas. Se puede ocultar por sitio.
- Atajo <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>D</kbd> para mostrar/ocultar el Dock con el teclado.
- Las apps se abren en una **ventana popup compacta junto al Dock**, una por app: si ya existe se trae al frente sin recargar, así la conversación de WhatsApp sigue abierta mientras cambias de pestaña. Recuerda posición y tamaño.
- Mensajes pendientes leídos del **título** de la pestaña de cada app (“(3) WhatsApp”), con contador en el Dock y en el icono de la extensión, y aviso del sistema opcional.
- Paneles integrados **fijados** que te siguen entre pestañas.

## Sincronización

Tus enlaces, tarjetas, Dock, fondo (también la imagen subida) y ajustes se mantienen iguales en las tres versiones, sin cuentas ni servidores externos:

- **Web ⇄ extensión**: con la extensión instalada, la página de GitHub Pages se sincroniza con ella al instante.
- **Extensión ⇄ MySpace para Windows**: la extensión se conecta a la app de este PC por `127.0.0.1` (puerto 47821). La app solo acepta a la extensión de MySpace, que tiene un identificador fijo gracias a la clave de `manifest.json`.
- Por cada sección (apariencia, tarjetas, Dock…) **gana el cambio más reciente**. La posición de reproducción de YouTube es propia de cada dispositivo.
- El estado se ve en **Configuración → Sincronización**, con un botón *Sincronizar ahora*.

## Uso

### Fase 1 · Web

Los módulos ES necesitan servirse por HTTP (no abrir el archivo con `file://`):

```bash
cd myspace
```

```bash
python3 -m http.server 8080
```

Abre <http://localhost:8080>.

### Fase 2 · Extensión de Chrome

1. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
2. **Cargar descomprimida** → selecciona la carpeta `myspace`.
3. Abre una pestaña nueva. En cualquier web, acerca el cursor al borde izquierdo.

> Chrome no permite scripts de extensiones en sus páginas internas (`chrome://…`) ni en la Chrome Web Store, así que allí el Dock no aparece. Tampoco se muestra dentro de las propias ventanas popup de las apps.

Para regenerar los iconos tras editar `assets/icons/icon.svg`: `node tools/make-icons.cjs` (requiere Playwright).

## WhatsApp y la seguridad del navegador

WhatsApp Web (como Discord, Gmail o Spotify) prohíbe mostrarse dentro de otras páginas (`X-Frame-Options` / `frame-ancestors`). MySpace **no** intenta saltarse esa restricción, ni inyecta código en WhatsApp, ni usa APIs no oficiales:

- La "ventana flotante" es el sitio oficial abierto en su propia ventana del navegador (`chrome.windows` tipo popup en la extensión, `window.open` en la versión web). Mantienes la sesión, el cifrado y las notificaciones nativas de WhatsApp.
- Los pendientes se obtienen del título que el propio sitio publica; para ello la extensión pide el permiso `tabs`.
- El modo **Panel integrado** existe solo para sitios que permiten incrustarse.
- Chrome no permite que una ventana de extensión esté *siempre encima* de las demás ni quitarle la barra del navegador. Para eso está **MySpace Desktop**: WhatsApp en una ventana flotante propia, sin marco del navegador y fijable encima.
- Con la extensión instalada, la versión web también abre las apps a través de ella (ventana compacta, reutilizable y con contador).

## Estructura

```
myspace/
├── index.html              Página de inicio (web y pestaña nueva)
├── manifest.json           Extensión MV3
├── css/                    tokens · ui (compartido) · home · settings · dock · windows
├── js/
│   ├── core/               entorno, almacenamiento, preferencias, DOM, iconos
│   ├── home/               reloj, buscador, tarjetas, YouTube, fondo, ajustes, diálogo
│   ├── dock/               modelo de apps, Dock, lanzador, montaje en Shadow DOM
│   ├── windows/            gestor de ventanas flotantes integradas
│   └── extension/          service worker y script de contenido
├── assets/icons/
├── docs/ARCHITECTURE.md
└── tools/                  generador de iconos y página de pruebas
```

Detalles de diseño, flujo de datos y plan de la Fase 3 en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
