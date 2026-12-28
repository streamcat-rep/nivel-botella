'use strict';
// Cifra y descifra el historial con el usuario y la contraseña (PBKDF2 + AES-GCM).
// Lo usan la web y registrar.cjs, asi que funciona en el navegador y en Node.
const VUELTAS = 600000;
const claves = new Map(); // Derivar la clave es lento a proposito: se hace una vez
const aB64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

function derivar(usuario, clave, sal) {
  const id = JSON.stringify([usuario, clave, sal]);
  if (!claves.has(id)) claves.set(id, (async () => {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(JSON.stringify([usuario, clave])), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: deB64(sal), iterations: VUELTAS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  })());
  return claves.get(id);
}

async function cifrar(lista, usuario, clave, sal = aB64(crypto.getRandomValues(new Uint8Array(16)))) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derivar(usuario, clave, sal), new TextEncoder().encode(JSON.stringify(lista)));
  return { sal, iv: aB64(iv), datos: aB64(datos) };
}

// Falla si las credenciales no son las que cifraron el archivo
async function descifrar(sobre, usuario, clave) {
  if (Array.isArray(sobre) && !sobre.length) return []; // Todavia sin lecturas
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(sobre.iv) }, await derivar(usuario, clave, sobre.sal), deB64(sobre.datos));
  return JSON.parse(new TextDecoder().decode(claro));
}

// La API de GitHub da la version actual (60 consultas por hora). La direccion raw
// puede servir copias de hace varios minutos: solo se usa si la API falla.
async function bajarHistorial() {
  const r = await fetch('https://api.github.com/repos/streamcat-rep/nivel-botella/contents/historial.json?ref=datos',
    { cache: 'no-cache', headers: { Accept: 'application/vnd.github.raw+json' } }).catch(() => null);
  if (r?.ok) return r.json();
  const s = await fetch('https://raw.githubusercontent.com/streamcat-rep/nivel-botella/datos/historial.json', { cache: 'no-cache' });
  if (!s.ok) throw new Error(s.status);
  return s.json();
}

const enTexto = lista => lista.length ? '[\n' + lista.map(x => JSON.stringify(x)).join(',\n') + '\n]\n' : '[]\n';
if (typeof module !== 'undefined') module.exports = { cifrar, descifrar };
