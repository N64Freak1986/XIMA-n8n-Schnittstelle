# Formcycle-seitige Konfiguration

Anleitung zur Einrichtung der HTTP-Request Workflow-Aktion in XIMA Formcycle,
um Formulardaten an n8n-Webhooks zu senden.

## Voraussetzungen

- Formcycle v7.x oder v8.x mit Zugriff auf den Workflow-Designer
- Netzwerk-Konnektivität zum n8n-Server (Port 5678 oder konfigurierter Port)
- HTTPS-Zertifikat auf dem n8n-Server (empfohlen)

---

## Schritt 1: Workflow-Aktion hinzufügen

1. Formular im **Designer** öffnen
2. Reiter **Workflow** wählen
3. Workflow-Ereignis auswählen (z.B. "Nach dem Absenden")
4. Neue Aktion hinzufügen → **HTTP-Request**

## Schritt 2: HTTP-Request konfigurieren

### Grundeinstellungen

| Einstellung | Wert |
|-------------|------|
| **URL** | `https://n8n.behoerde.example.de/webhook/formcycle-mail-pdf` |
| **HTTP-Methode** | `POST` |
| **Request-Typ** | `application/json` (für JSON) oder `multipart/form-data` (mit Dateien) |

### URL-Pfade je Use-Case

| Use-Case | Webhook-Pfad | Content-Type |
|----------|-------------|--------------|
| Mail mit PDF | `/webhook/formcycle-mail-pdf` | `application/json` |
| DMS-Ablage | `/webhook/formcycle-dms` | `multipart/form-data` |
| Fachverfahren | `/webhook/formcycle-fachverfahren` | `application/json` |
| Mehrstufiger Workflow | `/webhook/formcycle-workflow` | `application/json` |
| KI-Textanalyse | `/webhook/formcycle-textanalyse` | `application/json` |
| KI-Bildanalyse | `/webhook/formcycle-bildanalyse` | `multipart/form-data` |

### JSON-Body konfigurieren

Wählen Sie als Request-Typ "Eigener Inhalt" und geben Sie folgenden JSON-Body ein.
Verwenden Sie Formcycle-Platzhalter `[%..%]` für Formularfelder:

```json
{
  "vorgangsId": "[%$ID%]",
  "formularId": "[%$FORM_ID%]",
  "formularName": "[%$FORM_NAME%]",
  "vorname": "[%vorname%]",
  "nachname": "[%nachname%]",
  "email": "[%email%]",
  "betreff": "[%betreff%]",
  "datum": "[%$TIMESTAMP%]",
  "status": "[%$STATUS%]"
}
```

> **Hinweis:** Die Platzhalter `[%feldname%]` entsprechen den technischen Namen
> der Formularfelder im Formcycle-Designer. Systemplatzhalter beginnen mit `$`.

### Für Use-Case mit Dateien (DMS-Ablage)

Request-Typ: **multipart/form-data**

- Fügen Sie die Formularfelder als Parameter hinzu
- Fügen Sie Upload-Felder als Dateianhänge hinzu
- Formcycle sendet die Dateien automatisch als Multipart-Daten

## Schritt 3: Header konfigurieren (optional, empfohlen)

Für die Absicherung des n8n-Webhooks mit Header-Authentifizierung:

| Header | Wert |
|--------|------|
| `Content-Type` | `application/json` |
| `X-Webhook-Secret` | `<Ihr geheimer Schlüssel>` |
| `Authorization` | `Bearer <API-Token>` |

> In n8n können Sie im Webhook-Node unter "Authentication" die Header-Auth
> aktivieren und den erwarteten Header-Wert konfigurieren.

## Schritt 4: Antwort-Verarbeitung

Die HTTP-Request Aktion in Formcycle stellt folgende **Aktionsvariablen** bereit,
die in nachfolgenden Workflow-Aktionen verwendet werden können:

| Variable | Beschreibung |
|----------|-------------|
| `[%$RESULT%]` | Antwort-Body (JSON/Text) des n8n-Webhooks |
| `[%$STATUS_CODE%]` | HTTP-Statuscode (z.B. 200, 422) |
| `[%$ERROR%]` | Fehlermeldung bei Fehlschlag |

