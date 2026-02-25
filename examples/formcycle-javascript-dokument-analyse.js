/**
 * Formcycle Custom JavaScript: Asynchrone KI-Dokumentenanalyse
 * ============================================================
 *
 * Dieses Script ermöglicht die KI-gestützte Analyse eines hochgeladenen
 * Dokuments/Bilds NOCH VOR dem Formular-Submit:
 *
 *  1. Nutzer lädt Datei in ein Formcycle-Upload-Feld hoch
 *  2. JavaScript sendet die Datei direkt an den n8n-Webhook
 *  3. n8n analysiert das Dokument per KI und gibt strukturiertes JSON zurück
 *  4. JavaScript füllt die Formularfelder automatisch mit den Ergebnissen
 *  5. Feedback (Erfolg / Fehler / Laden) wird dem Nutzer angezeigt
 *  6. Nutzer prüft/korrigiert die vorausgefüllten Felder und sendet ab
 *
 * Einbindung in Formcycle:
 *   Designer → Formular öffnen → Reiter "Quelltext" → Bereich "JavaScript"
 *   oder: Element vom Typ "Skript" im Formular einfügen
 *
 * Kompatibilität: Formcycle v7.x und v8.x (jQuery bereits eingebunden)
 */

(function ($) {
  'use strict';

  // ================================================================
  // KONFIGURATION – Hier anpassen
  // ================================================================
  var CONFIG = {

    // URL des n8n-Webhooks für die Dokumentenanalyse
    webhookUrl: 'https://n8n.behoerde.example.de/webhook/formcycle-bildanalyse',

    // Analyseart – steuert den KI-Modus in n8n
    // Mögliche Werte: 'fahrzeugschein' | 'biometrie' | 'rechnung' | 'dokument'
    analyseart: 'fahrzeugschein',

    // Optionaler Webhook-Geheimschlüssel (muss mit n8n-Konfiguration übereinstimmen)
    // Leer lassen wenn keine Authentifizierung am Webhook nötig ist
    webhookSecret: '',

    // Technischer Name (Alias) des Upload-Felds in Formcycle
    uploadFeldAlias: 'fahrzeugschein_foto',

    // CSS-Selektoren für Feedback-Elemente im Formular
    // ID des jeweiligen Container-Elements aus dem Formcycle-Designer
    selectors: {
      successBox:    '#fc_success_message',    // Erfolgsmeldung (z.B. grüner Hinweistext)
      errorBox:      '#fc_error_message',      // Fehlermeldung (z.B. roter Hinweistext)
      loadingBox:    '#fc_loading_indicator',  // Ladeindikator (z.B. Spinner-Container)
      analyseButton: '#btn_dokument_analysieren' // Optionaler manueller Analyse-Button
    },

    // ----------------------------------------------------------------
    // FELD-MAPPING: JSON-Schlüssel aus n8n-Antwort → Formcycle-Feldname
    // ----------------------------------------------------------------
    // jsonKey:  Schlüssel im zurückgegebenen JSON (unter analyse.*)
    //           Verschachtelte Pfade z.B. 'rechnungsaussteller.iban' möglich
    // formFeld: Technischer Alias des Formcycle-Eingabefelds
    // ----------------------------------------------------------------

    feldMapping: [

      // --- Fahrzeugschein (analyseart: 'fahrzeugschein') ---
      { jsonKey: 'licensePlate',        formFeld: 'tf_kennzeichen' },
      { jsonKey: 'vehicleMake',         formFeld: 'tf_hersteller' },
      { jsonKey: 'vehicleModel',        formFeld: 'tf_typ_variante' },
      { jsonKey: 'firstRegistration',   formFeld: 'tf_erstzulassung' },
      { jsonKey: 'vin',                 formFeld: 'tf_fahrgestellnummer' },
      { jsonKey: 'engineDisplacement',  formFeld: 'tf_hubraum_ccm' },
      { jsonKey: 'power',               formFeld: 'tf_leistung_kw' },
      { jsonKey: 'fuelType',            formFeld: 'tf_kraftstoffart' },
      { jsonKey: 'maxWeight',           formFeld: 'tf_zulaessiges_gesamtgewicht' },
      { jsonKey: 'color',               formFeld: 'tf_farbe' },
      { jsonKey: 'ownerName',           formFeld: 'tf_haltername' },
      { jsonKey: 'ownerAddress',        formFeld: 'tf_halteranschrift' },
      { jsonKey: 'inspectionDate',      formFeld: 'tf_hauptuntersuchung' },

      // --- Passfoto / Biometrie (analyseart: 'biometrie') ---
      // Das Biometrie-Ergebnis füllt keine Felder, sondern zeigt nur Feedback.
      // isValidDocument = true/false steuert den Feedback-Anzeiger (s.u.)

      // --- Rechnung (analyseart: 'rechnung') ---
      // { jsonKey: 'rechnungsnummer',          formFeld: 'tf_rechnungsnr' },
      // { jsonKey: 'rechnungsdatum',           formFeld: 'tf_rechnungsdatum' },
      // { jsonKey: 'gesamtbetrag_brutto',      formFeld: 'tf_bruttobetrag' },
      // { jsonKey: 'rechnungsaussteller.name', formFeld: 'tf_lieferant_name' },
      // { jsonKey: 'bankverbindung.iban',       formFeld: 'tf_iban' },
      // { jsonKey: 'bankverbindung.bic',        formFeld: 'tf_bic' },
      // { jsonKey: 'faelligkeitsdatum',        formFeld: 'tf_zahlungsfrist' },

    ]
  };

  // ================================================================
  // INITIALISIERUNG
  // ================================================================
  $(document).ready(function () {

    // Event: Datei-Upload-Feld geändert → automatische Analyse starten
    $(document).on(
      'change',
      '[data-alias="' + CONFIG.uploadFeldAlias + '"] input[type="file"]',
      function () {
        var file = this.files && this.files[0];
        if (file) {
          sendeAnKi(file);
        }
      }
    );

    // Event: Optionaler manueller "Analysieren"-Button
    $(document).on('click', CONFIG.selectors.analyseButton, function (e) {
      e.preventDefault();
      var fileInput = $('[data-alias="' + CONFIG.uploadFeldAlias + '"] input[type="file"]')[0];
      if (fileInput && fileInput.files && fileInput.files[0]) {
        sendeAnKi(fileInput.files[0]);
      } else {
        zeigeFehler('Bitte zuerst eine Datei im Upload-Feld auswählen.');
      }
    });

  });

  // ================================================================
  // HAUPTFUNKTION: Datei asynchron an n8n senden
  // ================================================================
  function sendeAnKi(file) {
    zeigeLaden();

    var formData = new FormData();
    formData.append('data', file);
    formData.append('analyseart', CONFIG.analyseart);

    // Formcycle-Systemwerte anhängen (Vorgangs-ID, Formular-ID)
    var vorgangsId = getSystemwert('ID');
    var formularId = getSystemwert('FORM_ID');
    if (vorgangsId) { formData.append('vorgangsId', vorgangsId); }
    if (formularId) { formData.append('formularId', formularId); }

    // Fetch-Optionen
    var fetchOptionen = { method: 'POST', body: formData };
    if (CONFIG.webhookSecret) {
      fetchOptionen.headers = { 'X-Webhook-Secret': CONFIG.webhookSecret };
    }

    fetch(CONFIG.webhookUrl, fetchOptionen)
      .then(function (response) {
        if (!response.ok) {
          throw new Error('HTTP-Fehler ' + response.status + ': ' + response.statusText);
        }
        return response.json();
      })
      .then(function (ergebnis) {
        versteckeLaden();

        if (!ergebnis || !ergebnis.analyse) {
          zeigeFehler('Unerwartetes Antwortformat vom KI-Dienst.');
          return;
        }

        var analyse = ergebnis.analyse;

        // Universelles Validierungsfeld prüfen (isValidDocument)
        // Alle Analysemodi in n8n setzen dieses Feld
        if (analyse.isValidDocument === false) {
          zeigeFehler(
            analyse.validationMessage ||
            'Das Dokument konnte nicht erkannt oder verarbeitet werden.'
          );
          return;
        }

        // Formularfelder mit extrahierten Daten befüllen
        befuelleFelder(analyse);
        zeigeErfolg();
      })
      .catch(function (fehler) {
        versteckeLaden();
        console.error('[KI-Analyse] Verbindungsfehler:', fehler);
        zeigeFehler(
          'Verbindungsfehler zum Analysedienst. ' +
          'Bitte versuchen Sie es erneut oder füllen Sie die Felder manuell aus.'
        );
      });
  }

  // ================================================================
  // FORMULARFELDER BEFÜLLEN
  // ================================================================
  function befuelleFelder(analyse) {
    $.each(CONFIG.feldMapping, function (index, mapping) {
      var wert = getVerschachteltenWert(analyse, mapping.jsonKey);
      if (wert !== undefined && wert !== null && String(wert).trim() !== '') {
        // Formcycle-Feld per Alias ansprechen
        var container = $('[data-alias="' + mapping.formFeld + '"]');
        var input;

        if (container.length) {
          // Container-Element gefunden: Eingabefeld darin suchen
          input = container.is('input, select, textarea')
            ? container
            : container.find('input:not([type="hidden"]), select, textarea').first();
        } else {
          // Fallback: Direkt per Name ansprechen
          input = $('[name="' + mapping.formFeld + '"]').first();
        }

        if (input.length) {
          input.val(String(wert)).trigger('change').trigger('input');
        }
      }
    });
  }

  // ================================================================
  // HILFSFUNKTIONEN
  // ================================================================

  /**
   * Verschachtelte JSON-Pfade auflösen (z.B. 'bankverbindung.iban')
   */
  function getVerschachteltenWert(obj, pfad) {
    return pfad.split('.').reduce(function (current, schluessel) {
      return current !== null &&
             current !== undefined &&
             current[schluessel] !== undefined
        ? current[schluessel]
        : undefined;
    }, obj);
  }

  /**
   * Formcycle-Systemwert auslesen (Vorgangs-ID, Formular-ID etc.)
   * Unterstützt Formcycle v7 und v8
   */
  function getSystemwert(name) {
    try {
      // Formcycle v8 API
      if (window.FC && typeof window.FC.getById === 'function') {
        var feld = window.FC.getById('$' + name);
        if (feld) { return $(feld).val() || ''; }
      }
      // Formcycle v7 API (Xima-Namespace)
      if (window.Xima && window.Xima.FormCycle) {
        return window.Xima.FormCycle.getSystemPlaceholder(name) || '';
      }
      // Fallback: verstecktes Input-Feld
      var hidden = $('input[name="$' + name + '"], input[name="xfc_' + name.toLowerCase() + '"]');
      return hidden.length ? (hidden.val() || '') : '';
    } catch (e) {
      return '';
    }
  }

  // ================================================================
  // FEEDBACK-STEUERUNG
  // ================================================================

  function zeigeLaden() {
    $(CONFIG.selectors.loadingBox).show();
    $(CONFIG.selectors.successBox).hide();
    $(CONFIG.selectors.errorBox).hide();
  }

  function versteckeLaden() {
    $(CONFIG.selectors.loadingBox).hide();
  }

  function zeigeErfolg() {
    $(CONFIG.selectors.successBox).show();
    $(CONFIG.selectors.errorBox).hide();
  }

  function zeigeFehler(nachricht) {
    $(CONFIG.selectors.errorBox).show();
    $(CONFIG.selectors.successBox).hide();
    // Fehlernachricht in Element schreiben (falls Textelement vorhanden)
    if (nachricht) {
      $(CONFIG.selectors.errorBox)
        .find('[data-fc-text], p, span, div.fc-text')
        .first()
        .text(nachricht);
    }
  }

}(jQuery));

/* ================================================================
 * ERWEITERUNG: Manuelle Anpassung der n8n-Antwort
 * ================================================================
 *
 * Falls eigene Logik nach der KI-Antwort benötigt wird,
 * kann die Funktion 'nachDerAnalyse' überschrieben werden:
 *
 * window.nachDerAnalyse = function(analyse, analyseart) {
 *   if (analyseart === 'fahrzeugschein' && analyse.licensePlate) {
 *     // Zusatzlogik: Kennzeichen-Format prüfen
 *     var kz = analyse.licensePlate.toUpperCase();
 *     $('[data-alias="tf_kennzeichen"]').find('input').val(kz);
 *   }
 * };
 * ================================================================ */
