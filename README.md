# Nivel de la botella

Panel que muestra en directo el nivel de agua que mide un ESP32 y lo envía por MQTT.

Web: <https://streamcat-rep.github.io/nivel-botella/>

## Historial

Cada 30 minutos, GitHub Actions lee el nivel actual y lo añade a `historial.json`, en la rama `datos`. El archivo está **cifrado** con el usuario y la contraseña del panel (PBKDF2 y AES-GCM).

Para verlo o descargarlo: <https://streamcat-rep.github.io/nivel-botella/api/>, con las mismas credenciales. La página lo descifra en el navegador y permite filtrar por fecha, también desde la dirección: `/api/?desde=2026-12-01&hasta=2026-12-31` (los dos días incluidos). Cada lectura es así:

```json
{"fecha":"2026-12-28T18:37:05+01:00","ml":750,"porcentaje":50,"agua_cm":12.5}
```

- La fecha es la hora de España, con su diferencia respecto a UTC.
- Si la placa está apagada o el sensor falla, no se anota nada.
- GitHub puede retrasar u omitir alguna ejecución.

Necesita dos secretos en *Settings → Secrets and variables → Actions*: `MQTT_USUARIO` y `MQTT_CLAVE`, los mismos con los que se entra en el panel. Usa un usuario que solo pueda leer y una contraseña larga y aleatoria: el archivo cifrado es público y alguien podría intentar adivinarla.

Para anotar una lectura al momento: *Actions → Registrar nivel → Run workflow*.

Si cambias la contraseña, descarga antes el historial y borra `historial.json` de la rama `datos`: empezará uno nuevo con la contraseña nueva.
