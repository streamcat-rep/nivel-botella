'use strict';
// Lee el nivel actual por MQTT y lo añade a un JSON cifrado. Lo ejecuta GitHub Actions cada 30 minutos.
// Uso: node registrar.cjs ruta/historial.json   (antes, npm ci)
const fs = require('node:fs');
const mqtt = require('mqtt');
const { cifrar, descifrar } = require('./cifrado.js');

const BROKER = process.env.MQTT_BROKER || 'wss://vf626416.aka.eu-central-1.emqxsl.com:8084/mqtt';
const ESPERA_MS = Number(process.env.ESPERA_MS) || 40000; // La placa publica cada 5 s
const ZONA = 'Europe/Madrid';
const archivo = process.argv[2] || 'historial.json';
const { MQTT_USUARIO: username, MQTT_CLAVE: password } = process.env;

function terminar(codigo, texto) {
  console.log(texto);
  process.exit(codigo);
}

// 2026-12-28T18:30:05+01:00
function fechaLocal(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA, hourCycle: 'h23', timeZoneName: 'longOffset',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${p.timeZoneName.replace('GMT', '') || '+00:00'}`;
}

async function anotar(d) {
  const previo = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, 'utf8')) : [];
  let lista; // Una lista sin cifrar es de antes de que se cifrara: se conserva
  try { lista = Array.isArray(previo) ? previo : await descifrar(previo, username, password); }
  catch { terminar(1, '::error::El historial está cifrado con otras credenciales: no se toca (ver README)'); }
  const lectura = { fecha: fechaLocal(new Date()), ml: Math.round(d.ml), porcentaje: Math.round(d.porcentaje * 10) / 10, agua_cm: d.agua_cm };
  lista.push(lectura);
  fs.writeFileSync(archivo, JSON.stringify(await cifrar(lista, username, password, previo.sal)) + '\n');
  terminar(0, `Anotada la lectura número ${lista.length}`); // Los registros de Actions son publicos: sin valores
}

if (!username || !password) terminar(0, '::warning::Faltan los secretos MQTT_USUARIO y MQTT_CLAVE: no se anota nada');

let conectado = false;
const cliente = mqtt.connect(BROKER, {
  username, password, clientId: 'registro-' + Math.random().toString(16).slice(2, 12),
  reconnectPeriod: 5000, connectTimeout: 10000, timerVariant: 'native',
});
cliente.on('connect', () => {
  conectado = true;
  cliente.subscribe('botella/datos', (error, permisos) => {
    if (error || permisos?.some(p => p.qos >= 128)) terminar(1, '::error::Este usuario no puede leer botella/datos');
  });
});
cliente.on('error', e => {
  if ([4, 5, 134, 135].includes(e.code)) terminar(1, '::error::Usuario o contraseña incorrectos');
});
let anotando = false;
cliente.on('message', (topic, contenido, paquete) => {
  if (paquete.retain || anotando) return; // Puede ser antiguo: solo vale un dato en directo
  let d;
  try { d = JSON.parse(contenido.toString()); } catch { return; }
  if (d?.ok === true && [d.ml, d.porcentaje, d.agua_cm].every(Number.isFinite)) { anotando = true; anotar(d); }
});
setTimeout(() => conectado
  ? terminar(0, '::warning::La placa no envía lecturas válidas: no se anota nada')
  : terminar(1, '::error::No se pudo conectar con el broker'), ESPERA_MS);
