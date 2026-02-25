# XIMA Formcycle – n8n Schnittstelle

Integration zwischen [XIMA Formcycle](https://www.formcycle.eu/) und [n8n](https://n8n.io/) für typische Behörden-Use-Cases.

## Architektur-Überblick

```
┌─────────────────┐         ┌─────────────────┐         ┌──────────────────┐
│  XIMA Formcycle │───HTTP──▶│      n8n        │───REST──▶│  Fachverfahren   │
│  (Formular-     │  POST    │  (Workflow-     │  SOAP    │  DMS / Mail /    │
│   Management)   │◀─HTTP────│   Automation)   │◀─────── │  Datenbank       │
└─────────────────┘  Response└─────────────────┘         └──────────────────┘
```

### Kommunikationswege

| Richtung | Mechanismus | Beschreibung |
|----------|-------------|--------------|
| Formcycle → n8n | HTTP-Request Workflow-Aktion | Formcycle sendet Formulardaten per POST an n8n Webhook |
| n8n → Formcycle | HTTP-Request Node | n8n ruft Formcycle REST-API auf (Status, Daten lesen) |
| n8n → Drittsysteme | HTTP-Request / spez. Nodes | n8n orchestriert DMS, Mail, Fachverfahren etc. |

---

## Voraussetzungen

### Formcycle-Seite
- XIMA Formcycle **v7.x oder v8.x**
- Zugriff auf den **Workflow-Designer** (Workflow-Aktion: HTTP-Request)
- Netzwerk-Konnektivität zwischen Formcycle-Server und n8n-Instanz
- Optional: API-Benutzer / Token für authentifizierte Rückrufe

### n8n-Seite
- n8n **v1.x+** (Self-Hosted empfohlen für Behörden – Datensouveränität)
- Webhook-Node als Trigger (empfängt Daten von Formcycle)
- HTTP-Request-Node (sendet Anfragen an Formcycle / Drittsysteme)
- Optional: Credentials für DMS, Mail-Server, Datenbank etc.
- Für KI-Use-Cases (UC06/UC07): Anthropic API-Key als HTTP-Header-Auth Credential

### Infrastruktur
- Docker / Docker Compose (siehe `docker/docker-compose.yml`)
- TLS/HTTPS zwischen allen Komponenten (Pflicht im Behördenumfeld)
- Reverse Proxy (z.B. nginx/Traefik) vor n8n für HTTPS-Terminierung

---

## Use-Cases

### 1. Mail mit PDF-Anhang

**Ablauf:** Formular-Einreichung → n8n → PDF generieren → E-Mail versenden

```
Formcycle ──POST──▶ n8n Webhook ──▶ PDF-Service ──▶ SMTP / Mail-Node
                     │                                    │
                     └── Formulardaten als JSON ──────────┘
```

**Benötigte Komponenten:**
- Formcycle: HTTP-Request Workflow-Aktion (POST, JSON-Body mit Formulardaten)
- n8n: Webhook-Node (Trigger), HTML-to-PDF oder externer PDF-Service, E-Mail-Node (SMTP)
- PDF-Erzeugung: Gotenberg, wkhtmltopdf-Service, oder n8n Code-Node mit PDF-Library

**Workflow-Template:** [`workflows/01-mail-mit-pdf.json`](workflows/01-mail-mit-pdf.json)

---

### 2. DMS-Ablage (Dokumenten-Management-System)

**Ablauf:** Formular-Einreichung → n8n → Dokument im DMS ablegen

```
Formcycle ──POST──▶ n8n Webhook ──▶ PDF erstellen ──▶ DMS (REST/CMIS)
                     │                                    │
                     └── Metadaten + Dateien ─────────────┘
```

**Benötigte Komponenten:**
- Formcycle: HTTP-Request mit multipart/form-data (Dateien + Metadaten)
- n8n: Webhook-Node, HTTP-Request-Node für DMS-API
- DMS-Anbindung: CMIS-kompatibles DMS (z.B. Alfresco, nscale, d.velop) oder REST-API

**Workflow-Template:** [`workflows/02-dms-ablage.json`](workflows/02-dms-ablage.json)

---

### 3. Fachverfahren-Anbindung (SOAP/REST)

**Ablauf:** Formular-Einreichung → n8n → Fachverfahren aufrufen → Ergebnis zurückmelden

```
Formcycle ──POST──▶ n8n Webhook ──▶ SOAP/REST-Aufruf ──▶ Fachverfahren
                                         │
                                         ▼
                                  Ergebnis verarbeiten
                                         │
                                         ▼
                                  n8n ──HTTP──▶ Formcycle (Status-Update)
```

**Benötigte Komponenten:**
- Formcycle: HTTP-Request Workflow-Aktion
- n8n: Webhook-Node, HTTP-Request-Node (REST) oder XML-Node + HTTP-Request (SOAP)
- Für SOAP: n8n XML-Node zum Bauen/Parsen von SOAP-Envelopes
- Rückmeldung an Formcycle über deren REST-API (Vorgang-Status aktualisieren)

**Workflow-Template:** [`workflows/03-fachverfahren.json`](workflows/03-fachverfahren.json)

---

### 4. Mehrstufige Workflows mit Statussteuerung

**Ablauf:** Formular → n8n → Prüfung → Genehmigung → Abschluss (mit Status-Updates)

```
Formcycle ──POST──▶ n8n Webhook
                     │
                     ├──▶ Stufe 1: Vollständigkeitsprüfung
                     │         └── Status → "in Prüfung"
                     ├──▶ Stufe 2: Fachliche Prüfung
                     │         └── Status → "in Bearbeitung"
                     ├──▶ Stufe 3: Genehmigung
                     │         └── Status → "genehmigt" / "abgelehnt"
                     └──▶ Stufe 4: Abschluss
                               └── Status → "abgeschlossen"
```

**Benötigte Komponenten:**
- Formcycle: HTTP-Request bei Statusübergängen, Postfach-Funktion
- n8n: Webhook-Node, Switch-Node (Routing), Wait-Node (Wartezeiten), HTTP-Request-Node (Status-Updates zurück an Formcycle)
- Persistenz: n8n-interne Execution-Daten oder externe DB für Statusverfolgung

**Workflow-Template:** [`workflows/04-mehrstufiger-workflow.json`](workflows/04-mehrstufiger-workflow.json)

---

### 6. KI-gestützte Formularfeld-Textanalyse

**Ablauf:** Formular-Einreichung → n8n → KI analysiert Freitextfelder → Klassifizierung & strukturierte Daten zurück

```
Formcycle ──POST──▶ n8n Webhook ──▶ Textfelder extrahieren ──▶ Claude KI-API
    (JSON)                                                            │
                                                      ┌──────────────┤
                                                      ▼              ▼
                                               Kategorie      Extrahierte Daten
                                               Zusammenfassung Priorität
                                                      │
                                                      ▼
                                             Formcycle (Status + Analyseergebnis)
```

**Analysefunktionen:**
- **Klassifizierung:** Automatische Einordnung in Behördenkategorien (Baugenehmigung, Gewerbeanmeldung, Ummeldung u.v.m.)
- **Datenextraktion:** Strukturierte Extraktion von Personen, Daten, Orten, Beträgen und Kennzeichen aus Freitext
- **Zusammenfassung:** KI-generierte Kurzfassung für Sachbearbeiter (max. 3 Sätze)
- **Vollständigkeitsprüfung:** Prozentuale Bewertung der Angabenqualität
- **Handlungsempfehlung:** KI-gestützte Empfehlung zur nächsten Bearbeitungsmaßnahme

**Benötigte Komponenten:**
- Formcycle: HTTP-Request Workflow-Aktion (POST, JSON-Body mit Freitextfeldern)
- n8n: Webhook-Node, Code-Node (Prompt-Vorbereitung), HTTP-Request-Node (Claude API), Code-Node (Ergebnis-Parsing)
- KI-Dienst: [Anthropic Claude API](https://console.anthropic.com) (Modell: `claude-sonnet-4-6`) – alternativ OpenAI oder selbst-gehostete LLM-Lösung

**Workflow-Template:** [`workflows/06-formularfelder-textanalyse.json`](workflows/06-formularfelder-textanalyse.json)

**Beispiel-Payload:** [`examples/formcycle-payload-textanalyse.json`](examples/formcycle-payload-textanalyse.json)

---

### 7. Dokumenten- und Bildanalyse mit KI

**Ablauf:** Dokument/Bild-Upload → n8n → KI-Analyse (je nach Typ) → strukturierte Ergebnisse zurück

```
Formcycle ──POST──▶ n8n Webhook ──▶ Bilddaten vorbereiten ──▶ Analyseart-Routing
(multipart)                                                           │
                                              ┌───────────────────────┼───────────────────────┐
                                              ▼                       ▼                       ▼
                                     Biometrie-Prüfung      Rechnungs-Extraktion    Dokumenterkennung
                                     (ICAO 9303)            (Strukturierte Daten)   (Typ + Inhalt)
                                              │                       │                       │
                                              └───────────────────────┴───────────────────────┘
                                                                      │
                                                                      ▼
                                                           Claude Vision API
                                                                      │
                                                                      ▼
                                                         Formcycle (Status + Ergebnis)
```

**Analysemodi (steuerbar über Formularfeld `analyseart`):**

| Modus | Beschreibung | Typische Anwendungen |
|-------|--------------|---------------------|
| `biometrie` | Prüft Passfoto auf ICAO-9303-Konformität | Personalausweis-, Reisepass-, Führerscheinantrag |
| `rechnung` | Extrahiert alle Rechnungsdaten als JSON | Kostenerstattung, Fördermittelabrechnung, Beschaffung |
| `fahrzeugschein` | Liest Zulassungsbescheinigung aus (Kennzeichen, FIN, Halter …) | KFZ-Zulassung, Umschreibung, Parkausweise |
| `dokument` | Allgemeine Dokumenterkennung & Zusammenfassung | Vorprüfung von Antragsunterlagen, Urkundenanalyse |

**Biometrie-Prüfkriterien (ICAO 9303 / EU-VO 1091/2008):**
- Gesicht frontal, Augen geöffnet, neutraler Ausdruck
- Gleichmäßige Beleuchtung, keine Schatten im Gesicht
- Neutraler Hintergrund (weiß oder hellgrau)
- Korrekter Bildausschnitt (Person: 70–80 % der Bildfläche)
- Ausreichende Bildschärfe und Auflösung

**Rechnungsdaten-Extraktion (Felder):**
- Aussteller & Empfänger (Name, Adresse, USt-IdNr.)
- Positionen (Bezeichnung, Menge, Einzel-/Gesamtpreis, MwSt.-Satz)
- Gesamt-, Netto-, MwSt.-Betrag
- Rechnungsdatum, Fälligkeitsdatum, Bankverbindung (IBAN/BIC)

**Benötigte Komponenten (Variante A – HTTP Request):**
- Formcycle: HTTP-Request mit `multipart/form-data` (Formularfelder + Datei-Upload)
- n8n: Webhook-Node, Code-Nodes (Prompt je Analyseart), Switch-Node (Routing), HTTP-Request-Node (Claude Vision API)
- KI-Dienst: [Anthropic Claude API](https://console.anthropic.com) mit Vision-Fähigkeit (`claude-sonnet-4-6`)
- n8n-Konfiguration: `N8N_MAX_PAYLOAD_SIZE=64` (für Bild-Uploads bis 64 MB)

**Workflow-Template:** [`workflows/07-dokumenten-bildanalyse.json`](workflows/07-dokumenten-bildanalyse.json)

---

#### Variante B: LangChain / Information Extractor (UC07b)

Eleganterer Ansatz über n8n's native LangChain-Integration – entspricht dem
Muster des gezeigten Produktiv-Workflows (Screenshot-Referenz):

```
Formcycle Webhook
      │
      ▼
┌─────────────────────────────────────────┐
│  Information Extractor                  │◄── Azure OpenAI Chat Model (gpt-4o)
│  "Fahrzeugschein-Daten extrahieren"     │◄── Structured Output Parser (JSON Schema)
└─────────────────────────────────────────┘
      │  Strukturiertes JSON (isValidRegistrationDocument + alle Felder)
      ▼
  Ergebnis normalisieren (Code)
      │
      ▼
  Respond to Webhook → Formcycle JavaScript
```

**Vorteile gegenüber Variante A:**
- Kein manuelles JSON-Parsing nötig – Structured Output Parser erzwingt das Schema
- Kürzerer Workflow (4 Nodes statt 9)
- `required: ["isValidRegistrationDocument"]` verhindert malformte Antworten
- Einfachere Erweiterung um weitere Extraktionsfelder

**Vollständiges JSON-Schema** (Structured Output Parser):

| Feld | Typ | Beschreibung |
|------|-----|-------------|
| `isValidRegistrationDocument` | boolean | **required** – steuert Formcycle-Feedback |
| `licensePlate` | string | Kennzeichen |
| `vehicleMake` | string | Hersteller |
| `vehicleModel` | string | Typ/Variante/Version |
| `vin` | string | Fahrgestellnummer (17-stellig) |
| `firstRegistration` | string | Erstzulassung DD.MM.YYYY |
| `ownerName` | string | Name des Halters |
| `ownerAddress` | string | Anschrift des Halters |
| `engineDisplacement` | string | Hubraum in cm³ |
| `power` | string | Leistung in kW |
| `fuelType` | string | Kraftstoffart |
| `maxWeight` | string | Zulässiges Gesamtgewicht in kg |
| `vehicleLength` | string | **Fahrzeuglänge in Millimetern** |
| `vehicleWidth` | string | **Fahrzeugbreite in Millimetern** |
| `vehicleHeight` | string | **Fahrzeughöhe in Millimetern** |
| `color` | string | Fahrzeugfarbe |
| `inspectionDate` | string | Nächste HU/AU MM.YYYY |
| `validationMessage` | string | Fehlerbeschreibung wenn ungültig |

**Benötigte Komponenten (Variante B – LangChain):**
- n8n mit `@n8n/n8n-nodes-langchain` (Standard ab n8n v1.x)
- Azure OpenAI Credential (Deployment: `gpt-4o` oder `gpt-4-vision`)
- **Alternativ:** Andere multimodale Modelle (Anthropic, Google Gemini) als Drop-in-Ersatz

**Vergleich beider Varianten:**

| | Variante A (07.json) | Variante B (07b.json) |
|--|--|--|
| KI-Dienst | Anthropic Claude (HTTP) | Azure OpenAI / beliebig |
| Analyse-Modi | 4 (biometrie, rechnung, fahrzeugschein, dokument) | 1 (fahrzeugschein) |
| Schema-Enforcement | Prompt-basiert | Structured Output Parser |
| n8n LangChain nötig | Nein | Ja |
| Erweiterbarkeit | Switch-Node für neue Modi | Neuer Schema-Eintrag |
| Lokal (Ollama) | Ja (URL tauschen) | Ja (Ollama LangChain Node) |

**Workflow-Templates:**
- [`workflows/07-dokumenten-bildanalyse.json`](workflows/07-dokumenten-bildanalyse.json) – Variante A: HTTP Request (Anthropic, 4 Analysemodi)
- [`workflows/07b-fahrzeugschein-langchain.json`](workflows/07b-fahrzeugschein-langchain.json) – Variante B: LangChain Information Extractor (Azure OpenAI)

**Beispiel-Payload:** [`examples/formcycle-payload-bildanalyse.json`](examples/formcycle-payload-bildanalyse.json)

**Formcycle JavaScript (Frontend-Integration):** [`examples/formcycle-javascript-dokument-analyse.js`](examples/formcycle-javascript-dokument-analyse.js)

**Frontend-Integrationsmuster (Felder vor Submit vorausfüllen):**
```
[Datei hochladen] → JS fetch → n8n KI → isValidDocument?
                                              │
                    ┌─────────────────────────┤
                    ▼ true                    ▼ false
             Felder automatisch         Fehlermeldung anzeigen
             vorausfüllen               (Foto/Dok. neu hochladen)
             + Erfolgsmeldung
                    │
                    ▼
            [Normaler Form-Submit]
```

---

### 5. Statistik / Controlling

**Ablauf:** Periodisch oder ereignisgesteuert → Daten sammeln → Auswertung → Export

```
n8n Cron/Webhook ──▶ Formcycle REST-API ──▶ Daten aggregieren
                                                │
                                    ┌───────────┼───────────┐
                                    ▼           ▼           ▼
                                Datenbank    Excel/CSV    Dashboard
```

**Benötigte Komponenten:**
- n8n: Schedule-Trigger (Cron) oder Webhook, HTTP-Request-Node (Formcycle-API), Spreadsheet-Node (Excel), Datenbank-Node (PostgreSQL/MySQL)
- Formcycle: REST-API für Vorgangsdaten-Abfrage
- Optional: Dashboard-Tool (Grafana, Metabase) für Visualisierung

**Workflow-Template:** [`workflows/05-statistik-controlling.json`](workflows/05-statistik-controlling.json)

---

### 8. Fristüberwachung & Eskalationsketten

**Ablauf:** Zeitgesteuert → Offene Vorgänge abrufen → Fristen prüfen → Eskalationsstufe → Benachrichtigung

```
n8n Cron (06:00 + 12:00) ──▶ Formcycle API (offene Vorgänge)
                                      │
                          ┌───────────▼──────────────┐
                          │   Frist überschritten?    │
                          └───────────┬──────────────┘
               ┌───────────┬──────────┴──────────┐
          1 Tag │      3 Tage │               7+ Tage │
               ▼             ▼                       ▼
       Erinnerung     Eskalation an           Kritische Eskalation
    Sachbearbeitung   Vorgesetzte             an Management (🚨)
```

**Konfigurierbare Parameter:** Fristen (Tage), E-Mail-Adressen pro Eskalationsstufe, Polling-Zeiten

**Workflow-Template:** [`workflows/08-fristueberwachung-eskalation.json`](workflows/08-fristueberwachung-eskalation.json)

---

### 9. Terminbuchung & Kalenderintegration

**Ablauf:** Terminwunsch aus Formular → Verfügbarkeit prüfen → Termin anlegen → Bestätigung mit .ics

```
Formcycle Webhook ──▶ Datum/Zeit validieren ──▶ MS365 Kalender prüfen
                                                         │
                                        ┌────────────────┴────────────────┐
                                   Slot frei                         Slot belegt
                                        │                                 │
                              Termin anlegen                   Alternativtermine
                              (optional: Teams)                vorschlagen
                                        │
                              E-Mail + .ics-Datei
                              an Antragsteller
```

**Integrationen:** Microsoft 365 Graph API (Standard), alternativ Google Calendar API

**Workflow-Template:** [`workflows/09-terminbuchung-kalender.json`](workflows/09-terminbuchung-kalender.json)

---

### 10. Intelligentes Routing & Priorisierung

**Ablauf:** Antrag eingegangen → Keyword-Analyse → Zuständige Abteilung bestimmen → Zuweisen + Benachrichtigen

```
Formcycle Webhook ──▶ Textanalyse (Keywords + Formulartyp)
                                │
                   Regelbasiertes Routing-Engine
                   (8 Abteilungen vorkonfiguriert)
                        │              │
                   Dringend?      Normal?
                        │              │
              Sofortbenachrichtigung   Standardeingang
                        │
               Formcycle: Zuweisung aktualisieren
```

**Vorkonfigurierte Abteilungen:** Bauamt, KFZ-Zulassung, Ordnungsamt, Soziales,
Einwohnerwesen, Gewerbeamt, Umweltamt, Allgemeiner Eingang (Fallback)

**Workflow-Template:** [`workflows/10-intelligentes-routing.json`](workflows/10-intelligentes-routing.json)

---

### 11. Ticket-Integration (Jira / OTRS)

**Ablauf:** Neuer Antrag → Ticket anlegen → Vorgangs-ID verknüpfen → Status bidirektional synchronisieren

```
Formcycle Webhook ──▶ Ticket aufbereiten ──▶ Jira / OTRS API
                                                     │
                                         Ticket-Key zurück
                                                     │
                                    Formcycle: Ticket-ID vermerken
                                                     │
                                    Eingangsbestätigung an Nutzer

──────── Rückweg (Statusänderung im Ticketsystem): ────────

Jira/OTRS Webhook ──▶ Status mappen ──▶ Formcycle: Vorgang aktualisieren
```

**Bidirektionale Synchronisation:** Statusänderungen in Jira/OTRS werden automatisch
in den Formcycle-Vorgang übertragen. OTRS-Variante als deaktivierter Node enthalten.

**Workflow-Template:** [`workflows/11-ticket-integration.json`](workflows/11-ticket-integration.json)

---

### Roadmap: Weitere geplante Use Cases

| Nr. | Use Case | Status |
|-----|----------|--------|
| UC12 | Zahlungs- & Gebührenprozesse (ePayBL-Integration) | Geplant |
| UC13 | Monitoring-Dashboard (Grafana/Metabase-Anbindung) | Geplant |
| UC14 | Automatische Aktenanlage & Metadaten-Klassifizierung | Geplant |
| UC15 | Bürger-Statusportal (Self-Service Status-Abfrage) | Geplant |
| UC16 | CRM-Integration (Bürger-/Kontaktdatenbank) | Geplant |
| UC17 | NLP-Auswertung & Themen-Clustering (Feedback-Analyse) | Geplant |

> Beiträge willkommen! Issues und Pull Requests auf GitHub.

---

## Projektstruktur

```
├── README.md                                   # Diese Datei
├── docker/
│   └── docker-compose.yml                      # n8n + Gotenberg + Ollama Setup
├── workflows/
│   ├── 01-mail-mit-pdf.json                    # n8n Workflow: Mail mit PDF
│   ├── 02-dms-ablage.json                      # n8n Workflow: DMS-Ablage
│   ├── 03-fachverfahren.json                   # n8n Workflow: Fachverfahren
│   ├── 04-mehrstufiger-workflow.json            # n8n Workflow: Statussteuerung
│   ├── 05-statistik-controlling.json           # n8n Workflow: Statistik
│   ├── 06-formularfelder-textanalyse.json      # n8n Workflow: KI-Textanalyse
│   ├── 07-dokumenten-bildanalyse.json          # n8n Workflow: KI-Bildanalyse (4 Modi, HTTP)
│   ├── 07b-fahrzeugschein-langchain.json       # n8n Workflow: LangChain Information Extractor
│   ├── 08-fristueberwachung-eskalation.json    # n8n Workflow: Fristmanagement
│   ├── 09-terminbuchung-kalender.json          # n8n Workflow: Terminbuchung (MS365)
│   ├── 10-intelligentes-routing.json           # n8n Workflow: Routing & Priorisierung
│   └── 11-ticket-integration.json             # n8n Workflow: Jira/OTRS-Anbindung
├── formcycle/
│   └── konfiguration.md                        # Formcycle-seitige Einrichtung
└── examples/
    ├── soap-envelope.xml                        # SOAP-Beispiel für Fachverfahren
    ├── formcycle-payload-example.json           # Beispiel-Payload (allgemein)
    ├── formcycle-payload-textanalyse.json       # Beispiel-Payload für UC06
    ├── formcycle-payload-bildanalyse.json       # Beispiel-Payload UC07 (Übersicht)
    ├── formcycle-payload-fahrzeugschein.json    # Beispiel-Payload UC07 Fahrzeugschein
    ├── formcycle-javascript-dokument-analyse.js # JS für asynchrone KI-Analyse (UC07)
    ├── formcycle-payload-terminbuchung.json     # Beispiel-Payload UC09
    └── formcycle-payload-routing.json           # Beispiel-Payload UC10
```

---

## Schnellstart

```bash
# 1. Repository klonen
git clone <repo-url>
cd XIMA-n8n-Schnittstelle

# 2. n8n starten
docker compose -f docker/docker-compose.yml up -d

# 3. n8n öffnen: http://localhost:5678

# 4. Workflow importieren (z.B. Mail mit PDF)
#    n8n UI → Workflows → Import from File → workflows/01-mail-mit-pdf.json

# 5. Formcycle HTTP-Request konfigurieren (siehe formcycle/konfiguration.md)
```

---

## Sicherheitshinweise (Behördenumfeld)

- **Self-Hosting**: n8n unbedingt selbst hosten (nicht n8n Cloud) – Datensouveränität
- **HTTPS/TLS**: Alle Verbindungen verschlüsselt (Reverse Proxy mit TLS-Terminierung)
- **Authentifizierung**: Webhook-URLs mit Header-Auth oder Basic-Auth absichern
- **Netzwerksegmentierung**: n8n in abgesichertem Netzsegment betreiben
- **Secrets-Management**: Credentials in n8n verschlüsselt, Encryption Key sicher verwahren
- **Logging & Audit**: n8n Execution-Log für Nachvollziehbarkeit aktivieren
- **Datenschutz**: Personenbezogene Daten nur so lange wie nötig in n8n-Workflows vorhalten

---

## KI-Integration (UC06 & UC07)

Die Use-Cases 06 und 07 nutzen die **Anthropic Claude API** (Vision-fähig)
für Textanalyse und Dokumentenprüfung. Das Modell `claude-sonnet-4-6` bietet
die beste Balance aus Leistung und Kosten.

### Credentials in n8n einrichten

1. n8n UI → **Settings** → **Credentials** → **New Credential**
2. Typ: **HTTP Header Auth**
3. Name: `Anthropic API Key`
4. Header Name: `x-api-key`
5. Header Value: API-Key von [console.anthropic.com](https://console.anthropic.com)

### Option B: On-Premise KI (Datensouveränität – empfohlen für Behörden)

Für Behörden, die keine personenbezogenen Daten an externe Cloud-Dienste
übermitteln dürfen (DSGVO, BSI-Grundschutz), empfiehlt sich eine
**selbst betriebene KI-Lösung**:

**[Ollama](https://ollama.com)** – einfachste Lösung, direkt in Docker Compose integrierbar:
```bash
# Im docker-compose.yml den ollama-Service aktivieren, dann:
docker exec ollama ollama pull llama3.2-vision   # Modell laden (~8 GB)
```

Empfohlene Vision-Modelle für Dokumentenanalyse:

| Modell | Qualität | RAM | Besonderheiten |
|--------|----------|-----|----------------|
| `llama3.2-vision` | Sehr gut | ~8 GB | Beste Wahl für Dokumente |
| `llava:13b` | Gut | ~10 GB | Bewährt für Bildanalyse |
| `llava:7b` | Mittel | ~6 GB | Schnell, ressourcenschonend |
| `minicpm-v` | Gut | ~5 GB | Kompakt, Formularerkennung |

**Umstellung in n8n** (HTTP-Request-Node):
- URL: `https://api.anthropic.com/v1/messages` → `http://ollama:11434/api/chat`
- Auth-Header entfernen (Ollama benötigt keine Authentifizierung)
- Request-Body an Ollama-Format anpassen (Details: `formcycle/konfiguration.md`)

**Weitere Optionen:**
- [vLLM](https://github.com/vllm-project/vllm) – OpenAI-kompatible API, GPU-optimiert
- Azure OpenAI (EU-Rechenzentrum) oder AWS Bedrock (EU-Region) – Cloud mit EU-Datenhaltung

### Empfehlungen für den Produktionsbetrieb

- **Datenschutz:** Personenbezogene Daten in KI-Prompts auf das Minimum beschränken
- **Audit:** KI-Entscheidungen immer als Vorschlag behandeln – Sachbearbeiter entscheidet final
- **Fehlerbehandlung:** Bei KI-Fehler (Timeout, ungültiges JSON) Fallback-Pfad in n8n definieren
- **Kosten:** Bild-Tokens sind teurer als Text-Tokens; Dateigröße und Auflösung begrenzen
- **Dateigröße:** `N8N_MAX_PAYLOAD_SIZE=64` in `docker/.env` für Uploads bis 64 MB setzen

---

## Quellen

- [Formcycle HTTP-Request Workflow-Aktion](https://help7.formcycle.eu/xwiki/bin/view/Formcycle/Designer/Workflow/Actions/HttpRequest)
- [Formcycle Integrationen](https://www.formcycle.eu/en/features/integrationen)
- [Formcycle Java API Docs](https://docs.formcycle.eu/)
- [n8n Webhook-Node Dokumentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/)
- [n8n HTTP-Request-Node](https://n8n.io/integrations/http-request/)
- [n8n Self-Hosting](https://docs.n8n.io/)
- [Anthropic Claude API – Messages](https://docs.anthropic.com/en/api/messages)
- [Anthropic Claude API – Vision](https://docs.anthropic.com/en/docs/build-with-claude/vision)
- [ICAO 9303 – Biometrische Passfotos](https://www.icao.int/publications/pages/publication.aspx?docnum=9303)
