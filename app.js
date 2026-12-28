'use strict';
const BROKER = 'wss://vf626416.aka.eu-central-1.emqxsl.com:8084/mqtt';
const GUARDADO = 'botella-acceso';
const HISTORIAL = 'https://raw.githubusercontent.com/streamcat-rep/nivel-botella/datos/historial.json';
const ANTIGUO_MS = 20000; // La placa publica cada 5 s
const MAX_PUNTOS = 2000;

const $ = id => document.getElementById(id);
let cliente = null;
let conectado = false;
let placa = '';       // online / offline
let ultimo = 0;       // Hora del ultimo dato en directo
let sensorOk = true;
const puntos = [];
let acceso = null;     // Credenciales en uso: tambien descifran el historial
let guardado = [];   // Lecturas que anota GitHub Actions cada 30 min

function leerGuardado() {
  try { return JSON.parse(localStorage.getItem(GUARDADO)); } catch { return null; }
}
function guardar(datos) {
  try {
    if (datos) localStorage.setItem(GUARDADO, JSON.stringify(datos));
    else localStorage.removeItem(GUARDADO);
  } catch { /* Navegacion privada */ }
}

function mostrarAcceso(mensaje) {
  $('acceso').hidden = false;
  $('panel').hidden = true;
  $('estado').textContent = mensaje || 'Sin conectar';
  $('estado').className = mensaje ? 'aviso' : '';
}

function pintarEstado() {
  if (!cliente) return;
  const antiguo = Date.now() - ultimo > ANTIGUO_MS;
  let texto = 'En directo';
  if (!conectado) texto = 'Conectando con el broker…';
  else if (placa === 'offline') texto = 'La placa está desconectada';
  else if (antiguo) texto = 'Sin datos recientes de la placa';
  else if (!sensorOk) texto = 'El sensor no da lectura';
  const bien = texto === 'En directo';
  $('estado').textContent = texto;
  $('estado').className = bien ? '' : 'aviso';
  $('panel').classList.toggle('antiguo', !bien);
  if (ultimo) $('hora').textContent = 'Último dato: ' + new Date(ultimo).toLocaleTimeString('es-ES');
}

