# VoxelCraft Survival (Ego-Perspektive, Browser)

## 🌐 Live-Webseite

[https://benninator11.github.io/VOXEL-CRAFT/](https://benninator11.github.io/VOXEL-CRAFT/)


> **Kurzbeschreibung:** VoxelCraft Survival ist ein eigenständiges Voxel-Survival-Spiel im Browser. Es bietet eine prozedural erzeugte Welt, Erkundung, Crafting, Inventar, Kreaturen, Fortschritt und Speichern im Browser.

Keine Abhängigkeiten, kein Build. Reines WebGL + JavaScript.

## Starten
Ordner über einen lokalen Server öffnen (nötig für Offline-Modus / Service Worker):

    python3 -m http.server 8080      # dann http://localhost:8080
    # oder: npx serve .

Desktop-Browser (Chrome/Edge/Firefox). Klick auf "Neue Welt" bzw. "Fortsetzen".

## Steuerung
WASD bewegen · Doppeltipp W oder Strg sprinten · Shift schleichen · Leertaste springen/schwimmen
Linksklick abbauen/angreifen · Rechtsklick platzieren/essen · F benutzen (Wasser trinken, TNT zünden, Bett)
E Inventar (Handwerk, Fertigkeiten, Verzaubern, Reparieren) · M große Karte · 1-9/Mausrad Hotbar · F3 Debug
Dev-Konsole im Browser: `cmd('time 0.7')`, `cmd('give 107 1')`, `cmd('spawn zombie')`, `cmd('rain')`, `cmd('heal')`, `cmd('tp x y z')`

## Neu in 0.2
- Prozedurale Pixel-Texturen für alle Blöcke und Items (Atlas), Ambient-Occlusion, Sonne, Mond, Sterne, Wolken
- Abbau-Animation mit 10 Riss-Stufen, Bruchpartikel und Geräuschen
- Neues Hauptmenü mit rotierender 3D-Welt, Logo, Splash-Texten; Item-Icons (Isometrie) in Hotbar/Inventar/Rezepten
- Texturierte Mobs (Zombie mit Armen/Augen, Schwein mit Beinen/Schnauze), Items am Boden als Icons
- Springen verbraucht keine Ausdauer mehr

## Neu in 0.3
- 13 Biome: Ebene, Wald, Wüste, Gebirge (Schneekappen), Tundra, Taiga, Dschungel, Savanne, Mesa, Sumpf, Ozean, Strand, Fluss; Biom-Farbtönung für Gras/Laub/Wasser
- Neue Blöcke und Pflanzen: Schnee, Eis, Rotsand, Ton, Kies, Kaktus, Fichten, Gras, Blumen; Eichen-, Fichten-, Dschungel- und Akazienbäume, Felsen
- Neue Mobs: Skelett (Pfeile), Spinne, Creeper (explodiert), Kuh, Schaf, Huhn; neue Speisen (Steak, Hühnchen)
- Mobs drehen sich in Laufrichtung und animieren die Beine; Items ohne Seitenkanten; Schwert-Haltung wie in Minecraft

## Umgesetzt
- Unendliche Welt, Chunks 16x16x96 (Höhe 96), Streaming mittig nach außen, Recent-Cache, Entladen, Distanznebel
- Terrain: 13 Biome, verzerrte Kontinente, sanfte Ebenen und schroffe Bergrücken, Höhenflüsse und Seen, Höhlen, Erze, Bäume und Hütten (deterministisch nach Seed)
- Flache Uint8-Chunkdaten, Transparenzpass für Wasser, Rendering mit Tag/Nacht-Beleuchtung
- Spielerphysik (fester Zeitschritt + Interpolation, AABB), Sturzschaden, Schwimmen + Sauerstoff/Ertrinken
- Leben, Hunger, Durst, Ausdauer (Sprint/Springen/Abbau), Tod mit Inventar-Drop, Respawn, Teleport zum Todesort
- Tag/Nacht, Regen + Gewitter (Durst-Regeneration, Sicht)
- Inventar (Klick-Tausch, Sortieren), Stapel, Hotbar, Zielumriss + Geisterblock, Gegenstände am Boden
- Minecraft-inspiriertes Handwerk mit 2x2-Inventar- und 3x3-Werkbankraster, Rezeptbuch und eigenen Rezepten für die vorhandenen Materialien
- Truhen in verlassenen Hütten mit seedabhängiger Beute; Truheninhalte werden gespeichert und können beim Zerstören herausfallen
- Passive Tiere fliehen nach einem Treffer für kurze Zeit vor dem Angreifer
- Mobs: Zombie, Schwein, Boss (Nachtkoloss); Spawn nachts + dunkle Höhlen; Drops + XP; Nahkampf mit Cooldown
- XP, Zaubertisch (Effizienz/Schärfe), Fertigkeiten (Schaden, Ausdauer, Herstellung, Glück)
- TNT mit Kratern + Schaden, Bett (Spawnpunkt, Nacht überspringen)
- Minimap, große Karte mit Fog-of-War, Kompass, Strukturmarker nach Entdeckung, XYZ + Biom im HUD
- Speichern: IndexedDB, Edit-Deltas pro Chunk (gzip), Version, Prüfsumme, Autosave 60 s, Korruptionsbehandlung
- Menüs (Fortsetzen/Neue Welt mit Seed + Bestätigung), Pause, Einstellungen (Sichtweite, Nebel, FOV, Empfindlichkeit, Lautstärke), Vollbild
- Prozedurales Audio, Untertitel, Farbenblind-Modus, weniger Bewegung, sichtbare Hand mit Schwung-Animation
- PWA (Manifest + Service Worker)

## NICHT umgesetzt (Abweichungen vom Plan)
Three.js/Vite/TypeScript (npm war nicht erreichbar), Web-Worker (Generierung/Meshing/Mobs laufen im Hauptthread mit Zeitbudget),
Greedy Meshing (Face-Culling mit AO), Echtzeit-Schatten, dynamische Punktlichter, A*-Pfadfindung (direkte Verfolgung + Springen),
vollständiger Rezeptumfang aus Minecraft Java, 40 Werkbänke/Bücher, Redstone-Mechanismen, Feuer, statische Stabilität/Einsturz, Türen, Wasserfluss,
Tastenbelegung ändern, Partikel nur einfach, Schematics als JSON (Hütte ist im Code), Rüstung/Fallen.
Der 60-FPS-Test auf echter Hardware steht aus (getestet nur per Software-Rendering, ~30 FPS).


## Multiplayer (PeerJS)

- Im Hauptmenü **Mehrspieler-Raum erstellen** auswählen und den angezeigten Raum-Code teilen.
- Der Host startet anschließend mit **Neue Welt** eine Welt. Beitretende geben den Code ein und wählen **Raum beitreten**.
- Spielerpositionen und Blickrichtung werden laufend übertragen; Blockänderungen werden über den Host an alle verbundenen Spieler verteilt.
- PeerJS nutzt standardmäßig den öffentlichen PeerServer zur Verbindungsanbahnung, STUN/TURN-ICE-Server und automatische Wiederholungen bei Signalserverfehlern.
- Optional lassen sich ein eigener PeerJS-Signalserver und eigene ICE-Server über `localStorage.vcPeerServer` und `localStorage.vcIceServers` konfigurieren.
- Das Spiel sollte über HTTPS oder localhost laufen.


## Neu in 0.4 – Wildnis-Update
- Neue Kreaturen: Füchse, Wald-Bären, Schleime und Fledermäuse mit eigenen Modellen, Biome-/Höhlen-Spawns und Beute.
- Neue Materialien: Leder, Federn, Schleimkugeln, Waldbeeren und Kristallsplitter.
- Kristallschwert als neues Werkzeug mit eigenem Werkbank-Rezept.
- Mehr prozedurale Strukturen: Wachtürme, überwucherte Lagerplätze und alte Steinkreise mit Kisten und Erz.
- Strukturen werden seedbasiert erzeugt und sind bei gleichem Seed reproduzierbar.


## Grafik-Update
- 32×32-Kacheln im Texturatlas mit dichterer Materialvariation für Gras, Erde, Stein, Sand, Holz und Blätter.
- Überarbeitete Farbabstimmung mit sanfter Filmkurve, feineren Materialdetails und atmosphärischerem Distanznebel.
- Wasseroberfläche mit mehrschichtigen Wellen, Lichtschimmern und bewegten Reflexen.
- Dezenter Sonnen-Glow und weiche Randabdunklung, ohne das HUD zu überdecken.

## Welt-Dateien
- Welten können im Hauptmenü als `.json` exportiert und aus einer solchen Datei importiert werden.
- Der Export enthält Seed, Spielerstand, Blockänderungen und den lokalen Mehrspieler-Spielerstand.

## Browser-Tests
- `npm run test:desktop` startet den vollständigen Desktop-Chromium-Lauf.
- `npm run test:mobile` startet den vollständigen Mobil-Chromium-Lauf mit iPhone-Viewport und Touch-Eingabe.
- Der optionale echte PeerJS-Internet-Smoke-Test ist mit `RUN_LIVE_PEER_TESTS=1` zuschaltbar.


## Mehrspieler-Archiv
- Über **Mehrspieler-Welt mit Spielerständen herunterladen** wird eine separate `.json`-Datei erstellt.
- Das Archiv enthält die Weltdatei, den Raumcode als Metadatum und alle Spielerprofile, die der Host seit dem Beitritt oder dem letzten Speichern empfangen hat.
- Nach dem Import kann der Host einen neuen Mehrspieler-Raum eröffnen. Die alte PeerJS-Verbindung selbst wird nicht gespeichert und muss neu aufgebaut werden.
- Neue Räume verwenden achtstellige Codes; ältere sechsstellige Codes bleiben beim Beitreten kompatibel.
- Den Host-Tab geöffnet lassen. Zum Beitreten vom selben Gerät einen zweiten Tab oder ein zweites Gerät verwenden.
- In der Mehrspieler-Anzeige steht **PeerJS-Client v19**. Wenn diese Kennung fehlt, ist noch eine alte Seite oder ein alter Browser-Cache aktiv.