### Beispiel: Status aus n8n-Antwort auswerten

Nach der HTTP-Request Aktion können Sie eine **Bedingung** einfügen:

- Wenn `[%$STATUS_CODE%]` = `200` → Weiter im Workflow
- Wenn `[%$STATUS_CODE%]` ≠ `200` → Fehlerbehandlung (z.B. E-Mail an Admin)

---

## Schritt 5: Fehlerbehandlung

Aktivieren Sie in der HTTP-Request Konfiguration die Option
**"Kein Fehler bei HTTP 4xx/5xx"**, damit der Formcycle-Workflow nicht abbricht
und Sie den Fehler selbst behandeln können.

Empfohlene Fehlerbehandlung:

1. HTTP-Status prüfen (Bedingung im Workflow)
2. Bei Fehler: Retry oder alternative Aktion
3. Logging: Fehler in Formcycle-Protokoll schreiben
4. Benachrichtigung: Admin per E-Mail informieren

---

## Erweiterte Konfiguration

### Formcycle REST-API für Rückrufe von n8n

n8n kann über die Formcycle REST-API den Vorgangsstatus aktualisieren.
Dafür wird ein API-Zugang benötigt:

1. In Formcycle: **System** → **Benutzer** → API-Benutzer anlegen
2. API-Token generieren
3. In n8n: Credential vom Typ "Header Auth" anlegen mit:
   - Header Name: `Authorization`
   - Header Value: `Bearer <formcycle-api-token>`

### Typische Formcycle REST-Endpunkte

| Aktion | Methode | Endpunkt |
|--------|---------|----------|
| Vorgang abrufen | GET | `/api/vorgang/{id}` |
| Status aktualisieren | PUT | `/api/vorgang/{id}/status` |
| Vorgangsliste | GET | `/api/vorgaenge?status=&von=&bis=` |
| Datei herunterladen | GET | `/api/vorgang/{id}/datei/{dateiId}` |

> **Hinweis:** Die genauen API-Endpunkte hängen von der Formcycle-Version
> und Konfiguration ab. Prüfen Sie die API-Dokumentation Ihrer Installation.

---

---

## KI-Analyse Use-Cases (UC06 & UC07)

### UC06: KI-gestützte Formularfeld-Textanalyse

Der Webhook `/webhook/formcycle-textanalyse` erwartet einen JSON-Body mit den
Formularfeldern. Die n8n-KI analysiert automatisch Freitextfelder und gibt
strukturierte Ergebnisse zurück (Kategorie, extrahierte Daten, Zusammenfassung).

**Pflichtfelder im JSON-Body:**

```json
{
  "vorgangsId": "[%$ID%]",
  "formularId": "[%$FORM_ID%]",
  "formularName": "[%$FORM_NAME%]",
  "vorname": "[%vorname%]",
  "nachname": "[%nachname%]",
  "email": "[%email%]",
  "betreff": "[%betreff%]",
  "beschreibung": "[%beschreibung%]",
  "begruendung": "[%begruendung%]",
  "datum": "[%$TIMESTAMP%]"
}
```

> **Tipp:** Das optionale Feld `verfuegbareKategorien` (kommagetrennte Liste)
> erlaubt es, der KI behördenspezifische Kategorien für die Klassifizierung
> vorzugeben, z.B. `"verfuegbareKategorien": "Baugenehmigung, Gewerbeanmeldung, ..."`.

**n8n-Antwort (JSON):**

```json
{
  "status": "ok",
  "vorgangsId": "FC-2025-00042",
  "analyse": {
    "kategorie": "Sondernutzungsgenehmigung",
    "zustaendige_stelle": "Amt für Stadtplanung",
    "extrahierte_daten": { "personen": [], "daten": [], "orte": [], "betraege": [] },
    "zusammenfassung": "...",
    "vollstaendigkeit_prozent": 85,
    "prioritaet": "normal",
    "handlungsempfehlung": "..."
  }
}
```

---

### UC07: KI-Dokumenten- und Bildanalyse

Der Webhook `/webhook/formcycle-bildanalyse` erwartet `multipart/form-data` mit
der hochgeladenen Datei **und** dem Formularfeld `analyseart`.

