# Codex Desktop – átadási jegyzet

## Aktuális állapot

- Projekt: **Határvidék**, kétjátékos, böngészős taktikai játék; a publikálandó webapp a `site/` alatt található.
- A játékasztal képernyőhöz igazított, a kezelőfelületek a pályán belül jelennek meg. A módosítások a `bf08153` (`Keep the game inside the board`) commitban felkerültek a `main` ágra. A böngészős megjelenést még nem ellenőriztük.
- A `skills/cursor-reset/` segédanyag a repóban van, de a Pages workflow csak a `site/` mappát publikálja.
- A repository tulajdonosa nyilvánossá tette a tárhelyet. A `.github/workflows/pages.yml` a `site/` mappát deployolja `main` vagy `master` push után; a Settings → Pages forrása legyen **GitHub Actions**. A láthatóságot ne módosítsd.
- Az `AGENTS.md` már létezik. Hagyd változatlanul.

## Beilleszthető feladat

Dolgozz a `D:\Apps\Codex_project` közös munkakönyvtárban. A másik Codex-példány a játéktér felületéért felel; ne módosítsd a `site/index.html` és `site/styles.css` fájlokat.

Vizsgáld át a `site/src/game-engine.js` és `site/src/game-data.js` fájlokat a játékszabályok hibái miatt. Külön ellenőrizd a Térszökkenő, Maghordó manó, Kémfutár és Alakváltó képességeit, a tornyok erőkorlátait, a főhadiszállás elfoglalását és a győzelmi feltételeket. Konkrét hiba esetén javítsd azt kizárólag ebben a két fájlban, és írd le röviden a javítást. Ne módosíts más fájlt, ne stagingeld, ne commitold és ne pushold a változtatásaidat; az eredményt és a diffet add át felülvizsgálatra. Ne változtasd meg a tárhely láthatóságát vagy a Pages-beállításokat.
