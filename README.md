# Me Vale V - Tito Double P

Landing fanmade para la canción "Me Vale V" de Tito Double P: letra sincronizada tipo karaoke, autoscroll, vinil con visualizador y reproductor con forma de onda.

## Qué tiene

- **Karaoke palabra por palabra**: los tiempos salen de alinear la letra con una transcripción de Whisper del mp3 (`timing.js`).
- **Autoscroll**: la página sigue la línea que suena. Si scrolleas a mano se pausa y regresa sola a los ~4 s (o con "Volver a la rola").
- **Ajuste fino de sincronía** con `[` / `]` (±0.1 s) o con los botones del final; se guarda en el navegador.
- **Modo SYNC** (`S`) para marcar a mano el inicio de cada línea.
- **Hero** con vinil que gira, brazo de tocadiscos, visualizador circular que reacciona a la música y brasas flotando.
- **Navegación lateral** por secciones con su minuto y su avance.
- **Reproductor flotante** con la forma de onda real como barra de progreso (arrastrable), línea anterior / siguiente, autoscroll, repetir y volumen.
- Controles en la pantalla de bloqueo y teclas multimedia (Media Session).
- Responsive (celular incluido) y respeta "reducir movimiento".

## Rendimiento

- Las animaciones continuas solo usan `transform` / `opacity` (las mueve la GPU).
- Un solo `requestAnimationFrame`; el vinil y las brasas no se dibujan cuando no están en pantalla.
- **Calidad adaptativa**: si el equipo no sostiene ~50 fps en el hero, se apagan las brasas y el visualizador se aligera automáticamente.
- El mp3 se precarga completo (con % en la intro), así adelantar funciona aunque el servidor no soporte peticiones de rango.

## Atajos de teclado

| Tecla | Acción |
|---|---|
| `Espacio` | Play / pausa |
| `←` / `→` | Retroceder / adelantar 5 s |
| `↑` / `↓` | Línea anterior / siguiente |
| `[` / `]` | Letra antes / después (0.1 s) |
| `A` | Autoscroll |
| `L` | Repetir |
| `M` | Silenciar |
| `S` | Modo sincronizar |

## Archivos

- `index.html` — estructura
- `styles.css` — diseño
- `script.js` — reproductor, karaoke, autoscroll, visuales y animaciones
- `timing.js` — tiempos por palabra de cada línea y picos de la forma de onda
- `vendor/` — GSAP 3.13 (core, ScrollTrigger, ScrollToPlugin, SplitText), incluido localmente para que funcione sin internet
- `me-vale-v.mp3` — la canción
- `ABRIR.bat` — levanta un servidor local y abre la página

## Cómo abrirla

Doble clic en `ABRIR.bat`, o en la carpeta del proyecto:

```bash
python -m http.server 8080
```

y abre `http://localhost:8080`. Se recomienda servirla por http (no abrir el archivo directo) para que funcione el visualizador real.

## Si cambias la letra

`timing.js` trae una entrada por cada `.lyric-line` del HTML, en orden. Si agregas o quitas líneas, vuelve a generar los tiempos o usa el modo SYNC.