#### Analyseart-Optionen

| Wert `analyseart` | Beschreibung | Typische Dateiformate |
|-------------------|--------------|----------------------|
| `biometrie` | Prüft Passfoto auf ICAO-9303-Konformität | JPEG, PNG |
| `rechnung` | Extrahiert strukturierte Rechnungsdaten | JPEG, PNG, PDF |
| `dokument` | Allgemeine Dokumenterkennung & Zusammenfassung | JPEG, PNG, PDF |

#### Formcycle HTTP-Request Konfiguration (multipart)

1. **Request-Typ:** `multipart/form-data`
2. **Formularfelder** als einzelne Parameter hinzufügen:

| Parameter | Wert |
|-----------|------|
| `vorgangsId` | `[%$ID%]` |
| `formularId` | `[%$FORM_ID%]` |
| `analyseart` | `[%analyseart%]` *(Dropdown-Feld im Formular)* |
| `vorname` | `[%vorname%]` |
| `nachname` | `[%nachname%]` |
| `email` | `[%email%]` |

3. **Datei-Upload-Feld** hinzufügen:
   - Typ: Datei
   - Name: `data` *(muss mit n8n-Workflow übereinstimmen)*
   - Quelle: Upload-Feld des Formulars (z.B. `[%passfoto%]` oder `[%dokument%]`)

#### Hinweise zu Dateigröße und -format

- Maximale Dateigröße: Einstellbar in n8n über `N8N_MAX_PAYLOAD_SIZE` (Standard: 16 MB, empfohlen: 64 MB für Bilder/PDFs)
- Bei PDFs analysiert Claude Vision nur die erste Seite; für mehrseitige PDFs empfiehlt sich eine Vorverarbeitung
- Unterstützte Bildformate: JPEG, PNG, GIF, WebP
- Für optimale Biometrieergebnisse: Mindestauflösung 600×800 Pixel, unkomprimiert

#### Beispiel: Formcycle-Formular mit Dropdown für Analyseart

Legen Sie im Formular ein **Dropdown-Feld** `analyseart` mit folgenden Werten an:

```
biometrie  → "Passfoto prüfen (Biometrie)"
rechnung   → "Rechnung / Beleg einreichen"
dokument   → "Allgemeines Dokument prüfen"
```

**n8n-Antwort (JSON) – Beispiel Biometrie:**

```json
{
  "status": "ok",
  "vorgangsId": "FC-2025-00099",
  "analyseart": "biometrie",
  "analyse": {
    "geeignet": false,
    "gesamtbewertung": "bedingt_geeignet",
    "kriterien": { "gesicht_frontal_sichtbar": true, "neutraler_hintergrund": false },
    "maengel": ["Hintergrund ist nicht neutral"],
    "empfehlung": "Bitte ein neues Foto vor neutralem Hintergrund aufnehmen."
  }
}
```

---

## KI-Credentials in n8n einrichten

Für UC06 und UC07 wird ein Anthropic API-Key benötigt:

1. In n8n: **Settings** → **Credentials** → **New Credential**
2. Typ: **HTTP Header Auth**
3. Name: `Anthropic API Key`
4. Header Name: `x-api-key`
5. Header Value: `sk-ant-...` *(Ihren API-Key von console.anthropic.com)*

> **Datenschutzhinweis (Behördenumfeld):** Prüfen Sie, ob die Nutzung der
> Anthropic Claude API mit Ihren Datenschutzvorgaben vereinbar ist. Für
> besonders schützenswerte Daten kann eine On-Premise-KI-Lösung (z.B. über
> Ollama) als Alternative konfiguriert werden.

---

## Netzwerk-Checkliste

- [ ] n8n-Server ist von Formcycle-Server erreichbar (Port 5678 oder Reverse Proxy)
- [ ] Formcycle-Server ist von n8n erreichbar (für Rückrufe)
- [ ] HTTPS/TLS ist für beide Richtungen konfiguriert
- [ ] Firewall-Regeln erlauben die Kommunikation
- [ ] DNS-Auflösung funktioniert in beide Richtungen
- [ ] Webhook-Authentifizierung ist konfiguriert
