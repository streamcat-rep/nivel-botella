# Nivel de la botella

Panel que muestra en directo el nivel de agua que mide un ESP32 y lo envía por MQTT.

Web: <https://streamcat-rep.github.io/nivel-botella/>

## Historial

Cada 30 minutos, GitHub Actions lee el nivel actual y lo añade a [`historial.json`](https://github.com/streamcat-rep/nivel-botella/blob/datos/historial.json), en la rama `datos`:

```json
{"fecha":"2026-12-28T18:37:05+01:00","ml":750,"porcentaje":50,"agua_cm":12.5}
```

- La fecha es la hora de España, con su diferencia respecto a UTC.
- Si la placa está apagada o el sensor falla, no se anota nada.
- GitHub puede retrasar u omitir alguna ejecución.
- **El historial es público**, aunque el panel pida contraseña.

Necesita dos secretos en *Settings → Secrets and variables → Actions*: `MQTT_USUARIO` y `MQTT_CLAVE`. Usa un usuario que solo pueda leer.

Para anotar una lectura al momento: *Actions → Registrar nivel → Run workflow*.
