# AeroPeso — Consulta por Código de Ticket y Cálculo de Equipaje

Aplicación web profesional donde la **aerolínea** asigna el peso máximo y la cantidad de pasajeros por **avión**, y el **pasajero** ingresa únicamente su **código de ticket** para ver su avión, ruta y hora de vuelo, calcular su maleta, guardar el registro en la aerolínea y **descargar el PDF** oficial.

## Cómo funciona

### 1. Portal Pasajero
- Ingresa el **código de tu ticket** (ejemplos precargados: `AP-2041`, `AP-5189`, `AP-7730`).
- Visualiza de inmediato el **avión asignado**, la **hora de vuelo**, la **ruta** y el cupo por pasajero.
- En la misma pantalla indica tu **peso corporal (kg)** y **estatura (cm)** y presiona **Calcular y guardar datos de maleta**.
- Los datos quedan guardados automáticamente en el **Panel Aerolínea** y puedes **descargar directamente el archivo PDF** (`Maleta_<codigo>.pdf`) con el peso máximo y medidas exactas (`Alto × Ancho × Fondo` en cm).

### 2. Panel Aerolínea
- **Aviones (Peso y Pasajeros):** Registra, edita o elimina aviones definiendo peso máximo total (kg) y cantidad de pasajeros.
- **Tickets y Datos Guardados:** Crea códigos de ticket asociados a un avión/ruta/hora y consulta en tiempo real los equipajes calculados y guardados por los pasajeros (con opción de descargar su PDF).

## Pruebas automatizadas
```powershell
node --test tests/*.test.js
```
