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

### Option A: Anthropic Cloud API (schneller Einstieg)

Für UC06 und UC07 wird ein Anthropic API-Key benötigt:

1. In n8n: **Settings** → **Credentials** → **New Credential**
2. Typ: **HTTP Header Auth**
3. Name: `Anthropic API Key`
4. Header Name: `x-api-key`
5. Header Value: `sk-ant-...` *(Ihren API-Key von console.anthropic.com)*

> **Datenschutzhinweis:** Prüfen Sie, ob die Nutzung der Anthropic Claude API
> mit Ihren Datenschutzvorgaben (DSGVO, BSI-Grundschutz) vereinbar ist.
> Für Behörden mit erhöhten Datenschutzanforderungen → **Option B verwenden**.

---

### Option B: Lokal gehostete KI (Datensouveränität / Behördenumfeld)

Für Behörden, die keine personenbezogenen Daten an externe Cloud-Dienste
übermitteln dürfen, empfiehlt sich eine **selbst betriebene KI-Lösung**.

#### Empfohlene Lösung: Ollama

[Ollama](https://ollama.com) ist ein Open-Source-LLM-Server, der auf eigener
Hardware läuft und multimodale Modelle (Text + Bild) unterstützt.

**Schritt 1: Ollama zum Docker Compose Stack hinzufügen**

Fügen Sie folgenden Block in `docker/docker-compose.yml` unter `services:` ein:

```yaml
ollama:
  image: ollama/ollama:latest
  restart: unless-stopped
  ports:
    - "11434:11434"
  volumes:
    - ollama_data:/root/.ollama
  networks:
    - n8n-net
  # GPU-Unterstützung (NVIDIA) – Kommentarzeichen entfernen falls vorhanden:
  # deploy:
  #   resources:
  #     reservations:
  #       devices:
  #         - driver: nvidia
  #           count: 1
  #           capabilities: [gpu]
```

Und unter `volumes:` ergänzen:
```yaml
  ollama_data:
```

**Schritt 2: Multimodales Modell herunterladen**

Nach dem Start das gewünschte Vision-Modell laden:

```bash
# Empfohlene Modelle für Dokumentenanalyse (Vision-fähig):
docker exec -it <ollama-container> ollama pull llama3.2-vision   # 11B – gut für Dokumente
docker exec -it <ollama-container> ollama pull llava:13b          # bewährt für Bildanalyse
docker exec -it <ollama-container> ollama pull minicpm-v           # kompakt, Formularerkennung
```

| Modell | Stärken | RAM-Bedarf |
|--------|---------|-----------|
| `llama3.2-vision` | Texterkennung, strukturierte Ausgabe | ~8 GB |
| `llava:13b` | Bildanalyse, Objekterkennung | ~10 GB |
| `llava:7b` | Leichtgewichtig, schnell | ~6 GB |
| `minicpm-v` | Formularerkennung, kompakt | ~5 GB |

**Schritt 3: n8n Workflow auf Ollama umstellen**

In den Workflows 06 und 07: HTTP-Request-Node `KI-Textanalyse` bzw.
`KI-Dokumentenanalyse (Claude Vision API)` öffnen und folgende Werte ändern:

| Einstellung | Anthropic (Cloud) | Ollama (Lokal) |
|-------------|-------------------|----------------|
| **URL** | `https://api.anthropic.com/v1/messages` | `http://ollama:11434/api/chat` |
| **Modell** | `claude-sonnet-4-6` | `llama3.2-vision` |
| **Auth-Header** | `x-api-key: sk-ant-...` | *(kein Auth nötig)* |
| **API-Format** | Anthropic Messages API | Ollama Chat API |

**Angepasster JSON-Body für Ollama** (im HTTP-Request-Node):

```json
{
  "model": "llama3.2-vision",
  "stream": false,
  "messages": [
    {
      "role": "user",
      "content": [
        {
          "type": "image_url",
          "image_url": {
            "url": "={{ 'data:' + $json.mimeType + ';base64,' + $json.bildDaten }}"
          }
        },
        {
          "type": "text",
          "text": "={{ $json.requestBody.messages[0].content[1].text }}"
        }
      ]
    }
  ]
}
```

> **Hinweis:** Das Antwortformat von Ollama unterscheidet sich leicht von
> Anthropic. Den Antworttext lesen Sie aus:
> `$json.message.content` statt `$json.content[0].text`
> Passen Sie den Code-Node `KI-Ergebnis verarbeiten` entsprechend an.

**Schritt 4: Alternatives n8n Credential für Ollama**

Da Ollama keine Authentifizierung benötigt, können die Credential-Felder
leer gelassen oder das Node ohne Credential-Bindung betrieben werden.

---

#### Alternative: vLLM (OpenAI-kompatible API)

[vLLM](https://github.com/vllm-project/vllm) bietet eine OpenAI-kompatible
REST-API, die auf eigener Hardware läuft:

```bash
# vLLM mit Vision-Modell starten
docker run -p 8000:8000 vllm/vllm-openai \
  --model Qwen/Qwen2-VL-7B-Instruct \
  --dtype float16
```

**n8n-Konfiguration für vLLM:**

| Einstellung | Wert |
|-------------|------|
| **URL** | `http://vllm:8000/v1/chat/completions` |
| **Modell** | `Qwen/Qwen2-VL-7B-Instruct` |
| **Format** | OpenAI Chat Completions (identisch mit Anthropic-Format, außer dem `content`-Array) |

---

#### Entscheidungshilfe: Cloud vs. Lokal

| Kriterium | Anthropic Cloud | Ollama (Lokal) | vLLM (Lokal) |
|-----------|-----------------|----------------|--------------|
| Einrichtungsaufwand | Gering | Mittel | Hoch |
| Datenhoheit | Cloud (USA) | 100 % lokal | 100 % lokal |
| Bildqualität | Sehr hoch | Hoch (≥7B) | Hoch (≥7B) |
| Kosten | Pro Token | Eigene Hardware | Eigene Hardware |
| BSI-Grundschutz-konform | Prüfen | Ja | Ja |
| GPU erforderlich | Nein | Empfohlen | Ja |
| Offline-fähig | Nein | Ja | Ja |

---

## Formcycle Frontend-Integration: Asynchrone KI-Analyse

UC07 (Dokumentenanalyse) kann so konfiguriert werden, dass die KI-Analyse
**vor dem Formular-Submit** stattfindet und die extrahierten Daten die
Felder **automatisch vorausfüllt**.

### Ablauf

```
[Nutzer lädt Datei hoch]
         │
         ▼ (sofortiger JS-Fetch, kein Form-Submit)
[n8n analysiert per KI]
         │
         ▼
[JavaScript mappt JSON → Formularfelder]
         │
         ├─── isValidDocument = true  → Felder befüllt + grüne Meldung
         │
         └─── isValidDocument = false → Fehlermeldung, Felder leer
                                        (Nutzer gibt Daten manuell ein)
         │
         ▼
[Nutzer prüft/korrigiert Felder]
         │
         ▼
[Normaler Formular-Submit an Formcycle]
```

### Formcycle-Formular einrichten

**Benötigte Elemente im Designer:**

| Element | Typ | Alias / ID |
|---------|-----|-----------|
| Datei-Upload | Upload-Feld | `fahrzeugschein_foto` |
| Erfolgsmeldung | Textfeld / Container | ID: `fc_success_message` |
| Fehlermeldung | Textfeld / Container | ID: `fc_error_message` |
| Ladeindikator | Container / Bild | ID: `fc_loading_indicator` |
| KFZ-Kennzeichen | Eingabefeld | Alias: `tf_kennzeichen` |
| Hersteller | Eingabefeld | Alias: `tf_hersteller` |
| Typ / Variante | Eingabefeld | Alias: `tf_typ_variante` |
| Fahrgestellnummer | Eingabefeld | Alias: `tf_fahrgestellnummer` |
| ... (weitere Felder) | ... | ... |

**Tipp:** Erfolgs- und Fehlermeldungs-Container initial ausblenden
(CSS: `display: none`) – das JavaScript steuert die Sichtbarkeit.

### JavaScript einbinden

Das vollständige Integrationsscript finden Sie in:
[`examples/formcycle-javascript-dokument-analyse.js`](../examples/formcycle-javascript-dokument-analyse.js)

**Einbindung in Formcycle:**

1. Formular im Designer öffnen
2. Reiter **Quelltext** (oder Element vom Typ **Skript** einfügen)
3. Inhalt der `.js`-Datei einfügen
4. `CONFIG`-Block an das eigene Formular anpassen:
   - `webhookUrl`: URL des n8n-Webhooks
   - `uploadFeldAlias`: Alias des Upload-Felds
   - `feldMapping`: JSON-Schlüssel zu Formcycle-Feldnamen mappen

### Feedback-Steuerung über `isValidDocument`

Alle Analysemodi in n8n geben das Feld `isValidDocument` zurück:

| Analyseart | `isValidDocument = true` | `isValidDocument = false` |
|------------|--------------------------|--------------------------|
| `fahrzeugschein` | Fahrzeugschein erkannt | Kein/ungültiges Dokument |
| `biometrie` | Foto geeignet | Foto ungeeignet |
| `rechnung` | Rechnung erkannt | Kein Rechnungsdokument |
| `dokument` | Dokument erkannt | Unlesbares Bild |

Das JavaScript prüft dieses Feld und zeigt entsprechendes Feedback an –
unabhängig vom Analysemodus kann dasselbe Script für alle Dokumenttypen
verwendet werden (nur `CONFIG.analyseart` und `CONFIG.feldMapping` anpassen).

### Hinweis: `isValidDocument` vs. `isValidRegistrationDocument`

Workflow **07b** (LangChain) gibt `isValidRegistrationDocument` zurück
(Name wie im Structured Output Parser definiert). Der Code-Node im Workflow
ergänzt automatisch `isValidDocument` als Alias:

```javascript
// Im Workflow 07b automatisch ergänzt:
analyse.isValidDocument = analyse.isValidRegistrationDocument;
```

Das Formcycle-JavaScript (`formcycle-javascript-dokument-analyse.js`) prüft
`isValidDocument` – es ist deshalb mit **beiden** Workflow-Varianten kompatibel.

---

## Netzwerk-Checkliste

- [ ] n8n-Server ist von Formcycle-Server erreichbar (Port 5678 oder Reverse Proxy)
- [ ] Formcycle-Server ist von n8n erreichbar (für Rückrufe)
- [ ] HTTPS/TLS ist für beide Richtungen konfiguriert
- [ ] Firewall-Regeln erlauben die Kommunikation
- [ ] DNS-Auflösung funktioniert in beide Richtungen
- [ ] Webhook-Authentifizierung ist konfiguriert
