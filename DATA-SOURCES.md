# Источники географических данных и атрибуция

## Спутниковая поверхность Земли

**NASA Blue Marble — Seamless Image Mosaic of the Earth (2002).** Используется глобальная equirectangular-текстура 2048 × 1024 px:

- Файл: <https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a002900/a002915/bluemarble-2048.png>
- Страница NASA и описание методики: <https://science.nasa.gov/svs/blue-marble-a-seamless-image-mosaic-of-the-earth-wms/>
- Источник изображений: NASA MODIS / NASA Goddard Space Flight Center; в оригинальной работе также использованы данные USGS GTOPO30 для топографической основы.

Это спутниковая мозаика поверхности, а не актуальная съёмка в реальном времени. Текстура нужна как физически узнаваемая основа глобуса; для live imagery потребуется отдельный tile/WMS-провайдер и его ключи/условия.

## Государственные границы

**Natural Earth — Admin 0 countries, масштаб 1:50m.**

- GeoJSON: <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson>
- Официальная страница проекта: <https://www.naturalearthdata.com/>
- Лицензия: Public Domain.

Если набор 1:50m недоступен, приложение использует обзорный fallback 1:110m:

<https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson>

Natural Earth показывает de facto границы по своему worldview-набору. Отдельные disputed territories и специальные территории могут кодироваться отдельно.

## Провинции и регионы (ADM1)

**Основной источник: geoBoundaries Open API.** Запрос для выбранной территории:

```text
https://www.geoboundaries.org/api/current/gbOpen/{ISO-3}/ADM1/
```

Приложение берёт `simplifiedGeometryGeoJSON`, если поле присутствует, иначе использует `gjDownloadURL`. API публичный и не требует ключа. Для каждого набора geoBoundaries отдаёт поставщика, год/период данных, лицензию и ссылку на исходный источник. Эти поля показываются в панели выбранной территории, когда ответ содержит их.

- Документация API: <https://www.geoboundaries.org/api>
- Научная публикация: Runfola et al. (2020), *geoBoundaries: A global database of political administrative boundaries*, PLOS ONE 15(4), e0231866: <https://doi.org/10.1371/journal.pone.0231866>.
- Лицензии: зависят от конкретного country-layer; часто CC-BY 4.0 или ODbL, но приложение не предполагает единую лицензию на все страны. Проверяйте `boundaryLicense`, `licenseSource` и условия поставщика.

## Резервные провинциальные границы

**Natural Earth Admin 1 — States and Provinces, масштаб 1:10m.** При недоступности geoBoundaries приложение один раз загружает общий GeoJSON и фильтрует подразделения по ISO-подобному коду Natural Earth.

- GeoJSON: <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson>
- Описание набора: <https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/>
- В наборе более 4 500 административных подразделений первого уровня; официальная страница перечисляет небольшие страны и отдельные территории, для которых ADM1 отсутствует.
- Лицензия: Public Domain.

## Используемая библиотека

**Globe.gl 2.46.2** — MIT License; библиотека визуализации на базе Three.js/WebGL.

- CDN: <https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js>
- Репозиторий и API: <https://github.com/vasturiano/globe.gl>

## Важное для дальнейшей разработки

Для игровой карты провинций перед релизом нужен отдельный этап валидации: проверить покрытие всех игровых стран, совпадение ADM0/ADM1 геометрий, уровни административной иерархии, спорные границы, лицензионные требования и размер геометрий. Для долгосрочной воспроизводимости следует зафиксировать снимки данных и версии, а не оставлять `current`/`master` URL как постоянный источник.
