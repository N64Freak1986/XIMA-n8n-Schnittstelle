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

## Projektstruktur

```
├── README.md                          # Diese Datei
├── docker/
│   └── docker-compose.yml             # n8n + Gotenberg (PDF) Setup
├── workflows/
│   ├── 01-mail-mit-pdf.json           # n8n Workflow: Mail mit PDF
│   ├── 02-dms-ablage.json             # n8n Workflow: DMS-Ablage
│   ├── 03-fachverfahren.json          # n8n Workflow: Fachverfahren
│   ├── 04-mehrstufiger-workflow.json   # n8n Workflow: Statussteuerung
│   └── 05-statistik-controlling.json  # n8n Workflow: Statistik
├── formcycle/
│   └── konfiguration.md               # Formcycle-seitige Einrichtung
└── examples/
    ├── soap-envelope.xml              # SOAP-Beispiel für Fachverfahren
    └── formcycle-payload-example.json # Beispiel-Payload von Formcycle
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

## Quellen

- [Formcycle HTTP-Request Workflow-Aktion](https://help7.formcycle.eu/xwiki/bin/view/Formcycle/Designer/Workflow/Actions/HttpRequest)
- [Formcycle Integrationen](https://www.formcycle.eu/en/features/integrationen)
- [Formcycle Java API Docs](https://docs.formcycle.eu/)
- [n8n Webhook-Node Dokumentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/)
- [n8n HTTP-Request-Node](https://n8n.io/integrations/http-request/)
- [n8n Self-Hosting](https://docs.n8n.io/)
