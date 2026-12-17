# Gezinshub · Heuvelstraat 18

De gezinsapp van Koen en Saartje: wie er thuis is, weekmenu en prepplan, boodschappen met meeneemlijstje, agenda en hobby's, takenbord, wissels en uitzonderingen, huisregels en een fotolijst.

**Volledig apart van Studio.** Eigen GitHub-repo, eigen Supabase-project, eigen Vercel-project. Niets hier raakt de Studio-app. Later leest de hub alleen een paar dingen uit Studio (shoots, deadlines), nooit andersom.

Het is een gewone website zonder bouwstap: `index.html`, `config.js` en `icon.svg`, plus één kleine Vercel-functie (`api/recepten.js`) die recepten ophaalt.

## Eenmalig instellen

1. **Supabase** – maak een nieuw project aan, bijvoorbeeld `gezinshub` (dus niet het Studio-project).
   - SQL Editor → New query → plak `supabase/schema.sql` → Run.
   - Project Settings → API: kopieer de **Project URL** en de **anon public** key.
   - Authentication → URL Configuration: zet de **Site URL** op het Vercel-adres van de hub (stap 3).
2. **config.js** – vul de Project URL en de anon key in en push.
   De anon key mag in de code staan: de toegang wordt geregeld door de regels in `schema.sql` (alleen leden van jullie gezin zien jullie gegevens).
3. **Vercel** – Add New → Project → importeer de repo `gezinshub`.
   Framework preset: **Other**, geen build command, output directory leeg laten. Deploy.

## Eerste keer gebruiken

1. Koen opent de site, maakt een account en kiest **Gezin aanmaken** (naam: Heuvelstraat 18).
2. Op het Thuis-scherm, onderaan bij **Ons gezin**, staat de gezinscode.
3. Saartje maakt een eigen account en kiest **Ik heb een code**.
4. Vanaf dan zien jullie allebei hetzelfde, en wat de een aanpast, verschijnt meteen bij de ander.

Tip: op de gsm via "Zet op beginscherm" krijg je het roze icoontje als app.

## Wat nog niet gedeeld wordt

- Foto's in de fotolijst blijven op het toestel waar je ze toevoegt.
- De knop "nieuw weekmenu" kiest uit jullie eigen recepten. Nieuwe recepten vind je bij Ideeën.
