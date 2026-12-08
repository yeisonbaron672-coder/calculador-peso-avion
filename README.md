# AeroPeso — Calculador de Peso y Medidas de Equipaje

Aplicación web interactiva que permite a una **aerolínea** configurar el peso máximo y la capacidad de pasajeros de cada vuelo, y al **pasajero** calcular en tiempo real el peso máximo y las medidas exactas (`Alto × Ancho × Fondo` en cm y volumen en litros) que debe tener su maleta al comprar su ticket.

## Cómo usar

### Opción 1 (Directa, sin instalación)
Haz doble clic en el archivo **`index.html`** para abrir la aplicación directamente en tu navegador web (Chrome, Edge, Firefox, Safari).

### Opción 2 (Servidor local opcional)
```powershell
python -m http.server 8080
```
Luego abre `http://localhost:8080` en tu navegador.

## Funcionalidades principales

1. **Panel de Aerolínea**
   - Registro y edición de vuelos con plantillas de aeronaves reales (Airbus A320neo, Boeing 737-800, ATR 72-600, Boeing 787-9, Embraer E190) o valores personalizados.
   - Configuración del **peso máximo del avión** para pasajeros y equipaje, **cantidad de pasajeros** y **margen de seguridad opcional (%)**.
   - Cálculo automático del cupo por pasajero (`Peso efectivo ÷ Cantidad de pasajeros`).
   - Seguimiento en tiempo real de ocupación de asientos, carga comprometida y manifiesto de tickets emitidos.

2. **Portal de Compra de Ticket (Pasajero)**
   - Selección del vuelo disponible.
   - Ingreso interactivo (campo numérico o barra deslizante) del **peso corporal (kg)** y la **estatura (cm)**.
   - Cálculo en tiempo real de:
     - **Peso máximo permitido de maleta** (`Cupo por pasajero − Peso corporal`), con división automática en 2 piezas si supera el límite ocupacional IATA de 32 kg por pieza.
     - **Categoría de equipaje** (Artículo Personal, Cabina/Carry-On, Mediana o Grande de Bodega).
     - **Medidas exactas (`Alto × Ancho × Fondo` cm)** y **volumen útil (L)** ajustados según peso disponible y ergonomía de estatura, respetando los límites lineales IATA (≤ 115 cm cabina / ≤ 158 cm bodega).
     - **Comparativa visual SVG a escala** entre la estatura del pasajero y su maleta.
   - Emisión de **Pase de Abordaje y Etiqueta de Equipaje** imprimible o guardable en PDF.

## Pruebas automatizadas

Requiere Node.js 18+:
```powershell
node --test tests/*.test.js
```
