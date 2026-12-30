# TarkkaMarkka

Numerovisailu ystäville: juontajan, pelaajien ja esitysnäytön käyttöliittymät, kysymyskuvat, QR-liittyminen, vedot ja reaktioyllätykset. Tämä on itsenäinen Cloudflare Workers -versio alkuperäisestä TarkkaMarkasta (lähdeversio c172e0b), ilman ChatGPT Sites -palveluriippuvuutta.

## Kehitys

Node.js 22.13+ (suositus 24).

```sh
npm ci
npm test
npm run check
npm run test:integration
npm run dev
```

Integraatiotesti käyttää paikallista Workers-emulaattoria eikä julkista palvelinta. Se testaa kymmenen samanaikaisen pelaajan liittymisen ja vastaukset, salaiset vastaukset, kuvien tallennuksen, pisteytyksen ja reaktiohälytyksen. 

## Cloudflare Workers Builds

Luo erilliset Workerit samalta GitHub-repositoriolta:

| Ympäristö | Worker | Git-haara | Build command | Deploy command |
| --- | --- | --- | --- | --- |
| Testi | tarkkamarkka-test | test | npm run build | npx wrangler deploy --env test |
| Tuotanto | tarkkamarkka | main | npm run build | npx wrangler deploy --env="" |

Wrangler-määritykset ovat repositoriossa. Cloudflare luo SQLite-backed Durable Object -luokan ensimmäisellä julkaisulla. D1- tai R2-tietokantaa ei tarvita; kunkin huoneen kuvat ovat sen omassa SQLite-tallennuksessa. Varmista, että Workers Free -tilin kiintiö riittää. 

Käsin Cloudflare-tilillesi kirjautuneena: `npm run deploy:test` tai `npm run deploy`.

## Arkkitehtuuri

- Vite + React, alkuperäinen CSS ja fontit.
- Jokainen huone on SQLite-backed Durable Object, joka tallentaa pelitilan ja kuvat.
- Huonekohtainen WebSocket (hibernointi) välittää muutokset juontajalle, pelaajille ja esitysnäytölle. Jokainen yhteys saa vain sille sallitun näkymän.
- Toiminnot lähetetään HTTPS-pyynnöillä, ja yksi Durable Object käsittelee ne järjestyksessä.
- Reaktioyllätyksen ajastin käyttää Durable Object -hälytystä. Pollaus toimii vain yhteyskatkossa vararatkaisuna.
- Peli ei tarvitse ChatGPT-tiliä. Kysymykset syötetään pelin luomisvaiheessa kuten alkuperäisessä versiossa.
- Uusi ympäristö ei sisällä vanhan ChatGPT Sites -palvelun keskeneräisiä pelihuoneita tai sinne tallennettuja kuvia. Alkuperäinen palvelu säilyy erikseen.

Älä tallenna Cloudflare- tai GitHub-tunnuksia repositorioon.
