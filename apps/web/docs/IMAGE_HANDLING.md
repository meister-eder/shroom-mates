# Bilder

- Redaktionelle Bilder liegen in `src/assets/images/`. In den Content-Schemas (`src/lib/content-schemas.ts`) sind sie `image()`-Felder; im Frontmatter steht der Pfad relativ zur Content-Datei (`../../assets/images/…`). Sveltia CMS schreibt ihn so (`media_folder`/`public_folder` je Collection in `public/admin/config.yml`).
- Ausgabe immer über `<Image>`/`<Picture>` aus `astro:assets` mit Breite, Höhe und Alt-Text. Vorgerenderte Seiten optimieren beim Build, SSR-Seiten zur Laufzeit über `/_image/`.
- Produktbilder kommen aus Medusa. `/_image/` lädt nur `/static/**` vom eigenen Backend (`remotePatterns` in `astro.config.mjs`) und liefert höchstens 1600 px und kein AVIF/SVG (`src/lib/image-service.ts`).
- Dateien in `public/` werden unverändert ausgeliefert, nur für Dinge mit fester Adresse (Favicons, `og:image`).
