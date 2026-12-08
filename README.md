# AeroPeso — Sistema de Asignación y Cálculo de Equipaje por Avión

Aplicación web profesional donde la **aerolínea** configura el peso máximo y la cantidad de pasajeros de cada **avión** de su flota, y el **pasajero** sigue un flujo guiado post-compra (compra de ticket → ingreso de estatura y peso → certificado de maleta autorizada).

## Flujo de uso

### 1. Panel Aerolínea (Gestión de Aviones)
- Registra, edita o elimina **aviones** de la flota (modelo, matrícula/ID, **peso máximo del avión en kg** y **cantidad de pasajeros**).
- Calcula automáticamente el cupo equitativo por pasajero (`Peso máximo del avión ÷ Cantidad de pasajeros`).
- Supervisa el registro de tickets y equipajes calculados por aeronave.

### 2. Portal Pasajero (Flujo guiado en 3 pasos)
1. **Compra de Ticket:** El pasajero ingresa su nombre, elige trayecto y avión asignado, y confirma la compra.
2. **Datos para Maleta (Post-compra):** Tras confirmar el ticket, pasa automáticamente al módulo donde indica su **peso corporal (kg)** y **estatura (cm)**.
3. **Tu Maleta Autorizada:** Recibe su certificado imprimible/PDF con el **peso máximo permitido**, **medidas exactas (`Alto × Ancho × Fondo` en cm)**, volumen en litros e ilustración clara de su maleta.

## Ejecutar localmente o probar
- Abrir directamente **`index.html`** en cualquier navegador, o ejecutar `python -m http.server 8080`.
- Ejecutar pruebas automatizadas:
  ```powershell
  node --test tests/calculator.test.js tests/store.test.js tests/dom-integrity.test.js
  ```
