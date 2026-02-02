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

| Use-Case | Webhook-Pfad |
|----------|-------------|
| Mail mit PDF | `/webhook/formcycle-mail-pdf` |
| DMS-Ablage | `/webhook/formcycle-dms` |
| Fachverfahren | `/webhook/formcycle-fachverfahren` |
| Mehrstufiger Workflow | `/webhook/formcycle-workflow` |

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

## Netzwerk-Checkliste

- [ ] n8n-Server ist von Formcycle-Server erreichbar (Port 5678 oder Reverse Proxy)
- [ ] Formcycle-Server ist von n8n erreichbar (für Rückrufe)
- [ ] HTTPS/TLS ist für beide Richtungen konfiguriert
- [ ] Firewall-Regeln erlauben die Kommunikation
- [ ] DNS-Auflösung funktioniert in beide Richtungen
- [ ] Webhook-Authentifizierung ist konfiguriert
