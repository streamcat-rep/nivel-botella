'use strict';
const HISTORIAL = 'https://raw.githubusercontent.com/streamcat-rep/nivel-botella/datos/historial.json';
const GUARDADO = 'botella-acceso'; // El mismo acceso recordado que usa el panel
const $ = id => document.getElementById(id);

function estado(texto, aviso) {
  $('estado').textContent = texto;
  $('estado').className = aviso ? 'aviso' : '';
}

async function abrir(usuario, clave, recordar) {
  $('entrar').disabled = true;
  estado('Descifrando el historial…');
  $('acceso').hidden = false;
  try {
    const r = await fetch(HISTORIAL).catch(() => null);
    if (!r?.ok) return estado('No se pudo descargar el historial', true);
    const sobre = await r.json();
    let lista;
    try { lista = await descifrar(sobre, usuario, clave); } catch { return estado('Usuario o contraseña incorrectos', true); }
    if (!lista.length) return estado('Todavía no hay lecturas guardadas');
    if (recordar) try { localStorage.setItem(GUARDADO, JSON.stringify({ usuario, clave })); } catch { /* Navegacion privada */ }
    $('clave').value = '';
    $('json').textContent = enTexto(lista);
    $('acceso').hidden = true;
    $('resultado').hidden = false;
    estado(lista.length === 1 ? '1 lectura' : lista.length.toLocaleString('es-ES') + ' lecturas');
  } finally { $('entrar').disabled = false; }
}

$('acceso').addEventListener('submit', e => {
  e.preventDefault();
  abrir($('usuario').value.trim(), $('clave').value, $('recordar').checked);
});
$('descargar').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([$('json').textContent], { type: 'application/json' }));
  a.download = 'historial.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('salir').addEventListener('click', () => {
  try { localStorage.removeItem(GUARDADO); } catch { /* Navegacion privada */ }
  $('json').textContent = '';
  $('resultado').hidden = true;
  $('acceso').hidden = false;
  estado('Entra con el mismo usuario y contraseña que en el panel');
});

let previo = null;
try { previo = JSON.parse(localStorage.getItem(GUARDADO)); } catch { /* Sin acceso recordado */ }
if (previo?.usuario && previo?.clave) abrir(previo.usuario, previo.clave, false);
else $('acceso').hidden = false;
