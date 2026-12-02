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
