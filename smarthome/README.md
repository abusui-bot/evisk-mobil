# Casa Smart – control pentru dispozitive Tuya / Smart Life

Aplicație smart home (web, instalabilă pe telefon) pentru becuri, prize, întrerupătoare, jaluzele, termostate, senzori și orice alt dispozitiv din **Smart Life** sau **Tuya Smart**. Multe mărci vândute în România (Nedis, Lidl Silvercrest, Moes, Gosund, Blitzwolf, Avatto, Zemismart etc.) folosesc platforma Tuya, deci merg și ele.

- Pornit/oprit direct de pe card, ecran de detalii cu toate controalele dispozitivului
- Becuri: luminozitate, alb cald/rece, culoare
- Prize: consum (W, V, mA), oprire automată
- Jaluzele: deschide/stop/închide și poziție
- Termostate, senzori de temperatură și umiditate, senzori de ușă, baterie
- Scene Tap-to-Run din Smart Life
- Camere, favorite, redenumire și ascundere (salvate pe telefon)
- Parolă opțională, instalare pe ecranul principal (PWA)

Controalele se construiesc automat din specificația fiecărui dispozitiv, deci și dispozitivele neprevăzute primesc butoane/slidere potrivite.

Două variante, cu aceeași interfață:

- **Aplicație Android (`CasaSmart.apk`)**: se instalează pe telefon și vorbește **direct** cu Tuya Cloud, fără niciun server. Cheile se completează în aplicație, la Setări.
- **Server + browser/PWA**: `server.js` rulează pe un PC sau Raspberry Pi și deschizi aplicația din browser, de pe orice telefon (inclusiv iPhone).

## Aplicația Android

1. Descarcă `smarthome/CasaSmart.apk` pe telefon și deschide-l. Android cere o singură dată permisiunea de a instala aplicații din surse necunoscute (din browser sau din managerul de fișiere).
2. Aplicația pornește în **mod demo**. Ca să vezi dispozitivele tale, fă pașii de mai jos din „Legarea dispozitivelor tale reale” (1–5), apoi în aplicație: **Setări → Cont Tuya / Smart Life** → Access ID, Access Secret, regiunea, UID → **Testează** → **Salvează**.

Cerințe: Android 7.0 sau mai nou. Cheile rămân doar pe telefon. Aplicația are nevoie doar de permisiunea de Internet.

### Construirea APK-ului

Fără Android Studio sau Gradle, cu uneltele din Ubuntu/Debian:

```bash
sudo apt install default-jdk aapt dalvik-exchange zipalign apksigner android-sdk-platform-23
smarthome/android/build.sh                  # → smarthome/CasaSmart.apk
VERSION_NAME=1.0.1 VERSION_CODE=2 smarthome/android/build.sh   # versiune nouă
```

La prima rulare se creează cheia de semnare `android/keystore/casasmart.jks` (nu e pusă în git). **Păstreaz-o**: o actualizare se instalează peste aplicația existentă doar dacă e semnată cu aceeași cheie; altfel trebuie dezinstalată versiunea veche (și se pierd setările). Pentru altă cheie: `KEYSTORE=/cale/cheie.jks KS_PASS=parola`.

Cum e făcută: `android/src/.../MainActivity.java` este un WebView care încarcă interfața din `assets/www` (copiată din `public/` la build) și oferă o punte Java pentru cereri HTTPS și semnătura HMAC. `android/www/local-backend.js` ține locul serverului, folosind același cod din `core/` ca și `server.js`.

## Cum funcționează

```
Telefon (browser / PWA)  ──►  server.js (PC, laptop, Raspberry Pi)  ──►  Tuya Cloud  ──►  dispozitive
```

Serverul ține cheile Tuya (nu ajung pe telefon) și semnează cererile către Tuya Cloud. Nu are dependențe – e nevoie doar de **Node.js 18+**.

## Varianta cu server: pornire rapidă (mod demo)

```bash
cd smarthome
npm start          # sau: node server.js
```

Deschide `http://localhost:8080`. Fără chei Tuya rulează cu 9 dispozitive simulate, ca să vezi cum arată.

