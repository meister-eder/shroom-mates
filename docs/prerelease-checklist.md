# Pre-Release-Checkliste

Stand: 2026-11-21, Branch `shop` (enthält `overhaul` komplett, `main` hängt auf Juni-Stand).
Quellen: Code-Durchsicht plus Dogfood-Test auf staging.shroom-mates.de.

`[x]` = in diesem Stand erledigt, `[ ]` = offen. **B** = Launch-Blocker.

## 0. Audit Dezember 2026

Behoben auf `audit/shop-hardening` (Details in den Commits). Offen, braucht Menschen oder Serverzugriff:

- [ ] **B** `medusa-payment-sumup` 0.2.2 auf npm veröffentlichen, dann im Backend statt des Git-Commits pinnen.
- [ ] **B** SumUp-Testzahlung auf Staging inkl. 3-D Secure (Karte 4200 0000 0000 0042) und danach eine Erstattung im Admin.
- [ ] **B** Backups: Cron laut `DEPLOYMENT.md` einrichten, Kopie außerhalb des Servers, eine Wiederherstellung testen.
- [ ] Alte Admin-Exporte im Upload-Volume löschen (siehe `DEPLOYMENT.md`, Order exports).
- [ ] Secret `DEPLOY_KNOWN_HOSTS` anlegen.
- [ ] CMS (`/admin/`) auf eigene Subdomain legen (Trennung vom Shop).
- [ ] Vor dem Launch Testbestellungen und Testkunden aus der Datenbank entfernen (entfällt, wenn Produktion wie in `DEPLOYMENT.md` mit eigener Datenbank startet).
- [ ] Getrockneter Pilz-Mix: Preis und Foto fehlen, bis dahin Entwurf.
- [x] Reishi-Cordyceps Tinktur ist Entwurf und von der Website entfernt. Vor einem Verkauf klären: Cordyceps militaris ist laut Novel-Food-Katalog der EU ein neuartiges Lebensmittel. Vor dem Verkauf mit der Lebensmittelaufsicht klären.
- [ ] **B** Tinkturen: vollständige Zutatenliste, Mindesthaltbarkeit und Alkoholangabe auf der Produktseite prüfen lassen.

## 1. Zahlung & Checkout

- [x] **B** SumUp-Kartenformular blieb leer („Locale error“): CSP `connect-src` erlaubte `gateway.sumup.com` nicht, das Widget lädt seine Locale-JSON per fetch von dort. Im `Caddyfile` ergänzt (Site- und Checkout-Policy). → Nach Deploy erneut testen.
- [x] Kein Fallback bei hängendem Widget: nach 15 s ohne `onLoad` erscheint jetzt „Zahlungswidget konnte nicht geladen werden“.
- [ ] **B** Volle SumUp-Matrix auf Staging: Erfolg, 3DS, Fehlerkarten, Decline-Beträge (11,00 / 42,01 / 42,76 / 42,91 €). Bei 3DS auf weitere CSP-Verstöße in der Konsole achten.
- [ ] **B** SumUp: Staging- und Live-Domain im SumUp-Konto erlaubt? Live-Keys für Produktion.
- [ ] **B** „Manuelle Zahlung (Test)“: auf Staging bewusst an (`ALLOW_MANUAL_PAYMENT: 'true'` in `deploy-server.yml`). Für Produktion `false` (Compose-Default) und Zahlungsart aus der Region entfernen. Testbestellung #5 auf Staging stornieren.
- [ ] **B** MwSt.: Pioppino wird mit 19 % berechnet. Sätze mit dem Steuerberater klären (frische Pilze, Growkits, Tinkturen, Versand), dann Steuerregeln in Medusa. AGB § Preise passend anpassen (oder Kleinunternehmer-Hinweis).
- [x] Leerer Checkout und Zahlungs-Status-Seite klebten am linken Rand (fehlender `shop-page`-Container).
- [x] Bestellseite zeigt Name und Adresse nur in den ersten 24 Stunden (`backend/src/api/order-privacy.ts`).

## 2. Rechtstexte (`packages/ui/src/legal/`)

Alle vier Seiten zeigen den „Entwurf“-Banner, solange `<mark class="legal-open|legal-check">` drin ist.

