# Határvidék

Böngészőben futó, kétjátékos taktikai térképfoglaló prototípus. Játszható egy eszközön vagy online, szobakóddal. Az alap a váltott húzás és lehelyezés, a fokozatosan elfoglalt útvonalakon való terjeszkedés, az egységek erő szerinti felülrétegzése és a lezárt régiók jutalma. A térképek és az egységek saját, cserélhető példatartalom.

## Helyi indítás

Nincs buildlépés. A modulok miatt HTTP szerverről nyisd meg a játékot a repó gyökeréből:

    powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\serve-site.ps1

Ezután látogass el a `http://127.0.0.1:8000` címre. A script a `site/` mappát szolgálja ki; telefonos, helyi hálózati próbához add meg a PC aktív helyi IPv4-címét a `-BindAddress` kapcsolóval. Részletek: [MULTIPLAYER_TESTING.md](MULTIPLAYER_TESTING.md).

## Játékmenet

Kezdéskor véletlenszerűen választ kezdőjátékost a játék. Saját körödben húzhatsz legfeljebb két egységet (a kéz legfeljebb nyolc lapos), vagy lehelyezhetsz egyet. Általában a saját főhadiszállásodhoz kapcsolódó útvonalon terjeszkedhetsz, és ellenfél által birtokolt mezőre csak nagyobb erejű egységgel léphetsz. A Térszökkenő átugorhatja a kapcsolódási korlátozást, de az erő- és toronykorlátokat betartja. Az Alakváltó joker bármilyen erejű ellenséges lapot felülír; nulla ereje miatt utána bármely egység ráhelyezhető. A Maghordó manó lehelyezése két egységet húz, a Kémfutár pedig egy ellenfél-kézben tartott lapot semmisíthet meg. A megsemmisített egység felfedve a temetőbe kerül. A régiót körülvevő összes bázis birtoklásával kitüntetéseket szerzel. Az ellenfél főhadiszállásának elfoglalása vagy a térkép kitüntetéscéljának teljesítése azonnal győzelmet ér; ha nincs szabályos akció, a kitüntetések döntenek.

A kiinduló szabályvázlat a kiadó [hivatalos játékszabályára](https://www.gemklub.hu/custom/gemklub/image/data/srattached/18b277c012e09e741babdd2671cb5d27_Jatekok_harca.pdf) támaszkodik. Ez a prototípus saját kódot, neveket, egységeket és térképeket használ.

## Online többjátékos mód

Adj meg játékosnevet, hozz létre szobát, majd oszd meg a kódot vagy a meghívólinket. A másik játékos a saját böngészőjéből csatlakozik. A szobagazda böngészőlapja maradjon nyitva. A PeerJS Cloud a kapcsolódáshoz szükséges jelzést biztosítja; a játékmenet állapota a két böngésző között megy, a szerver nem tárolja. Mindkét eszköznek internetkapcsolat kell.

## Szerkezet

- index.html: belépő átirányítás, ha a Pages a main ág gyökeréből publikál.
- site/index.html és site/styles.css: böngészős felület és megjelenés.
- site/kalauz.html és site/kalauz.css: szabályzat, szemléltető példák, egységleírások és a képes tartalékgyűjtemény dokumentációja.
- site/src/game-engine.js: körök, húzás, lehelyezés, kapcsolódás, régiók és győzelmi feltételek.
- site/src/game-data.js: pályagenerátor, térképek, egységkatalógus és játékos-színek. A „Bástyák próbája” bemutató pályán a `minStrength` és `maxStrength` mezők korlátozzák a tornyok elfoglalását.
- site/assets/units/: tizenkét saját egységgrafika.
- site/assets/maps/: Páraberek és Zúzmaragerinc fantasy térképhátterei.
- site/assets/keszlet/: két új térkép és tíz egységkép tartalék készlete; a játék nem tölti be automatikusan ezeket.
- .github/workflows/pages.yml: statikus GitHub Pages közzététel a main vagy master ágra küldéskor.

Új pályához adj térképadatot a game-data.js fájlban; minden bázisnak útvonal-kapcsolatokra, minden régiónak határoló bázisazonosítókra van szüksége. Térképháttérhez add meg a `backgroundImage` útvonalát. A korlátozott bázisokhoz adj `minStrength` és/vagy `maxStrength` értéket. Új egységhez adj katalógusbejegyzést és grafikát; egy játékos paklijába minden típusból három példány kerül. Az `ability.type` mezőben az `anywhere`, `drawOne`, `drawTwo`, `destroyOpponentHandUnit` és `joker` képességek használhatók.

## GitHub Pages

Ajánlott forrásként a Settings → Pages oldalon válaszd a **GitHub Actions** lehetőséget. A workflow a `site/` mappát teszi ki, és minden `main` vagy `master` ágra küldés után elindul. Ha a `main` ág gyökerét választod, a gyökér `index.html` a `site/` játékra irányít át. A projektoldal címe általában `https://kilab3ez.github.io/hatarvidek/`; a tényleges címet a Pages beállítás és a sikeres telepítés mutatja.
