# El armario de Gi

Encontrar la ropa y saber dónde está guardada, y pedir outfits a una IA con lo que hay en el armario.

## Firebase

Proyecto `armario-gi` (plan gratuito, base de datos en Madrid). Su configuración está en `firebase-config.js`.
Si cambias `firestore.rules`, publícalo también en la consola: Firestore → Reglas.

Para usar otro proyecto:

1. En <https://console.firebase.google.com> crea un proyecto. No hace falta Google Analytics ni Cloud Storage.
2. **Firestore Database** → crear base de datos, en una región europea y en **modo de producción**.
3. Firestore → **Reglas**: pega el contenido de `firestore.rules` y publica.
4. **Authentication** → Método de acceso: activa **Anónimo** y **Google**.
5. Authentication → Configuración → **Dominios autorizados**: añade `gi-stylist-app.vercel.app`.
6. Configuración del proyecto → Tus apps → **Web** (`</>`): registra una app y copia los valores de `firebaseConfig` en `firebase-config.js`.

## Conectar el estilista

En Vercel → Settings → Environment Variables:

- `GEMINI_API_KEY` (obligatoria): se crea en <https://aistudio.google.com/apikey>. No la pongas nunca en el código.
- `GEMINI_MODEL` (opcional): por defecto, `gemini-3.6-flash`.

Vuelve a desplegar después de cambiarlas.

## Probar en local

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

- <http://localhost:4173/?demo>: prendas de ejemplo, sin Firebase ni IA.
- <http://localhost:4173/>: armario real. El estilista solo funciona en Vercel.

Pruebas automáticas: `npm test`.
