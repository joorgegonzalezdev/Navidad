// Carta a Santa — función HTTP (Neon Functions, Node 24).
// Sirve la página y una API JSON pequeña respaldada por Postgres.
import { createHash, randomInt } from 'node:crypto';
import pagina from '../public/index.html';
import estilos from '../public/styles.css';
import app from '../public/app.js';

// Postgres de Neon por HTTP (sin dependencias: el paquete queda pequeño).
const pool = {
  async query(sql, params = []) {
    const url = process.env.DATABASE_URL;
    const r = await fetch(`https://${new URL(url).hostname}/sql`, {
      method: 'POST',
      headers: { 'Neon-Connection-String': url, 'content-type': 'application/json' },
      body: JSON.stringify({ query: sql, params }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(data.message || `Error de base de datos (${r.status})`);
      e.code = data.code || 'DB';
      throw e;
    }
    return { rows: data.rows || [], rowCount: data.rowCount ?? 0 };
  },
};

const html = pagina
  .replace('/*__ESTILOS__*/', estilos)
  .replace('/*__APP__*/', () => app.replace(/<\/script/gi, '<\\/script'));

const ESTILOS = new Set(['clasico', 'grinch', 'cascanueces']);
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0/O/1/I/L para dictarlo fácil
const COLUMNAS = 'id, nombre, estilo, mensaje, deseos, creada, actualizada';

const hash = (t) => createHash('sha256').update(t.trim().toUpperCase()).digest('hex');
const nuevoCodigo = () => {
  let c = '';
  for (let i = 0; i < 8; i++) c += ALFABETO[randomInt(ALFABETO.length)];
  return `${c.slice(0, 4)}-${c.slice(4)}`;
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const error = (mensaje, status = 400) => json({ error: mensaje }, status);

// "amazon.com/x" → "https://amazon.com/x"; solo http(s), cualquier otro esquema se descarta.
function normalizarLink(valor) {
  let s = String(valor ?? '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return '';
    if (!/^[\w-]+(\.[\w-]+)+([/?#:]|$)/i.test(s)) return '';
    s = `https://${s}`;
  }
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
}

function limpiarCarta(body, { parcial = false } = {}) {
  if (!body || typeof body !== 'object') throw new Error('Datos inválidos.');
  const out = {};
  if (!parcial || body.nombre !== undefined) {
    const nombre = String(body.nombre ?? '').trim().replace(/\s+/g, ' ');
    if (!nombre) throw new Error('Escribe tu nombre.');
    if (nombre.length > 40) throw new Error('El nombre es muy largo (máximo 40).');
    out.nombre = nombre;
  }
  if (!parcial || body.estilo !== undefined) {
    if (!ESTILOS.has(body.estilo)) throw new Error('Elige un estilo de carta.');
    out.estilo = body.estilo;
  }
  if (!parcial || body.mensaje !== undefined) {
    const mensaje = String(body.mensaje ?? '').trim();
    if (mensaje.length > 2000) throw new Error('El mensaje es muy largo (máximo 2000).');
    out.mensaje = mensaje;
  }
  if (!parcial || body.deseos !== undefined) {
    if (!Array.isArray(body.deseos)) throw new Error('La lista de deseos no es válida.');
    if (body.deseos.length > 30) throw new Error('Máximo 30 deseos por carta.');
    out.deseos = body.deseos
      .map((d) => {
        const texto = String(d?.texto ?? '').trim();
        const link = normalizarLink(d?.link);
        return { texto: texto.slice(0, 120), link: link.slice(0, 500), favorito: Boolean(d?.favorito) };
      })
      .filter((d) => d.texto);
  }
  return out;
}

async function leerJson(req) {
  try {
    return await req.json();
  } catch {
    throw new Error('Datos inválidos.');
  }
}

const tokenDe = (req) => (req.headers.get('x-carta-codigo') || '').trim();

async function api(req, ruta) {
  const metodo = req.method;

  if (ruta === '/api/cartas' && metodo === 'GET') {
    const { rows } = await pool.query(`SELECT ${COLUMNAS} FROM cartas ORDER BY creada`);
    return json({ cartas: rows });
  }

  if (ruta === '/api/cartas' && metodo === 'POST') {
    const datos = limpiarCarta(await leerJson(req));
    const codigo = nuevoCodigo();
    try {
      const { rows } = await pool.query(
        `INSERT INTO cartas (token_hash, nombre, estilo, mensaje, deseos)
         VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING ${COLUMNAS}`,
        [hash(codigo), datos.nombre, datos.estilo, datos.mensaje, JSON.stringify(datos.deseos)],
      );
      return json({ carta: rows[0], codigo }, 201);
    } catch (e) {
      if (e.code === '23505') return error(`Ya existe una carta con el nombre "${datos.nombre}". Si es tuya, recupérala con tu código.`, 409);
      throw e;
    }
  }

  if (ruta === '/api/mia') {
    const codigo = tokenDe(req);
    if (!codigo) return error('Falta tu código de carta.', 401);
    const h = hash(codigo);

    if (metodo === 'GET') {
      const { rows } = await pool.query(`SELECT ${COLUMNAS} FROM cartas WHERE token_hash = $1`, [h]);
      return rows[0] ? json({ carta: rows[0] }) : error('No encontramos una carta con ese código.', 404);
    }
    if (metodo === 'PUT') {
      const datos = limpiarCarta(await leerJson(req));
      try {
        const { rows } = await pool.query(
          `UPDATE cartas SET nombre = $2, estilo = $3, mensaje = $4, deseos = $5::jsonb, actualizada = now()
           WHERE token_hash = $1 RETURNING ${COLUMNAS}`,
          [h, datos.nombre, datos.estilo, datos.mensaje, JSON.stringify(datos.deseos)],
        );
        return rows[0] ? json({ carta: rows[0] }) : error('No encontramos tu carta.', 404);
      } catch (e) {
        if (e.code === '23505') return error(`Ya hay otra carta con el nombre "${datos.nombre}".`, 409);
        throw e;
      }
    }
    if (metodo === 'DELETE') {
      const { rowCount } = await pool.query('DELETE FROM cartas WHERE token_hash = $1', [h]);
      return rowCount ? json({ ok: true }) : error('No encontramos tu carta.', 404);
    }
  }

  return error('No encontrado.', 404);
}

// Orígenes que pueden llamar a la API desde el navegador (la página vive en GitHub Pages).
const ORIGENES = new Set([
  'https://joorgegonzalezdev.github.io',
  'http://localhost:8787',
  'http://localhost:8080',
]);

function conCors(req, res) {
  const origen = req.headers.get('origin');
  if (origen && ORIGENES.has(origen)) {
    res.headers.set('access-control-allow-origin', origen);
    res.headers.set('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.headers.set('access-control-allow-headers', 'content-type, x-carta-codigo');
    res.headers.set('access-control-max-age', '86400');
    res.headers.append('vary', 'Origin');
  }
  return res;
}

export default {
  async fetch(req) {
    const ruta = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
    if (ruta.startsWith('/api/')) {
      if (req.method === 'OPTIONS') return conCors(req, new Response(null, { status: 204 }));
      try {
        return conCors(req, await api(req, ruta));
      } catch (e) {
        if (e instanceof Error && !('code' in e)) return conCors(req, error(e.message, 400));
        console.error(e);
        return conCors(req, error('Algo salió mal en el taller de Santa. Intenta de nuevo.', 500));
      }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return error('Método no permitido.', 405);
    return new Response(html, {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
    });
  },
};
