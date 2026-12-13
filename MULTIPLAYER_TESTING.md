# Telefonos többjátékos próba

## Indítás a PC-n

A repó gyökeréből indítsd a PowerShell fejlesztői szervert:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\serve-site.ps1 -BindAddress 192.168.1.50
```

Az `192.168.1.50` csak példa: helyettesítsd az `ipconfig` kimenetében látható, aktív helyi adapter IPv4-címével. Így a szerver csak azon a címen fogad kapcsolatot; az `127.0.0.1` alapérték önmagában csak a PC-ről érhető el. Ha a Windows tűzfal rákérdez, csak a magánhálózati hozzáférést engedélyezd. A szerver a `site` mappát szolgálja ki, és nem teszi nyilvánossá a projektet.

## Belépés két eszközről

1. A PC-n és a telefonon is ugyanazt a Wi-Fi hálózatot használd, és nyisd meg a `http://<PC-IPv4-címe>:8000` címet. A hálózat nem korlátozhatja az eszközök közti kapcsolatot.
2. Az első eszközön adj meg nevet, válassz pályát, majd hozd létre a szobát. Oszd meg a megjelenő kódot vagy meghívóhivatkozást.
3. A telefonon adj meg másik nevet, és a kóddal lépj be.

A host böngészőlapja maradjon nyitva. A szobák ideiglenesek, a játékadatot nem menti szerver. A PeerJS Cloud csak a társak összekapcsolásához szükséges jelzést kezeli; a játékmenet adatai közvetlenül a két böngésző között mennek. Mindkét eszköznek kell internetelérés a jelzőszolgáltatáshoz. Ha végeztél, a szervert `Ctrl+C` billentyűkkel állítsd le.
