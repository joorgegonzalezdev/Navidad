# Cartas a Santa 🎅

Página familiar para escribir una carta a Santa (una por persona) y ver las listas de deseos de los demás desde cualquier dispositivo.

**En vivo:** https://joorgegonzalezdev.github.io/Navidad/

- Página (estática): GitHub Pages, desde `index.html` en la raíz de `main`.
- API + base de datos: https://br-dawn-hat-benx61d5-cartas.compute.c-9.us-east-2.aws.neon.tech (Neon).

## Cómo funciona

- Sin inicio de sesión: al entrar te pregunta si quieres escribir tu carta o solo ver.
- Cada persona guarda **una** carta (nombre, mensaje, lista de deseos, estilo: Navideño, Grinch o Cascanueces). Se puede editar o eliminar.
- Al guardar recibes un **código secreto** (ej. `ABCD-EFGH`). El navegador lo recuerda; con él puedes editar tu carta desde otro dispositivo.
- "Mi familia" muestra las cartas de todos los demás y se actualiza cada 30 s.

## Arquitectura

- **Neon Functions** (Node 24): `src/server.js` sirve la página y la API JSON.
- **Neon Postgres** (proyecto `carta-santa`, tabla `cartas`), consultada por HTTP sin dependencias.
- Front sin frameworks: `public/index.html`, `public/styles.css`, `public/app.js` (se incrustan en el bundle).
- El código se guarda solo como hash SHA-256; los nombres son únicos sin importar mayúsculas.

| Método | Ruta | Uso |
| - | - | - |
| GET | `/api/cartas` | Todas las cartas |
| POST | `/api/cartas` | Crear carta → devuelve `codigo` |
| GET/PUT/DELETE | `/api/mia` | Tu carta (header `x-carta-codigo`) |

## Desarrollo

```bash
npm install
# .env con DATABASE_URL=... (cadena de conexión de Neon)
npm run dev      # http://localhost:8787
npm run build    # index.html (GitHub Pages) + dist/index.mjs + dist/function.zip
```

`index.html` en la raíz se genera desde `public/`; edita siempre `public/` y corre `npm run build`. Después haz commit y push para actualizar GitHub Pages. Solo hay que volver a publicar la función en Neon si cambias `src/server.js`.

Para publicar: `neon functions deploy cartas --src dist/index.mjs --no-bundle` (o sube `dist/function.zip` por la API de Neon).