- [x] Geschäftsadresse auf Franz-Flemming-Straße 25, 04179 Leipzig umgestellt (Impressum, AGB, Datenschutz, Widerruf, Widerrufsformular, E-Mail-Footer, Widerrufs-Mail).
- [x] AGB/Widerruf verlinkten `shop.shroom-mates.de` (gibt es nicht mehr) → `shroom-mates.de/shop/` bzw. `/vertrag-widerrufen/`. E-Mail-Fallback `SHOP_URL` ebenso.
- [ ] **B** Impressum: Telefonnummer (oder Zeile streichen), USt-IdNr./W-IdNr. (oder Abschnitt streichen), Registereintrag eGbR (oder streichen).
- [ ] **B** AGB: Stand-Datum, Telefon, Express-Produkt (DHL …), Packstation ja/nein, Lieferzeiten (Shop sagt Standard 3–5 / Express 1–2 Werktage, `packages/ui/src/shop-facts.ts`; AGB-Platzhalter sagt 2–5, angleichen), Growkit-Versandtage, SumUp-Zahlungsarten, Antwortfrist Beschwerden, Garantie-Absatz (Wachstumsgarantie?), USt-Hinweis.
- [ ] **B** Widerruf: Telefon, Rücksendekosten (wer trägt sie?), „letzte Ware“ bei Teillieferungen, Siegel-Absatz Tinkturen nur bei echtem Siegel.
- [ ] **B** Datenschutz: Stand-Datum, Log-Löschfrist (Ziffer 2 sagt „z. B. 14 Tage“, Ziffer 17 sagt 30 Tage, angleichen), Web3Forms-Anschrift und AV-Vertrag/SCC, E-Mail-Provider für hey@, Umami-Löschfrist, Anschriften prüfen (netcup, SumUp, Datenschutzbehörde), GitHub-Pages-Abschnitt streichen, falls nicht mehr genutzt, nur aktivierte Zahlungsarten nennen, Resend-Region bestätigen. Die vielen gelben `legal-open`-Markierungen um bereits fertige Sätze nach Prüfung entfernen.
- [ ] **B** Gesamte Rechtstexte plus Button-Text „Zahlungspflichtig bestellen“ juristisch absegnen lassen.

## 3. Inhalte & Texte

- [ ] **B** Tinkturen-Texte rechtlich prüfen (keine Health Claims, Commit `2f18a28`); ebenso „Vitalpilze“ (Startseite) und „Pilzextrakte“ (FAQ).
- [x] Produkttexte in Medusa: Wirkversprechen („maximale Bioverfügbarkeit“) und englische Stellen raus.
- [ ] **B** Lebensmittel-Pflichtangaben auf Produktseiten frischer Pilze/Tinkturen: Lagerung, MHD/Verbrauchshinweis, Herkunft, ggf. Zutaten und Alkoholgehalt (Tinkturen). Mit Lebensmittelrecht abgleichen, Felder in Medusa ergänzen.
- [ ] FAQ: offener TODO-Kommentar „Umzug: Werksverkauf/Abholung/Termine in der Glasfabrik prüfen“ (`apps/web/src/content/faq-page/content.md`).
- [ ] Produktnamen Website vs. Shop angleichen (TODO.md M12).
- [ ] „Austernpilze“/„daily business“ auf Startseite, Pilze, Gastronomie, Über uns angleichen? (polish-report)
- [ ] Startseiten-Bubble „Neu: Wir sind umgezogen“: zum Launch noch gewollt?

## 4. Bilder

- [x] Produktbilder auf Staging: Einmal-Skript beim Deploy stellt alte Bild-Adressen auf `MEDUSA_BACKEND_URL` um.
- [ ] Produktbilder sind Sammelfotos: alle Growkits teilen `growkits.jpg`, beide Tinkturen `tinkturen.jpeg` (Seed). Eigene Fotos je Produkt hochladen.
- [x] Tinkturen-Seite: „Reishi + Cordyceps“ nutzt das generische `mushrooms.jpg`, Alt-Text behauptet „Getrocknete Reishi-Pilze“. Richtiges Foto oder Alt-Text anpassen (TODO.md M14, auch Titel über Flaschenetikett).
- [ ] Growkits-Seite „So funktioniert's“: 6 von 7 Schritten zeigen farbige Platzhalter-Kacheln mit Rasterpunkten, nur „Ernten“ hat ein Foto.
- [ ] Startseite „Von der Spore bis zur Ernte“ (Intro: „In vier Bildern“): „Substrat mischen“ und „Ernten & kompostieren“ sind Platzhalter-Kacheln.

## 5. Technik & Launch

- [x] Myzel-Wachstumseffekt auf der Startseite ausgeblendet (`showMycelium = false` in `LandingPage.astro`, Komponente bleibt erhalten).
- [x] Google-Maps-Link (Kontakt, Über uns) zeigt auf den verifizierten Ort; TODO in `LocationInfo.astro` erledigt.
- [ ] **B** Resend: Domain `shroom-mates.de` verifizieren (DNS), `RESEND_API_KEY` als Secret. Bestätigungs-, Shop- und Versandmail mit echter Adresse testen.
- [ ] Widerrufsformular und Kontaktformular einmal echt absenden.
- [x] Frische Pilze (Lion's Mane, Pioppino, Black Pearl, White Pearl) sind Entwürfe, per Einmal-Skript beim Deploy.
- [ ] Website-Link „auf Anfrage“ zum Kontaktformular.
- [ ] Mobil-Ansicht, Performance, Security-Header auf Staging prüfen (Dogfood nicht getestet).
- [ ] **B** Launch: `shop` nach `main` mergen, Produktions-Deploy einschalten (vorbereitet, `DEPLOYMENT.md`), Live-Domain, `ROBOTS_TAG` ohne noindex.
- [ ] `/ueber-uns/` ist jetzt in der Navigation; TODO.md L2 abhaken.
