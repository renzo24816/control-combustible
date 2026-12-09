# Control de Combustible — Gestión de Flota, Stock y Fundos (Firebase)

Aplicación web empresarial desarrollada con **React, TypeScript, Vite, Tailwind CSS** y **Firebase (Authentication + Cloud Firestore)** para el registro y control en tiempo real de combustible (Petróleo y Gasolina), vehículos, operadores, fundos, límites de consumo y administración de usuarios mediante código de acceso de 6 dígitos.

## Características principales

- **Autenticación segura con Firebase + Código de 6 dígitos**: Conexión verificada mediante Google Sign-In (`Firebase Auth`) y validación automática de perfil operativo mediante código de 6 dígitos (código inicial de administrador por defecto: `123456`, editable desde el módulo **Usuarios**).
- **Panel de Inicio (Resumen)**: Stock actual por tipo de combustible, consumo total en galones y costo, entradas vs salidas, cantidad por confirmar, alertas de límites y ranking de vehículos, operadores y fundos con mayor consumo.
- **Módulo Combustible**: Registro de entradas y salidas con tipo de combustible (`Petróleo` por defecto o `Gasolina`), fecha `DD/MM/YYYY`, listas desplegables conectadas en vivo con Operadores, Vehículos y Fundos, labor a realizar, campo ingreso opcional, cantidad por confirmar opcional y validación de galones `> 0`.
- **Catálogos independientes**: Módulos dedicados para **Vehículos**, **Operadores** y **Fundos** (registro directo por nombre, buscador, edición, eliminación y paginación).
- **Límites de combustible**: Control diario, semanal o mensual por vehículo u operador con alertas en vivo al registrar salidas.
- **Administración de usuarios y roles**: Roles `Administrador`, `Supervisor`, `Operador` y `Solo Lectura` con códigos de 6 dígitos únicos y autorización de dispositivos/UIDs de Firebase en Cloud Firestore.
- **Exportación a Excel**: Descarga directa en formato `.xlsx` y botón **Copiar para Excel** listo para pegar (`Ctrl+V`) en hojas de cálculo.

## Estructura de Firebase

- `firebase-applet-config.json`: Configuración del proyecto y `firestoreDatabaseId`.
- `firebase-blueprint.json`: Esquema de entidades y colecciones de Firestore.
- `firestore.rules`: Reglas de seguridad con validación estricta de campos, tipos, timestamps del servidor y control de acceso por empresa/administrador.

## Desarrollo local

```bash
npm install
npm run dev
```

## Despliegue en Vercel / GitHub

1. Sube este repositorio a GitHub.
2. Importa el proyecto en [Vercel](https://vercel.com) (utiliza `vercel.json` y `npm run build` con salida `dist/`).
3. En Firebase Console → Authentication → Settings → Authorized domains, agrega el dominio de tu despliegue en Vercel para habilitar el inicio de sesión con Google.
