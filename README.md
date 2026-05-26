# Plataforma de noticias económicas y geopolíticas

> Nombre provisional. **Estado: validación.** La aplicación todavía no existe. Primero se prueba, con un script en `scripts/`, si la selección de noticias funciona.
>
> **Objetivo:** aprender desarrollo full stack y terminar con una versión mínima que funcione.

## La idea

Una web abierta, sin login, que una vez al día muestra las **5 noticias internacionales** de economía y geopolítica más importantes, según lo que publican **medios chilenos**.

Cada noticia tiene:

- **Título**, con enlace al medio original
- Fecha
- **Palabras clave** obtenidas con un LLM
- **Resumen** en español
- **Imagen relacionada** con la persona, el lugar o el tema

En este proyecto, "predecir" significa que un LLM lee la noticia y obtiene sus palabras clave. No se pronostican precios ni eventos.

### Alcance


| Primera versión                            | Después                          | Fuera de alcance                |
| ------------------------------------------ | -------------------------------- | ------------------------------- |
| Pantalla principal con las 5 noticias del día | Historial que crece día a día | Cuentas de usuario              |
| Detalle de cada noticia                    | Tendencias de palabras clave     | Pronósticos económicos          |
| Proceso diario automático                  | Resúmenes semanales y mensuales  | Republicar artículos completos  |

## Cómo funciona

```mermaid
flowchart LR
  A[RSS de 5 medios chilenos] --> B[Filtrar por tema]
  B --> C[Palabras clave repetidas entre medios]
  C --> D[Agrupar por hecho y elegir 5]
  D --> E[LLM local: resumen y palabras clave]
  E --> F[Buscar imagen]
  F --> G[(PostgreSQL)]
  G --> H[API Express]
  H --> I[Web React]
```

1. **Titulares.** Se leen los RSS y se obtienen título, descripción, enlace, medio y fecha.
2. **Filtro.** Se dejan las noticias internacionales de economía y geopolítica.
3. **Selección.** Se buscan palabras clave que se repiten entre medios y se agrupan las notas sobre el mismo hecho. Gana el hecho cubierto por más medios distintos. Quedan 5.
4. **LLM.** Recibe el título y la descripción de las notas de cada hecho y devuelve un JSON con resumen, palabras clave, tema, países y personas. Se valida antes de guardarlo.
5. **Imagen.** Se busca según las personas, los lugares o el tema.
6. **Guardado.** Se guardan los resultados y los enlaces a las fuentes, no los artículos completos.

La selección usa el título y la descripción, sin LLM. Así el modelo resume solo 5 hechos y no todas las notas del día. Una sola palabra en común no basta para agrupar: dos notas pueden mencionar a Trump y tratar de hechos distintos.

### Reglas del proceso diario

- Se ejecuta una vez al día, con fecha de `America/Santiago`.
- Si una noticia del día anterior sigue entre las más importantes, se mantiene. Se guarda como el mismo hecho, con una posición nueva para ese día.
- Repetir el proceso el mismo día reemplaza el resultado de ese día, sin duplicar.
- Una fuente o una noticia que falla no detiene al resto.
- La web solo lee resultados listos, así que nunca espera al LLM.

## Stack potencial

Es una propuesta. Las piezas marcadas "por validar" dependen de las pruebas del plan.


| Pieza                | Propuesta                             | Estado      |
| -------------------- | ------------------------------------- | ----------- |
| Lenguaje             | TypeScript en todo el proyecto        | Propuesto   |
| Frontend             | React + Vite                          | Propuesto   |
| Backend              | Node.js + Express                     | Propuesto   |
| Base de datos        | PostgreSQL, en Docker para desarrollo | Propuesto   |
| Titulares            | RSS de medios chilenos                | En prueba   |
| LLM                  | Gemma 4 E2B con Ollama, en local      | Por validar |
| Imágenes             | Wikimedia Commons                     | Por validar |
| Tests                | Vitest, Supertest y Playwright        | Propuesto   |

Se mantienen Express y PostgreSQL porque crear una API propia es parte de lo que se quiere aprender. La versión de Node instalada es la 18; conviene actualizarla antes de crear el frontend.

### LLM

