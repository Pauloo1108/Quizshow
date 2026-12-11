# Quizshow

## Render (Free-Testbetrieb)

Das Projekt ist eine PHP-Webanwendung. Auf Render wird sie deshalb als Docker-Web-Service ausgeführt.

1. In Render **New > Web Service** auswählen und das GitHub-Repository `Pauloo1108/Quizshow`, Branch `main`, verbinden.
2. Als Runtime **Docker** auswählen. Dockerfile und Build-Kontext liegen im Repository-Root: `./Dockerfile` und `.`.
3. **Docker Command** leer lassen. Build- und Startbefehl stehen im Dockerfile.
4. Unter **Advanced** den Health-Check-Pfad auf `/state.php` setzen.
5. Den **Free**-Plan wählen. Für diesen Plan kein Persistent Disk hinzufügen.
6. Deploy starten. Die automatische Bereitstellung bei neuen Commits kann aktiviert bleiben.

Es ist keine zusätzliche Umgebungsvariable nötig. Das Dockerfile verwendet `PORT` von Render und speichert den Spielstand temporär unter `/tmp/quizshow-data`.
Der Docker-Build prüft, dass die Balkenanimation im Image enthalten ist.

Nach dem Deploy dieselbe Render-Adresse für beide Ansichten verwenden:

- Controller: `https://<service-name>.onrender.com/controller.html`
- OBS-Browserquelle: `https://<service-name>.onrender.com/display.html`

Zum Prüfen der Serververbindung muss `https://<service-name>.onrender.com/state.php` eine JSON-Antwort liefern.

**Free-Einschränkung:** Free-Web-Services können nach 15 Minuten ohne eingehenden Traffic herunterfahren. Änderungen am lokalen Dateisystem gehen bei Spin-downs, Neustarts und Deploys verloren. Während Controller und Zuschaueransicht geöffnet sind, pollen beide regelmäßig den Server und halten ihn aktiv. Der Spielstand ist trotzdem nicht dauerhaft gesichert.

## Zuschauerdesign und Antwortstatus

Für Quiz und Controller wird die lokal eingebundene variable Rubik-Schrift aus `assets/fonts/` verwendet.

Die Zuschaueransicht (`display.html`) ist ein transparentes, fest auf 1920×1080 Pixel ausgelegtes Overlay für OBS. Sie zeigt dauerhaft die aktuelle Frage und vier Antwortfelder. Im Controller kann für jede Antwort unabhängig **Stadt**, **Land** und **Richtig** ein- und ausgeschaltet werden; die drei Status können gleichzeitig aktiv sein und werden über `state.php` synchronisiert. Die passenden Stadt- und Land-Animationen werden lokal aus `Stadt.json` und `Land.json` mit dem gebündelten Lottie-Renderer angezeigt. Die Balkenanimation über der Fragebox wird lokal aus `assets/animations/Balken_1.mp4` geladen; ein kleines Canvas entfernt den schwarzen Videohintergrund für das transparente OBS-Overlay. **Richtig** färbt das Antwortfeld grün.

Die gelieferten Feld-JSON-Dateien liegen zur Referenz unter `Felder/`. Sie verweisen auf PNG-Bilddateien, die im bereitgestellten Archiv nicht enthalten waren; Frage und Antwortfelder werden deshalb direkt als HTML/CSS dargestellt. `Layout.png` ist die Designreferenz.
