# Arquitectura de MySpace

## Principios

- **Un solo código, varios entornos.** `js/core/env.js` detecta si corre como web, página de la extensión, script de contenido o (en el futuro) Electron. Cada capa depende de contratos pequeños, no del entorno.
- **Sin dependencias ni compilación.** Módulos ES nativos. Cumple la CSP de Manifest V3 (nada de scripts remotos ni `eval`).
- **Aislamiento.** El Dock se monta en un Shadow DOM con hojas de estilo construibles (`adoptedStyleSheets`): no le afectan los estilos ni la CSP `style-src` de la web anfitriona, y no la modifica.
- **Rendimiento.** Primer pintado sin esperar al Dock; YouTube con fachada (miniatura) hasta reproducir; animaciones con `transform`/`opacity`; temporizadores alineados al segundo; escrituras a almacenamiento con *debounce*.
- **Accesibilidad.** Roles ARIA, foco visible, navegación del Dock con flechas, menú con <kbd>Shift</kbd>+<kbd>F10</kbd>, `prefers-reduced-motion` respetado.

## Capas

```
            ┌──────────── index.html (inicio) ────────────┐      ┌── web de terceros ──┐
            │ home/*  (reloj, buscador, tarjetas, ajustes) │      │ extension/content.js│
            └───────────────┬──────────────────────────────┘      └─────────┬───────────┘
                            │ mountDock()                                     │ import() dinámico
                            ▼                                                 ▼
                    dock/mount.js ── Shadow DOM ── dock/dock.js ── windows/window-manager.js
                            │                         │
                            │                  dock/launcher.js ──(mensaje)──► extension/background.js
                            ▼                         ▼                              │ chrome.windows / tabs
                     core/settings.js ◄──── core/storage.js ◄──── chrome.storage.local (o localStorage)
```

### `core/storage.js`
Contrato `get / set / remove / subscribe`. En la extensión usa `chrome.storage.local` y su evento `onChanged`, por lo que cualquier cambio (orden del Dock, tema, ventanas fijadas, contadores) llega a **todas las pestañas** al instante. En web usa `localStorage` + evento `storage`.

Claves (prefijo `myspace.`):

| Clave | Contenido |
| --- | --- |
| `settings` | Preferencias (fusión profunda con los valores por defecto para soportar actualizaciones) |
| `dock.apps` | Lista ordenada de apps del Dock |
| `windows` | Posición/tamaño/fijado de paneles integrados |
| `runtime` | (SW) apps abiertas y contadores de pendientes |
| `popupBounds` | (SW) posición y tamaño de cada ventana popup |
| `wallpaper.upload` | Imagen de fondo subida (comprimida a JPEG ≤ 2560 px) |

### `dock/apps.js`
Modelo puro (sin DOM) compartido con el service worker: apps por defecto, sugerencias, `matchesApp(app, url)` y `unreadFromTitle(title)`.

### `dock/launcher.js`
Decide cómo abrir una app según modo y entorno:

| Modo | Web | Extensión | Desktop (Fase 3) |
| --- | --- | --- | --- |
| Ventana flotante | `window.open` popup con nombre (reutilizable) | `chrome.windows.create({type:'popup'})` junto al Dock, una por app | `BrowserWindow` sin marco, `alwaysOnTop` opcional |
| Pestaña | `window.open` | recupera la pestaña existente o crea una | navegador predeterminado |
| Panel integrado | `WindowManager` | `WindowManager` (fijable entre pestañas) | `WebContentsView` |

### `extension/background.js`
- Mantiene `appId → windowId` en `chrome.storage.session` (sobrevive a la suspensión del service worker).
- Guarda la geometría de cada popup con `windows.onBoundsChanged`.
- Recalcula `runtime` con *debounce* ante cambios de pestañas y publica el total en el *badge* de la extensión.
- Atajo `toggle-dock` → mensaje a la pestaña activa y a la página de inicio.

## Restricciones asumidas (y por qué)

| Restricción | Decisión |
| --- | --- |
| WhatsApp Web / Discord / Gmail / Spotify envían `X-Frame-Options`/`frame-ancestors` | Ventana popup real con el sitio oficial. Sin incrustar, sin modificar cabeceras, sin APIs no oficiales. |
| Una extensión no puede mantener una ventana "siempre encima" | "Fijar" se aplica a paneles integrados (persisten entre pestañas). El *always on top* real llega con Electron. |
| Scripts de contenido no se ejecutan en `chrome://` ni en la Web Store | El Dock no aparece allí; atajo y botón de la extensión siguen disponibles. |
| CSP estrictas en webs de terceros | Estilos construibles, SVG en línea, favicons vía `_favicon` de Chrome. |
| Notificaciones de mensajes | Solo a partir del título público de la pestaña; WhatsApp ya ofrece sus propias notificaciones nativas si el usuario las activa. |

## Fase 3 · MySpace Desktop (Electron)

Objetivo: el Dock vive fuera del navegador, en el borde izquierdo de la pantalla de Windows.

```
desktop/
├── main.js            proceso principal: ventanas, bandeja, atajos globales, arranque con Windows
├── preload.js         expone window.myspaceDesktop (contextBridge) con el mismo contrato que storage/launcher
├── dock-window        BrowserWindow transparente, sin marco, alwaysOnTop, skipTaskbar,
│                      ancho mínimo en el borde; se expande al acercar el ratón (screen.getCursorScreenPoint)
└── app-windows        una BrowserWindow por app (partition persistente por app → sesiones separadas),
                       con botones fijar (setAlwaysOnTop), minimizar, cerrar y geometría recordada
```

Reutilización directa: `css/*`, `js/core/*`, `js/dock/*`, `js/windows/*`, `js/home/*`. Solo se añaden:
1. Un *backend* de `storage` sobre un JSON en `app.getPath('userData')` (vía IPC).
2. Una rama `env.kind === 'desktop'` en `launcher.js` que llame a `window.myspaceDesktop.open(app)`.
3. Contadores de pendientes desde `webContents.on('page-title-updated')` (misma función `unreadFromTitle`).

Seguridad: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, sin `webSecurity: false`, *user agent* de Chrome estándar y sesiones oficiales de cada servicio (WhatsApp Web funciona en Electron como en cualquier navegador). Empaquetado con `electron-builder` (NSIS) y actualizaciones con `electron-updater`.

## Cómo extender

- **Nueva app por defecto:** añadirla a `DEFAULT_APPS` (y, si se quiere icono propio, un glifo en `APP_GLYPHS`).
- **Nueva tarjeta:** valores en `DEFAULT_SETTINGS.cards`, metadatos en `CARD_META` (`home/cards.js`).
- **Nuevo fondo:** entrada en `WALLPAPERS` (`home/background.js`).
- **Nueva preferencia:** valor por defecto en `core/settings.js` + control en `home/settings-panel.js`; los módulos se suscriben con `settings.subscribe`.
