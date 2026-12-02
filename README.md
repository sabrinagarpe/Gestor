# Mis Gastos — PWA de control de gastos para iPhone

Aplicación web progresiva (React + TypeScript + Vite + Tailwind + Recharts) para controlar gastos,
ingresos, gastos fijos y presupuesto mensual. Funciona 100 % offline: los datos se guardan en el
`localStorage` del dispositivo y se protegen con un PIN de 4 dígitos.

## Probar en local

```bash
npm install
npm run build     # comprueba TypeScript y genera dist/ (con service worker y manifest)
npm run preview   # sirve la versión de producción en http://localhost:4173
```

Para desarrollo con recarga en caliente: `npm run dev` (http://localhost:5173).

Para probarlo en el iPhone dentro de la misma red Wi-Fi: `npm run preview -- --host` y abre en Safari
la URL `http://<IP-del-PC>:4173`. (El service worker y la instalación completa como PWA requieren
HTTPS, así que la prueba definitiva es tras desplegar en Vercel.)

## Desplegar en Vercel

1. Sube el proyecto a un repositorio de GitHub.
2. En Vercel: *Add New → Project*, importa el repositorio. Detecta Vite automáticamente
   (Build command `npm run build`, Output directory `dist`).
3. Abre la URL en Safari en el iPhone → botón Compartir → **Añadir a pantalla de inicio**.

## Notificaciones de gastos fijos (opcional)

La app avisa por notificación push la tarde anterior a cada gasto fijo (iOS 16.4+, con la app
añadida a la pantalla de inicio). Lo hace la función `api/push.ts` + un cron diario de Vercel
(`vercel.json`, 18:00 UTC). Para el aviso, el servidor guarda la suscripción y el nombre, importe y
día de los gastos fijos; el resto de datos no sale del móvil.

Configuración en Vercel (una sola vez):

1. **Base de datos**: *Project → Storage → Create Database → Upstash for Redis* (plan gratuito) y
   conéctala al proyecto. Crea las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`
   (también valen `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
2. **Variables**: *Settings → Environment Variables*, añade `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`
   y `CRON_SECRET`. Para generarlas:
   ```bash
   npx web-push generate-vapid-keys
   node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
   ```
   Opcional: `VAPID_SUBJECT` (`mailto:tu@email` o una URL `https://`).
3. **Redeploy** del proyecto para que coja las variables.
4. En el iPhone: Ajustes de la app → *Notificaciones* → activar y «Enviar notificación de prueba».

## Sincronización cifrada en la nube (opcional)

Ajustes → *Sincronización en la nube*. Los datos siguen guardados en el móvil (la app funciona sin
conexión) y además se sube una copia **cifrada en el dispositivo** a Upstash Redis mediante
`api/sync.ts`. De la contraseña de sincronización se derivan (PBKDF2-SHA256, 600.000 iteraciones)
el identificador de la copia, una clave de acceso (el servidor solo guarda su hash) y la clave
AES-256-GCM, que nunca sale del dispositivo: el servidor no puede leer los datos. Si se olvida la
contraseña, la copia de la nube no se puede recuperar.

Los cambios de varios dispositivos se mezclan registro a registro (gana el cambio más reciente y los
borrados se propagan). Usa la misma base de datos que las notificaciones; no necesita variables nuevas.

## Estructura

```
public/            iconos (SVG, 192, 512, apple-touch-icon 180×180)
src/
  components/      pantallas, formularios y controles estilo iOS
  hooks/           useAppData (estado + persistencia), useLock (bloqueo por PIN)
  types/           tipos de dominio
  utils/           formato €, fechas, cálculo de presupuesto, copias de seguridad, PIN (SHA-256)
```

## Cálculo del presupuesto

`Presupuesto disponible = Ingresos del mes − Gastos fijos del mes (calendario) − Gastos variables del mes`

- Un gasto fijo **mensual** computa todos los meses desde su mes de inicio.
- Un gasto fijo **anual** computa solo en su mes (p. ej. el seguro del coche en octubre).
- Al marcar un gasto como «fijo/recurrente» desde el botón `+`, se añade al calendario (no se duplica
  como gasto variable).