De pe telefon, în aceeași rețea Wi-Fi: `http://IP-UL-CALCULATORULUI:8080`, apoi din meniul browserului alege **Adaugă pe ecranul principal**.

## Legarea dispozitivelor tale reale (o singură dată, ~10 minute)

1. Fă-ți cont pe **[iot.tuya.com](https://iot.tuya.com)** (Tuya IoT Platform; contul de dezvoltator e gratuit).
2. **Cloud → Development → Create Cloud Project**
   - Development Method: **Smart Home**
   - Data Center: **Central Europe** (pentru România; trebuie să fie același data center ca al contului tău Smart Life)
   - La pasul cu API-uri, păstrează-le pe cele propuse (IoT Core, Authorization, Smart Home Scene Linkage).
3. În proiect, pe tab-ul **Overview**, copiază **Access ID/Client ID** și **Access Secret/Client Secret**.
4. Tab-ul **Devices → Link App Account → Add App Account**: apare un cod QR. Deschide **Smart Life** pe telefon → **Eu (Me)** → iconița de scanare din dreapta sus → scanează codul. Toate dispozitivele din cont apar în listă.
5. Tot acolo copiază **UID**-ul contului (necesar pentru scene).
6. *(Aplicația Android: completezi aceste date în Setări și ai terminat.)* Pentru server, în folderul `smarthome` copiază `.env.example` ca `.env` și completează:

   ```env
   TUYA_ACCESS_ID=xxxxxxxxxxxxxxxx
   TUYA_ACCESS_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
   TUYA_REGION=eu
   TUYA_UID=eu1234567890abcdef
   APP_PASSWORD=o-parola-a-ta
   ```

7. Repornește serverul. În aplicație eticheta **DEMO** se schimbă în **Tuya**.

> Dispozitivele noi adăugate ulterior în Smart Life apar automat în aplicație.
> Contul gratuit Tuya IoT are abonamentul „IoT Core” valabil o perioadă; când expiră, se prelungește gratuit din **Cloud → Cloud Services → IoT Core → Extend Trial Period**.

### Regiuni

| `TUYA_REGION` | Data center |
|---|---|
| `eu` | Central Europe (implicit) |
| `weu` | Western Europe |
| `us` | Western America |
| `cn` | China |
| `in` | India |

## Acces din afara casei

Cel mai simplu și sigur e un VPN gratuit precum **Tailscale** (instalat pe server și pe telefon): aplicația rămâne accesibilă doar ție. Dacă deschizi portul în router, setează obligatoriu `APP_PASSWORD` și pune un proxy cu HTTPS în față.

## Rulare permanentă

Pe un Raspberry Pi sau un PC care stă pornit:

```bash
npm install -g pm2
pm2 start server.js --name casa-smart
pm2 save && pm2 startup
```

## Fișiere

| Fișier | Rol |
|---|---|
| `CasaSmart.apk` | aplicația Android gata de instalat |
| `server.js` | server HTTP, încărcare `.env` |
| `core/tuya.js` | client Tuya Cloud OpenAPI (semnătură HMAC-SHA256, token, dispozitive, comenzi, scene) |
| `core/mock.js` | dispozitivele simulate pentru modul demo |
| `core/router.js` | rutele API, comune serverului și aplicației Android |
| `public/` | interfața (HTML/CSS/JS fără framework, PWA) |
| `android/` | proiectul Android și `build.sh` |

## API intern

| Metodă | Rută | Descriere |
|---|---|---|
| GET | `/api/info` | mod (demo/tuya), scene disponibile, parolă activă |
| GET | `/api/devices` | lista dispozitivelor cu starea lor |
| GET | `/api/devices/:id` | funcții controlabile, senzori, stare |
| POST | `/api/devices/:id/commands` | `{"commands":[{"code":"switch_led","value":true}]}` |
| GET | `/api/scenes` | scenele Tap-to-Run |
| POST | `/api/scenes/:homeId/:sceneId/trigger` | rulează o scenă |

Cu `APP_PASSWORD` setat, cererile trebuie să aibă antetul `x-app-key: <parola>`.
