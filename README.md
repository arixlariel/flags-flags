# flags.flags — Quiz, ChronoFlag y Museo Histórico de Banderas

Aplicación web interactiva de vexilología e historia alojada en **GitHub Pages**: [`https://arixlariel.github.io/flags-flags/`](https://arixlariel.github.io/flags-flags/)

## Características (Fase 1)

- **100% SVG vectoriales en proporción oficial real**: `255` banderas modernas actualizadas (incluyendo Siria 2024, Kirguistán 2023, Honduras 2022) + `116` banderas históricas reales de Wikimedia Commons servidas localmente sin pérdida de calidad.
- **Línea temporal interactiva (`1900–2026`)**: viaja a cualquier año exacto (1900, 1914, 1922, 1939, 1945, 1960, 1989, 2026…) y el sistema filtra automáticamente los estados existentes, la bandera que ondeaban ese año y las organizaciones activas.
- **Organizaciones dinámicas (`20`)**:
  - **ONU + Observadores (`195` hoy: 193 miembros + Vaticano y Palestina)** y todos los territorios ISO.
  - **Organizaciones actuales con fechas reales de adhesión**: Unión Europea/CEE, OTAN, Commonwealth, Liga Árabe, Unión Africana, OEA, Mercosur, ASEAN, OPEP, BRICS+, G7 e Hispanohablantes.
  - **Organizaciones históricas desbloqueables según el año**: Sociedad de Naciones (`1920–1946`), Repúblicas de la URSS (`1922–1991`), Pacto de Varsovia (`1955–1991`), Aliados y Eje WWII (`1939–1945`), Triple Entente y Potencias Centrales WWI (`1914–1918`).
- **4 modalidades de Quiz** con duración **Blitz (`15`)**, **Estándar (`40`)** y **Completo (`Todas`)**:
  - **Opciones múltiples** (atajos `1–4` y `Enter`).
  - **Modo Trampa**: prioriza banderas visualmente parecidas (Rumanía/Chad, Mónaco/Indonesia/Polonia, cruces nórdicas, panárabes, panafricanas…).
  - **Modo Inverso**: elige la bandera correcta dado el país.
  - **Escribir + Pistas progresivas**: tolerante a tildes, mayúsculas, ES/EN y alias (`EEUU`, `URSS`, `UK`), con 3 pistas escalonadas.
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
