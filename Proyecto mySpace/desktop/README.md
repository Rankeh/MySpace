# MySpace Desktop (Windows)

La Fase 3 de MySpace: el Dock vive fuera del navegador, en el borde izquierdo de la pantalla, y cada app se abre en su **propia ventana flotante**.

## Qué hace

- **Dock global**: aparece al llevar el ratón al borde izquierdo de la pantalla, encima de cualquier programa, y se oculta al alejarlo. Es el mismo Dock de la web y la extensión: mismas apps, iconos, tema, ampliación, reordenar, añadir y editar.
- **Ventanas flotantes** para WhatsApp, Spotify, Discord, Gmail…
  - Sin pestañas ni barra de direcciones: una barra de título propia de MySpace (cerrar, minimizar, ampliar) y la app debajo.
  - **📌 Fijar**: la ventana se queda encima de todas las demás.
  - Se abre junto al Dock y recuerda su posición y tamaño. Al pulsar de nuevo en el Dock se trae al frente sin recargar.
  - Sesión guardada por app: inicias sesión en WhatsApp una vez (QR) y se mantiene.
  - Los enlaces que abras desde una app van a tu navegador predeterminado.
- **Mensajes pendientes** en el Dock y en la barra de título, leídos del título de la app (“(3) WhatsApp”).
- **Bandeja del sistema**: abrir la página de inicio, mostrar el Dock, *Iniciar con Windows* y salir.
- Atajo global **Alt+Shift+D** para mostrar u ocultar el Dock.

WhatsApp Web se carga tal cual, desde su web oficial y en su propia ventana: no se modifica, no se inyecta código y no se usan APIs no oficiales.

## Instalar

### Opción A · Descargar el instalador (recomendado)

1. En GitHub, abre la pestaña **Actions** del repositorio.
2. Entra en la última ejecución correcta de **MySpace Desktop**.
3. En **Artifacts**, descarga **MySpace-Windows** y descomprímelo.
4. Ejecuta `MySpace-x.y.z-Setup.exe` (o usa `MySpace-x.y.z-portable.exe` sin instalar).

> Windows SmartScreen puede avisar de que la app no está firmada: **Más información → Ejecutar de todas formas**.

### Opción B · Ejecutar desde el código

Requiere [Node.js](https://nodejs.org) 20 o superior.

```bash
cd "Proyecto mySpace/desktop"
```

```bash
npm install
```

```bash
npm start
```

Para generar el instalador en tu PC: `npm run dist` (queda en `desktop/dist`).

## Cómo está hecho

| Archivo | Función |
| --- | --- |
| `main.js` | Proceso principal: Dock global, ventanas de apps, bandeja, atajos, protocolo `myspace://` |
| `preload.js` | Puente seguro `window.myspaceDesktop` para el Dock y la página de inicio |
| `frame-preload.js` | Puente de la barra de título de las ventanas |
| `renderer/dock.html` · `dock.js` | Ventana transparente que monta el Dock compartido (`js/dock/mount.js`) |
| `renderer/titlebar.*` | Barra de título estilo macOS de las ventanas flotantes |

El código de la web y la extensión (`css/`, `js/`) se reutiliza sin copiarlo: Electron lo sirve con el protocolo `myspace://app/…`. Seguridad: `contextIsolation` y `sandbox` activados, sin `nodeIntegration`, y permisos limitados a notificaciones y micrófono (notas de voz).
