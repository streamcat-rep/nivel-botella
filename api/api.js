'use strict';
const GUARDADO = 'botella-acceso'; // El mismo acceso recordado que usa el panel
const $ = id => document.getElementById(id);
let todas = [];
// El filtro va en la direccion: ?desde=2026-12-01&hasta=2026-12-31
const filtro = Object.fromEntries(['desde', 'hasta'].map(k => {
  const v = new URLSearchParams(location.search).get(k) || '';
  return [k, /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : ''];
}));

// Dia en España, el mismo que lleva cada lectura; atras = dias que se restan
function dia(atras = 0) {
  const d = new Date(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - atras);
  return d.toISOString().slice(0, 10);
}

function filtrar(desde, hasta) {
  Object.assign(filtro, { desde, hasta });
  $('desde').value = desde;
  $('hasta').value = hasta;
  const q = new URLSearchParams(Object.entries(filtro).filter(([, v]) => v)).toString();
  history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
  document.querySelectorAll('[data-dias]').forEach(b => b.setAttribute('aria-pressed', String(
    b.dataset.dias === '' ? !desde && !hasta : desde === dia(+b.dataset.dias) && hasta === dia())));
  const lista = todas.filter(x => (!desde || x.fecha.slice(0, 10) >= desde) && (!hasta || x.fecha.slice(0, 10) <= hasta));
  $('json').textContent = enTexto(lista);
  $('descargar').disabled = !lista.length;
  const n = x => x.toLocaleString('es-ES') + (x === 1 ? ' lectura' : ' lecturas');
  if (desde && hasta && desde > hasta) estado('La fecha «desde» es posterior a «hasta»', true);
  else if (!lista.length) estado(`Ninguna lectura en esas fechas, de ${n(todas.length)} en total`);
  else estado(lista.length === todas.length ? n(lista.length) : `${n(lista.length)} de ${todas.length.toLocaleString('es-ES')}`);
}

function estado(texto, aviso) {
  $('estado').textContent = texto;
  $('estado').className = aviso ? 'aviso' : '';
}

async function abrir(usuario, clave, recordar) {
  $('entrar').disabled = true;
  estado('Descifrando el historial…');
  $('acceso').hidden = false;
  try {
    const sobre = await bajarHistorial().catch(() => null);
    if (!sobre) return estado('No se pudo descargar el historial', true);
    if (Array.isArray(sobre) && sobre.length) return estado('GitHub aún sirve una copia antigua del historial. Prueba en unos minutos', true);
    let lista;
    try { lista = await descifrar(sobre, usuario, clave); } catch { return estado('Estas credenciales no abren el historial. Tienen que ser las mismas que los secretos MQTT_USUARIO y MQTT_CLAVE de GitHub', true); }
    if (!lista.length) return estado('Todavía no hay lecturas guardadas');
    if (recordar) try { localStorage.setItem(GUARDADO, JSON.stringify({ usuario, clave })); } catch { /* Navegacion privada */ }
    $('clave').value = '';
    todas = lista;
    $('acceso').hidden = true;
    $('resultado').hidden = false;
    filtrar(filtro.desde, filtro.hasta);
  } finally { $('entrar').disabled = false; }
}

$('acceso').addEventListener('submit', e => {
  e.preventDefault();
  abrir($('usuario').value.trim(), $('clave').value, $('recordar').checked);
});
for (const k of ['desde', 'hasta']) $(k).addEventListener('change', () => filtrar($('desde').value, $('hasta').value));
document.querySelectorAll('[data-dias]').forEach(b => b.addEventListener('click', () =>
  b.dataset.dias === '' ? filtrar('', '') : filtrar(dia(+b.dataset.dias), dia())));
$('descargar').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([$('json').textContent], { type: 'application/json' }));
  a.download = ['historial', filtro.desde && 'desde-' + filtro.desde, filtro.hasta && 'hasta-' + filtro.hasta].filter(Boolean).join('-') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('salir').addEventListener('click', () => {
  try { localStorage.removeItem(GUARDADO); } catch { /* Navegacion privada */ }
  todas = [];
  $('json').textContent = '';
  $('resultado').hidden = true;
  $('acceso').hidden = false;
  estado('Entra con el mismo usuario y contraseña que en el panel');
});

let previo = null;
try { previo = JSON.parse(localStorage.getItem(GUARDADO)); } catch { /* Sin acceso recordado */ }
if (previo?.usuario && previo?.clave) abrir(previo.usuario, previo.clave, false);
else $('acceso').hidden = false;
