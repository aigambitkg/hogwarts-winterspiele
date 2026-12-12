# Sicherheit

Hogwarts Winterspiele ist ein privates Fan-Spiel für eine Feier. Diese Seite beschreibt, wie es abgesichert ist.

## Was die Seite darf
`index.html` enthält eine Content-Security-Policy. Der Browser führt damit nur Skripte aus, die in diesem Repository liegen,
und erlaubt Datenverbindungen nur zur eigenen Seite und zur Supabase-Datenbank des Spiels. Es gibt keine fremden Skripte,
keine Werbung, kein Tracking und keine Schrift- oder Bibliotheksabrufe bei Dritten.

## Wer das Spiel ändern kann
Nur Konten mit Schreibrecht auf dieses Repository. Fremde können das öffentliche Repository lesen und kopieren,
aber nichts daran ändern. Empfohlen ist zusätzlich, die Zweige `gh-pages` (die Live-Seite) und `main` in den
Repository-Einstellungen gegen Löschen und gegen Überschreiben der Historie zu sperren.

## Daten
Gespeichert werden Spielname, Haus, Punkte und Lobby-Teilnahme. Kamera und Bewegungssensoren werden nur auf dem
Gerät genutzt. Der in `config.js` sichtbare Supabase-Schlüssel ist ein öffentlicher Schlüssel: Er erlaubt nur, was die
Regeln in `schema.sql` freigeben (lesen, Punkte eintragen, Lobbys über Funktionen), nicht das Ändern oder Löschen von Daten.

## Etwas aufgefallen?
Bitte direkt an den Veranstalter melden.