Se parte con un solo modelo: **Gemma 4 E2B con Ollama**, en local. No tiene costo por uso y [Ollama acepta un esquema JSON](https://docs.ollama.com/capabilities/structured-outputs) para la respuesta.

[Pesa desde 4,6 GB](https://registry.ollama.ai/library/gemma4), y el equipo de desarrollo tiene 14 GB de RAM, por lo que habrá que cerrar otros programas al ejecutarlo. La velocidad y la calidad en español están por probar.

Si no sirve, la primera alternativa es una API externa, como [Gemini Flash-Lite](https://ai.google.dev/gemini-api/docs/pricing). El código del modelo queda aislado en una carpeta para poder cambiarlo.

### Fuentes de noticias

RSS que respondieron con noticias el 30 de diciembre de 2026:

| Medio             | Feed |
| ----------------- | ---- |
| Diario Financiero | [General](https://www.df.cl/noticias/site/list/port/rss.xml) |
| La Tercera        | [Mundo](https://www.latercera.com/arc/outboundfeeds/rss/category/mundo/?outputType=xml) y [Pulso](https://www.latercera.com/arc/outboundfeeds/rss/category/pulso/?outputType=xml) |
| La Nación         | [General](https://www.lanacion.cl/feed/) |
| Cooperativa       | [Mundo](https://www.cooperativa.cl/noticias/site/tax/port/all/rss_2___1.xml) y [Economía](https://www.cooperativa.cl/noticias/site/tax/port/all/rss_6___1.xml) |
| Ex-Ante           | [General](https://www.ex-ante.cl/feed/) |

Que un RSS esté activo no significa que se pueda reutilizar libremente. Falta revisar las condiciones de cada medio antes de publicar. No se descargan las páginas de los artículos: se usa la descripción del RSS. Si una nota no trae descripción, se muestra sin resumen.

The Guardian y GDELT quedan fuera de la primera versión.

### Imágenes

Se busca en Wikimedia Commons, que indica la licencia y el autor de cada imagen, en este orden:

1. **El hecho concreto**, por ejemplo Trump firmando un tratado.
2. **La persona o el lugar principal**, por ejemplo un retrato de Trump o un mapa del estrecho de Ormuz.
3. **Una imagen genérica del tema**: comercio, energía, conflicto, bancos centrales.

El primer caso será poco frecuente en noticias del día. Cuando se use una foto de archivo, la web lo indica para que no parezca una foto del hecho. Siempre se muestran autor y licencia.

## Etapas de ejecución

### 1. Local

Todo corre en el equipo de desarrollo: PostgreSQL en Docker, API, web y LLM. El proceso diario es un comando propio (`npm run daily`) que se puede ejecutar a mano o programar con el sistema operativo.

### 2. Publicación


| Pieza                  | Propuesta                   | Límite a considerar                                                                                                                  |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Web                    | Sitio estático en Render   | Consume la cuota mensual de transferencia                                                                                             |
| API                    | Servicio gratuito en Render | [Se duerme tras 15 minutos sin uso](https://render.com/docs/free) y tarda cerca de 1 minuto en despertar                              |
| Base de datos          | Neon                        | [1 GB por proyecto](https://neon.com/faqs/free-plan-limits-and-quotas) en el plan gratis                                              |
| Proceso diario         | Equipo local                | Si el equipo está apagado, ese día no se actualiza                                                                                   |
| Tests                  | GitHub Actions              | Solo tests, sin LLM                                                                                                                  |

El modelo sigue corriendo en local. Al terminar, el mismo `npm run daily` guarda los resultados en la base de datos publicada: basta con cambiar la variable `DATABASE_URL`. La web nunca necesita acceso al equipo ni al modelo.

El PostgreSQL gratis de Render se descarta porque expira a los 30 días.

## Diseño inicial

```
scripts/         prueba de selección, guarda en Excel
client/          React + Vite
server/src/
  api/           rutas Express, solo lectura
  jobs/          daily.ts
  sources/       lectura de los RSS
  selection/     filtro, palabras clave, grupos y puntaje
  llm/           resumen y validación del JSON
  images/        búsqueda en Wikimedia e imágenes genéricas
  db/            migraciones y consultas
```

**Tablas**

| Tabla            | Contenido                                                                         |
| ---------------- | --------------------------------------------------------------------------------- |
| `events`         | el hecho: título, resumen, tema, países, imagen, autor y licencia                 |
| `articles`       | nota de un medio: título, descripción, enlace, medio, fecha y hecho al que pertenece |
| `daily_rankings` | fecha, hecho, posición y puntaje; permite que un hecho se repita en varios días   |
| `keywords`       | palabras clave                                                                    |
| `event_keywords` | relación entre hechos y palabras clave                                            |
| `job_runs`       | fecha, estado, errores y modelo usado en cada ejecución                           |

**Endpoints**


| Ruta                         | Devuelve                                                               |
| ---------------------------- | ---------------------------------------------------------------------- |
| `GET /api/news?date=`        | las 5 noticias de un día; por defecto, el último procesado            |
| `GET /api/news/:id`          | detalle de una noticia y los medios que la cubrieron                   |
| `GET /api/keywords/trending` | tendencias, en la etapa de historial                                   |

**Tests**

- **Unitarios:** duplicados, grupos, puntaje, noticias repetidas entre días y validación del JSON.
- **API:** rutas contra una base de datos de prueba.
- **De punta a punta:** la pantalla principal muestra título, palabras clave, resumen e imagen.

Los tests usan RSS guardados y un LLM simulado, para no depender de internet ni gastar cuota.

## Plan antes de construir

### 1. Validar la selección

```bash
cd scripts
npm install          # solo la primera vez
npm run titulares    # guarda en scripts/data/titulares.xlsx
```

Para probar un día pasado:

```bash
npm run titulares -- 2026-05-25
```

Los RSS solo traen lo reciente, así que para fechas pasadas se usan los archivos públicos de Diario Financiero, La Nación, Ex-Ante, BioBioChile y CNN Chile. La Tercera y Cooperativa no tienen un archivo utilizable. En BioBioChile y CNN Chile el título se reconstruye desde el enlace, sin tildes, y solo La Nación y Ex-Ante traen descripción.

Cierra el Excel antes de ejecutar el script. La columna "¿Buena elección?" es para anotar tu revisión. Las listas de palabras y los ajustes están en `scripts/palabras.ts`.

Si un solo tema domina el día, ocupa como máximo 2 de los 5 lugares (`maximoPorTema`).

- [ ]  Ejecutar el script de `scripts/` una vez al día durante una semana
- [ ]  Revisar en el Excel si las 5 noticias propuestas son buenas y si cada grupo trata un solo hecho
- [ ]  Revisar las noticias descartadas, para detectar importantes que se perdieron
- [ ]  Revisar condiciones de uso de los 5 medios

**Listo cuando:** en al menos 5 de 7 días, 4 de las 5 noticias parecen bien elegidas.

### 2. Probar el LLM local

- [ ]  Procesar unas 20 noticias del Excel con Gemma 4 E2B
- [ ]  Medir tiempo y porcentaje de JSON válido
- [ ]  Revisar a mano si el resumen es fiel a la descripción

**Listo cuando:** se confirma el modelo o se cambia por una API.

### 3. Cerrar el diseño

- [ ]  Probar la búsqueda de imágenes con esas mismas noticias
- [ ]  Bosquejar la pantalla principal y el detalle
- [ ]  Confirmar tablas y endpoints

**Listo cuando:** este README queda actualizado con las decisiones.

## Orden de construcción

1. Script de selección con salida a Excel
2. Base del proyecto, PostgreSQL local y migraciones
3. Proceso diario completo, con tests
4. API
5. Pantalla principal y detalle
6. Publicación, con el proceso diario en local
7. Historial y tendencias

## Riesgos


| Riesgo                                      | Cómo reducirlo                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| Un medio cambia o cierra su RSS             | Mantener 5 fuentes y registrar cuál falló                                            |
| Pocos medios cubren el mismo hecho          | Revisar los resultados de una semana y ajustar fuentes y puntaje                     |
| El LLM inventa datos en el resumen          | Pedir que use solo el texto entregado, mostrar siempre la fuente y revisar muestras  |
| La imagen no corresponde a la noticia       | Preferir una genérica ante la duda e indicar cuándo es de archivo                    |
| Derechos sobre textos e imágenes            | Resumir con palabras propias, enlazar la fuente y usar imágenes con licencia abierta |

**Limitación aceptada por ahora:** en las tendencias, dos nombres de lo mismo, como "Fed" y "Reserva Federal", se contarán por separado.

_Límites y precios consultados en diciembre de 2026 en las páginas enlazadas; algunas eran copias de octubre y noviembre. Conviene revisarlos antes de publicar._
