# Sonidos

Archivos de audio que reproducen las alertas de la app.

| Sonido | Dónde suena | Cuándo |
|---|---|---|
| `llamar-mesero.ogg` + `llamar-mesero.mp3` | Cliente (`/mesa`) | Cuando el mesero marca la solicitud como "en camino" |
| Beep (WebAudio) | Admin (`/admin`) | Cuando llega una nueva alerta/solicitud |

Los sonidos del cliente se entregan en **dos formatos** y `AlertaSonidoProvider` (`src/components/AlertaSonido.tsx`) elige el primero que el navegador soporte:

1. **`.ogg` (Opus)** — el principal. Mejor compresión a bitrate bajo: un aviso
   de ~1 s en mono a 32 kbps pesa 3–5 KB. Chrome, Edge, Firefox y Android.
2. **`.mp3`** — el respaldo, para Safari/iOS viejo y cualquier navegador que no
   lea Opus.

El sonido del admin se genera con WebAudio (no requiere archivos). Mientras los archivos del cliente no existan, la acción funciona igual y simplemente no suena.

## Cómo generar sonidos del cliente

Partiendo de un WAV (`fuente.wav`), con ffmpeg:

```bash
ffmpeg -i fuente.wav -ac 1 -c:a libopus -b:a 32k llamar-mesero.ogg
ffmpeg -i fuente.wav -ac 1 -b:a 64k llamar-mesero.mp3
```

`-ac 1` lo pasa a mono: para un aviso corto no se nota y pesa la mitad.
Que dure menos de 1 segundo; lo cargan celulares con datos móviles.
