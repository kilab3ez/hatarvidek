# Codex Desktop – átadási jegyzet

## Helyi állapot

- Projekt: **Határvidék**, böngészőben futó, kétjátékos taktikai játék. A webes app fájljai a `site/` alatt vannak.
- A mostani feladat a teljes, görgetés nélküli játékasztal kialakítása. A `site/index.html` a kéz/állás/menüelemeket a táblába helyezi; a `site/styles.css` a HUD-ot a nézetablakhoz igazítja. Ezek jelenleg helyi, nem ellenőrzött módosítások.
- A `skills/cursor-reset/` egy helyi segédskill. Ne vedd bele a játék közzétételébe.
- A GitHub Pages korábbi Actions-futása azért bukott el, mert a tárolón nem volt engedélyezve a Pages. A beállítás helye: **Repository Settings → Pages**, forrás: **GitHub Actions**.

## Beilleszthető prompt

Dolgozz a `D:\Apps\Codex_project` közös munkakönyvtárban. A másik Codex-példány a játéktér felületén dolgozik a `site/index.html` és `site/styles.css` fájlokban; ezeket ne módosítsd és ne írd vissza.

Végezz önálló felülvizsgálatot a `site/src/game-engine.js` és `site/src/game-data.js` fájlokon. Külön ellenőrizd a Térszökkenő, Maghordó manó, Kémfutár és Alakváltó szabályait, a torony erőkorlátait, a főhadiszállás elfoglalását és a játszma lezárását. Ha egy konkrét szabályhibát találsz, javítsd kizárólag a játékmotor/adat fájljaiban, majd foglald össze a módosítást és annak hatását. Ne módosíts más fájlokat, ne futtass teszteket, és ne stagingeld a többi helyi módosítást. A GitHub Pages közzététel előtt ellenőrizd, hogy a Pages GitHub Actions forrásra van állítva; a GitHub Desktopot használd a pushhoz a felhasználó korábbi kérésének megfelelően.