function trazar(svg, puntos, corteMs, conFechas) {
  const w = svg.clientWidth, h = svg.clientHeight - (conFechas ? 22 : 0);
  if (!w) return;
  const x0 = 44, y = p => 10 + (100 - p) * (h - 20) / 100;
  let dibujo = [0, 50, 100].map(p =>
    `<path d="M${x0} ${y(p)}H${w}" stroke="var(--linea)"/><text x="0" y="${y(p) + 5}" font-size="13" fill="var(--suave)">${p} %</text>`).join('');
  if (puntos.length) {
    const t0 = puntos[0].t, rango = puntos.at(-1).t - t0 || 1;
    // Un hueco largo sin lecturas corta la linea en vez de inventarla
    const linea = puntos.map((p, i) => `${i && p.t - puntos[i - 1].t <= corteMs ? 'L' : 'M'}${(x0 + 4 + (p.t - t0) / rango * (w - x0 - 8)).toFixed(1)} ${y(p.v).toFixed(1)}h0`).join('');
    dibujo += `<path d="${linea}" fill="none" stroke="var(--agua)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (conFechas) {
      dibujo += `<text x="${x0}" y="${h + 16}" font-size="13" fill="var(--suave)">${fechaCorta(t0)}</text>`;
      if (puntos.length > 1) dibujo += `<text x="${w}" y="${h + 16}" font-size="13" text-anchor="end" fill="var(--suave)">${fechaCorta(puntos.at(-1).t)}</text>`;
    }
  }
  svg.innerHTML = dibujo;
}

const fechaCorta = t => new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const pintarHistorial = () => trazar($('historial'), puntos, ANTIGUO_MS, false);
const pintarGuardado = () => trazar($('guardado'), guardado.filter(p => p.t > Date.now() - 7 * 864e5), 2 * 3600e3, true);

async function cargarGuardado() {
  const mio = acceso;
  try {
    const r = await fetch(HISTORIAL, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    const lista = await descifrar(await r.json(), mio.usuario, mio.clave);
    if (mio !== acceso) return;
    guardado = lista.map(d => ({ t: Date.parse(d.fecha), ml: d.ml, v: Math.min(100, Math.max(0, d.porcentaje)) }))
      .filter(p => [p.t, p.ml, p.v].every(Number.isFinite));
  } catch {
    if (mio === acceso && !guardado.length) $('aviso-guardado').textContent = 'No se pudo cargar el historial';
    return;
  }
  $('aviso-guardado').textContent = 'Todavía no hay lecturas guardadas';
  $('aviso-guardado').hidden = guardado.length > 0;
  $('con-guardado').hidden = !guardado.length;
  $('lecturas').innerHTML = guardado.map((p, i) => {
    const cambio = i ? Math.round(p.ml - guardado[i - 1].ml) : 0;
    return `<tr><td>${fechaCorta(p.t)}</td><td>${Math.round(p.ml)} ml</td><td>${cambio ? (cambio > 0 ? '+' : '−') + Math.abs(cambio) + ' ml' : '–'}</td></tr>`;
  }).slice(-12).reverse().join('');
  pintarGuardado();
}

function recibirDatos(texto, retenido) {
  let d;
  try { d = JSON.parse(texto); } catch { return; }
  if (!d) return;
  if (!retenido) ultimo = Date.now();
  sensorOk = d.ok === true;
  if (sensorOk && [d.ml, d.porcentaje, d.agua_cm].every(Number.isFinite)) {
    const p = Math.min(100, Math.max(0, d.porcentaje));
    $('agua').style.transform = `translateY(${400 - p * 3.8}px)`;
    $('ml').textContent = Math.round(d.ml) + ' ml';
    $('porcentaje').textContent = Math.round(p) + ' % de la botella';
    $('altura').textContent = d.agua_cm.toLocaleString('es-ES') + ' cm de agua';
    if (retenido) $('hora').textContent = 'Último dato guardado, puede ser antiguo';
    else {
      puntos.push({ t: ultimo, v: p });
      if (puntos.length > MAX_PUNTOS) puntos.shift();
      pintarHistorial();
    }
  }
  pintarEstado();
}

function desconectar() {
  acceso = null;
  guardado = [];
  if (cliente) cliente.end(true);
  cliente = null;
  conectado = false;
}

function conectar(usuario, clave, recordar) {
  desconectar();
  $('acceso').hidden = true;
  $('panel').hidden = false;
  const c = mqtt.connect(BROKER, {
    username: usuario, password: clave,
    clientId: 'web-' + Math.random().toString(16).slice(2, 12),
    reconnectPeriod: 5000, connectTimeout: 10000, timerVariant: 'native',
  });
  cliente = c;
  pintarEstado();
  pintarHistorial();
  acceso = { usuario, clave };
  cargarGuardado();
  c.on('connect', () => {
    conectado = true;
    if (recordar) guardar({ usuario, clave });
    c.subscribe(['botella/datos', 'botella/estado'], (error, permisos) => {
      if (c !== cliente) return;
      if (error || permisos?.some(p => p.qos >= 128)) {
        desconectar();
        mostrarAcceso('Este usuario no tiene permiso para leer los datos');
      }
    });
    pintarEstado();
  });
  c.on('close', () => { if (c === cliente) { conectado = false; pintarEstado(); } });
  c.on('error', e => {
    if (c !== cliente || ![4, 5, 134, 135].includes(e.code)) return;
    desconectar();
    guardar(null);
    mostrarAcceso('Usuario o contraseña incorrectos');
  });
  c.on('message', (topic, contenido, paquete) => {
    if (c !== cliente) return;
    if (topic === 'botella/estado') { placa = contenido.toString(); pintarEstado(); }
    else recibirDatos(contenido.toString(), paquete.retain);
  });
}

$('acceso').addEventListener('submit', e => {
  e.preventDefault();
  const clave = $('clave').value;
  $('clave').value = '';
  conectar($('usuario').value.trim(), clave, $('recordar').checked);
});
$('salir').addEventListener('click', () => { desconectar(); guardar(null); mostrarAcceso(); });
new ResizeObserver(pintarHistorial).observe($('historial'));
new ResizeObserver(pintarGuardado).observe($('guardado'));
setInterval(() => { if (cliente) cargarGuardado(); }, 10 * 60000);
setInterval(pintarEstado, 2000);

const previo = leerGuardado();
if (previo?.usuario && previo?.clave) conectar(previo.usuario, previo.clave, true);
else mostrarAcceso();
