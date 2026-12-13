# Határvidék

Kétjátékos, böngészőben futó taktikai térképfoglaló játék prototípusa. Az alap a váltott húzás és lehelyezés, a fokozatosan elfoglalt útvonalakon való terjeszkedés, az egységek erő szerinti felülrétegzése és a lezárt régiók jutalma. A térképek és az egységek saját, cserélhető példatartalom.

## Indítás

Nincs buildlépés, külső könyvtár vagy külső eszköz. A modulok miatt HTTP szerverről nyisd meg a játékot:

    py -m http.server 8000 --directory site

Ezután látogass el a http://localhost:8000 címre. A játék két embernek készült egy eszközön; online többjátékos mód még nincs.

## Játékmenet

Kezdéskor véletlenszerűen választ kezdőjátékost a játék. Saját körödben húzhatsz legfeljebb két egységet (a kéz legfeljebb nyolc lapos), vagy lehelyezhetsz egyet. Általában a saját főhadiszállásodhoz kapcsolódó útvonalon terjeszkedhetsz, és ellenfél által birtokolt mezőre csak nagyobb erejű egységgel léphetsz. A Térszökkenő átugorhatja a kapcsolódási korlátozást, de az erő- és toronykorlátokat betartja. Az Alakváltó joker bármilyen erejű ellenséges lapot felülír; nulla ereje miatt utána bármely egység ráhelyezhető. A Maghordó manó lehelyezése két egységet húz, a Kémfutár pedig egy ellenfél-kézben tartott lapot semmisíthet meg. A megsemmisített egység felfedve a temetőbe kerül. A régiót körülvevő összes bázis birtoklásával kitüntetéseket szerzel. Az ellenfél főhadiszállásának elfoglalása vagy a térkép kitüntetéscéljának teljesítése azonnal győzelmet ér; ha nincs szabályos akció, a kitüntetések döntenek.

A kiinduló szabályvázlat a kiadó [hivatalos játékszabályára](https://www.gemklub.hu/custom/gemklub/image/data/srattached/18b277c012e09e741babdd2671cb5d27_Jatekok_harca.pdf) támaszkodik. Ez a prototípus saját kódot, neveket, egységeket és térképeket használ.

## Szerkezet

- site/index.html és site/styles.css: böngészős felület és megjelenés.
- site/src/game-engine.js: körök, húzás, lehelyezés, kapcsolódás, régiók és győzelmi feltételek.
- site/src/game-data.js: pályagenerátor, térképek, egységkatalógus és játékos-színek. A „Bástyák próbája” bemutató pályán a `minStrength` és `maxStrength` mezők korlátozzák a tornyok elfoglalását.
- site/assets/units/: tizenkét saját egységgrafika.
- site/assets/maps/: Páraberek és Zúzmaragerinc fantasy térképhátterei.
- .github/workflows/pages.yml: statikus GitHub Pages közzététel a main vagy master ágra küldéskor.

Új pályához adj térképadatot a game-data.js fájlban; minden bázisnak útvonal-kapcsolatokra, minden régiónak határoló bázisazonosítókra van szüksége. Térképháttérhez add meg a `backgroundImage` útvonalát. A korlátozott bázisokhoz adj `minStrength` és/vagy `maxStrength` értéket. Új egységhez adj katalógusbejegyzést és grafikát; egy játékos paklijába minden típusból három példány kerül. Az `ability.type` mezőben az `anywhere`, `drawOne`, `drawTwo`, `destroyOpponentHandUnit` és `joker` képességek használhatók.

## GitHub Pages

Töltsd fel a projektet a GitHub-adattáradba, majd a Settings → Pages oldalon állítsd a közzététel forrását GitHub Actions-re. A workflow a site/ mappát publikálja minden main vagy master ágra küldés után.
