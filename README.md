# flags.flags — Quiz, ChronoFlag y Museo Histórico de Banderas

Aplicación web interactiva de vexilología e historia alojada en **GitHub Pages**: [`https://arixlariel.github.io/flags-flags/`](https://arixlariel.github.io/flags-flags/)

## Características (Fase 1)

- **100% SVG vectoriales en proporción oficial real**: `255` banderas modernas actualizadas (incluyendo Siria 2024, Kirguistán 2023, Honduras 2022) + `116` banderas históricas reales + `8` banderas adicionales (Soberana Orden Militar de Malta, Estados de reconocimiento limitado y micronaciones).
- **Línea temporal interactiva (`1900–2026`)**: viaja a cualquier año exacto y el sistema filtra automáticamente los estados existentes, la bandera que ondeaban ese año y las organizaciones activas.
- **Alcance basado en el espectro de soberanía**:
  - **ONU (`199` hoy)**: 193 Estados miembros + 2 observadores (Vaticano y Palestina) + 2 Estados en libre asociación (Islas Cook y Niue) + Antártida + Soberana Orden Militar de Malta.
  - **Completo (`261` hoy)**: añade Estados con reconocimiento limitado o *de facto* (Kosovo, Sáhara Occidental/RASD, Taiwán, Abjasia, Osetia del Sur, Chipre del Norte, Somalilandia, Transnistria), países constituyentes (Escocia, Gales, Inglaterra…), territorios no soberanos y micronaciones (Sealand, Liberland).
- **3 modalidades de Quiz** con duración **Blitz (`15`)**, **Estándar (`40`)** y **Completo (`Todas`)**:
  - **Clásico**: adivina el estado que representa una bandera entre **6 opciones** seleccionadas mediante un motor perceptual SVG (comparación directa, espejo horizontal/vertical, rotación, transposición, cantón e histograma cromático de la bandera exacta de ese año) + grafo de banderas gemelas y trampas de nombre (atajos `1–6` y `Enter`).
  - **Inverso**: adivina la bandera que representa un estado entre **6 opciones** aplicando exactamente los mismos mecanismos de similitud perceptual y trampas.
  - **Competitivo**: escribe el nombre del estado a mano y a ciegas (sin autocompletado) con cronómetro de centésimas (`0.01s`); puntuación continua de hasta `1.000 pts` por pregunta según velocidad, cada pista resta un `25%` (`-25%` / `-50%` / `-75%`) y *Mostrar respuesta* solo se desbloquea tras gastar las 3 pistas (`0 pts`).
- **Continentes (incluyendo Antártida — 5 territorios ISO) + candado en Organizaciones**: las organizaciones solo se desbloquean cuando está seleccionado *Todo el mundo*, evitando combinaciones sin sentido.
- **ChronoFlag**: adivina el año exacto en el que estuvo vigente una bandera histórica, en **Mix Mundial** o en **especiales por país** (`48` países con múltiples banderas históricas).
- **Museo & Atlas Histórico**: galería completa filtrable por búsqueda, continente, organización y año; pulsa cualquier país para explorar toda su evolución cronológica de banderas y lanzar su ChronoFlag dedicado.

## Desarrollo local

```bash
npm install
npm run dev
```

## Regenerar dataset de banderas

```bash
python3 scripts/build-dataset.py
```
