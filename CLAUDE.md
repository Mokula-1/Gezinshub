# Hartjesheuvel · Heuvelstraat 18

(De app heet sinds 18 december 2026 "Hartjesheuvel". Repo, Supabase-project en Vercel-project heten nog `gezinshub`, en de localStorage-sleutels beginnen nog met `gezinshub-`: dat blijft zo, anders gaan gegevens verloren.)

De gezinsapp van Koen en Saartje. Live op https://gezinshub-blond.vercel.app

## Wie en wat
- Koen bouwt dit samen met Claude. Saartje gebruikt de app ook. De kinderen krijgen later een eigen, eenvoudige weergave.
- Gezin: Koen, Saartje, Millie (9) en Jerom (3, kinderen van Koen), Maybelle (5, dochter van Saartje).
- Verhuis naar Heuvelstraat 18 in Heusden: eind juli 2027. Tot dan is het gebruik beperkter.
- Taal: alles in de app is Nederlands (Vlaams). Antwoord Koen in het Nederlands als hij typt.

## Harde regel: los van Studio
De hub staat volledig apart van Koen's Studio-app (fotografie): eigen GitHub-repo (deze), eigen Supabase-project (`gezinshub`), eigen Vercel-project. Nooit de Studio-repo, -databank of -keys aanraken of hergebruiken. Een latere koppeling werkt maar in één richting: de hub **leest** uit Studio (shoots, bewerkingsdeadlines), Studio verandert nooit door de hub.

## Techniek
- Statische site, geen bouwstap: `index.html` (alles: opmaak, stijl, script), `config.js` (Supabase URL + publishable key, mag publiek), `icon.svg` (logo: roze badge met "18" en vijf stipjes), `icons/` (PNG-iconen, ook maskable), `manifest.webmanifest` en `sw.js` (kleine service worker zonder cache) zodat de hub als echte app installeert zonder Chrome-icoontje.
- Supabase via `@supabase/supabase-js` (UMD van jsDelivr, vaste versie). Login met e-mail en wachtwoord.
- Databank: `supabase/schema.sql`. Tabellen `households` (met `invite_code`), `household_members`, `hub_docs` (één rij per onderdeel: `key` + `value` jsonb). RLS: alleen leden van een gezin lezen/schrijven hun gezin. `create_household` en `join_household` zijn RPC's. Realtime staat aan op `hub_docs`.
- De app houdt één staat-object `S` bij; elke sleutel van `DEF()` is een rij in `hub_docs`. Wijzigingen gaan per sleutel naar Supabase (`push`), en live updates komen binnen via een realtime-kanaal. `merge3` voegt gelijktijdige wijzigingen samen: geef items in lijsten daarom een vaste `id`. Er wordt pas opgeslagen als `loaded` waar is, anders overschrijven de beginwaarden de echte gegevens.
- Zonder ingevulde config draait de app lokaal met localStorage (handig om te testen).
- Wijzig je het schema: schrijf de SQL zo dat hij opnieuw uitgevoerd kan worden, en zeg Koen dat hij hem in de SQL Editor moet runnen.
- `api/recepten.js` is een Vercel-functie zonder pakketten: ze haalt recepten op (lijst, acht voor de week, of één link) en antwoordt enkel aan ingelogde gezinsleden. Geen AI, geen kosten: Koen wil geen maandelijkse kosten in de app.
- Receptenbronnen: Leuke Recepten (laat kopiëren voor eigen gebruik toe; ook de recepten van de week), en om in te zoeken Kokerellen en Voedzaam & Snel (verbieden het nergens; nagekeken op 17 december 2026). Lekker en Simpel verbiedt overnemen zonder toestemming, Chickslovefood verbiedt automatisch verzamelen voor hun club, Cookameal heeft geen leesbare receptgegevens. Njam, Dagelijkse Kost, 15gram, Solo en 24Kitchen verbieden automatisch uitlezen; Albert Heijn en Colruyt weigeren het. Lees eerst de voorwaarden voor je een site toevoegt, omzeil nooit een blokkering, en toon altijd de link in plaats van de bereidingstekst. `regel()` haalt haakjes weg; bleef er enkel een hoeveelheid over ("2 zakken (Bugles)"), dan wordt de tekst tussen haakjes of na de komma de naam. Een kaal eenheidswoord als naam wordt "Zakken (zie recept)".
- Foto's: eigen foto's gaan verkleind (jpg, max. 1600 px) naar de privé Storage-bucket `fotos`, pad `<household_id>/<uuid>.jpg`; alleen leden van dat gezin kunnen ze zien, toevoegen of weghalen (`is_member_path`). De app toont ze via signed URL's (1 uur). Stockfoto's komen van Openverse (api.openverse.org, gratis, zonder sleutel, rechtstreeks vanuit de browser; anoniem ongeveer 10 zoekopdrachten per dag per toestel) en tonen altijd maker en licentie.
- Meldingen (web push, gratis): `api/push.js` (zonder pakketten) versleutelt (RFC 8291) en ondertekent (VAPID, RFC 8292) zelf. Publieke sleutel in `config.js` (`vapidPublicKey`), de geheime alleen als omgevingsvariabele `VAPID_PRIVATE_KEY` in Vercel. Tabel `push_subs` (per gsm, eigen rijen), RPC's `push_targets` en `push_forget`. In de app: `meld(to,titel,tekst,url)`; `sw.js` toont de melding en opent bij een tik de `url` (bv. `/#thuis/liefjes`). Per gsm aan te zetten in Instellingen. Gebruik `meld()` ook voor latere meldingen (to-do's…).
- Vercel deployt automatisch bij elke push naar `main`.

## Design
Kleurrijk en roze (lievelingskleur van Saartje en Koen), speels maar eenvoudig. Fonts: Fredoka (titels) en Nunito (tekst). Kleur per persoon: Koen zwart, Saartje roze, Millie paars, Maybelle rood, Jerom blauw (fel, met witte letters; bij Saartje een donkere letter). Licht of donker kies je met de knop bovenaan (per toestel bewaard in localStorage; standaard volgt de app het toestel). Grote knoppen (min. 44px) maar niet overdreven. Moet goed werken op de gsm (geen zijwaarts scrollen), op een laptop, en later op een Samsung Family Hub-koelkast (staand scherm, via de browser).

## Wat er al in zit
Tabbladen (sinds 17 december 2026): Overzicht, Eten, Agenda & hobby's, Wissels, Samen, Uitjes, Ons huis, Afspraken, Instellingen. De interne sleutels bleven (`thuis`, `eten`, `taken`, `regels`…); het subtabblad van Eten staat in het adres (`#eten/boodschappen`, `#eten/ideeen`…) zodat vernieuwen op dezelfde plek blijft, en `#boodschappen` opent Eten op Boodschappen. Op de boodschappenlijst staat bij elk item voor welk recept het is.

Overzicht (bovenaan wie is er thuis, vanavond en de wisseltegel; daaronder de Liefjes-kaart: dagen samen sinds `couple.start` (24 februari 2025) met aftellen naar de volgende verjaardag als koppel, humeur (`mood`, 27 keuzes waaronder hangry en stout), afstand (`loc`), berichtjes (`memos`: getypt of met de vinger getekend, tekening als jpg in de privé opslag; getoond als klein gesprek met de laatste 4, eigen berichtjes rechts, bubbel in de kleur van wie het stuurde, met "X voor Y · om uu:mm"). Humeur en berichtjes gaan van wie ingelogd is: `ik()` haalt de naam uit `S.who` (account-id → Koen/Saartje), anders uit het e-mailadres, anders vraagt de hub het één keer. Afstand: bij elk openen of vernieuwen van de app (en bij terugkomen hooguit om de 2 minuten) één ruwe locatie zonder gps, afgerond op 0,01° (± 1 km), per gsm aan of uit in Instellingen (localStorage `gezinshub-afstand`), nooit op de koelkast; getoond op een zwart-wit kaartje (OpenStreetMap-tegels, `tile.openstreetmap.org`, met vermelding, CSS-filter grijs) met jullie rondjes en een stippellijn, en samen (< 1,5 km) een kloppend hartje; zonder locatie een tekening; vanavond eten, aftellen naar de volgende wissel, huiswerk voor vandaag of morgen), Eten (weekmenu tot 3 weken vooruit, 7 dagen: ma–vr voor de prepdag met "x aan tafel" per dag; bovenaan "Prepdag": welk gerecht van die week je op de zondag ervoor eet (`weeks[m].prepEat`), dat gerecht wordt groter op de boodschappenlijst en in het prepplan, en die zondag toont het als avondeten (het oude vinkje "dubbel maken" is weg); za standaard frietjes en zo standaard restjes, of een recept dat je die dag vers kookt (niet in het prepplan, wel op de boodschappenlijst), Boodschappen, prepdag met kloktijden en timers, voorraad van koelkast en diepvries met daaronder de basisvoorraad (zout, peper, olie…: tik op wat op is en het komt op de boodschappenlijst), eigen recepten, Ideeën met zoekbalk, recepten van de week en een link plakken), Boodschappen binnen Eten (winkelkeuze Colruyt, Albert Heijn, Lidl, Aldi, Jumbo; bij elk product een zoekknop die de winkel opent (`zoekLink`: eigen zoekadres per winkel in Instellingen met {q}, anders Google op de site van de winkel; Albert Heijn en Jumbo hebben een standaard zoekadres); prijzen leren van kastickets: foto in de app, gelezen op de gsm met Tesseract.js (jsDelivr, gratis, zonder AI, foto niet bewaard), nakijken en bewaren in `prijzen[winkel][naam]`; schatting van de lijst per winkel en een vergelijking op dezelfde producten; per afdeling, volgorde per winkel: Albert Heijn, Lidl, Aldi, Jumbo; meeneemlijstje met tassen en diepvrieszak), Agenda & hobby's (afspraken kunnen herhalen: elke week, om de 2 weken, elke maand, elk jaar; huiswerk `homework` per kind met datum, Maybelle pas vanaf 1 september 2027), Samen (gezinsbord zonder punten of sterren: wie helpt mee; "ons fijne moment" van de dag met eigen foto of stockfoto, `moments` met `id` en `ph`; ideeën om samen te doen per soort, met één tik op het bord), Uitjes (`uitjes`, 38 startideeën: voor gezin of wij, binnen/buiten/allebei, kost 0–3, link; "Plannen" zet een afspraak in de agenda (`plan.ev` = id in `events`) en het uitje komt onder "Gepland" met verzetten of "Niet meer"; op of na de dag "Gedaan! Foto erbij", dat maakt een fijn moment aan waar de foto bij hoort; "Al gedaan" kan ook zonder plannen), Ons huis (`huis`: wat we nog moeten kopen per kamer, met budget en link; ideeën per kamer; "Gekocht!" vraagt datum, winkel, bedrag, garantie in jaren (`garantieTot`) en een foto van het kasticket (`ticket`, privé opslag, max. 2000 px); gekochte spullen staan onder "In ons huis", het ticket opent groot met één tik), Wissels (regeling per kind, overzicht van twee weken, uitzonderingen, meegeeflijst, overdrachtsnotitie), Afspraken met prentjes (vroeger Huisregels), Fotolijst (foto's van dit toestel plus alle eigen foto's uit Samen en Uitjes, met dagen samen erbij). Per toestel (localStorage `gezinshub-toestel` = `koelkast`, een vinkje in Instellingen) zet je de koelkastmodus aan. Op de koelkast gaat de fotolijst aan na 5 minuten zonder aanraking.

Foodprep in de gegevens: `weeks` (per maandag: menu van 7 dagen (oude weken met 5 worden aangevuld), vinkjes, prepstappen), `stock`, `recipes` (eigen of aangepaste recepten, voor 5 personen), `hidden`, `timers`, `prepStart`, `tips` (per maandag: de acht voorgestelde recepten). Een recept met `live` kook je vers op de avond zelf en staat niet in het prepplan; `url` en `img` komen van de bron. De oude rijen `menu`, `prep` en `checked` worden één keer omgezet (`migrate`) en daarna niet meer gebruikt.

Verblijf van de kinderen:
- Millie en Jerom: nu om het andere weekend, vrijdag 17u tot zondag 17u (weekend van 18–20 december 2026 is bij Koen). Uiterlijk vanaf 30 juli 2027 week om week (co-ouderschap) met wissel op zondag. Instelbaar in Instellingen.
- Maybelle: op haar weekend vrijdag om 15u (meteen na school) bij ons; elke zondag om 18u terug bij ons; ma–di bij ons; is ze dat weekend (vr–zo) bij ons, dan gaat ze woensdagochtend naar school en naar papa, anders blijft ze woensdag tot 18u; donderdag bij papa; om het andere weekend vr–zo bij ons.
- Tabblad Wissels = dashboard (aftellen, maandkalender waarin je per dag kan aanpassen wie er is, komende uitzonderingen, meegeeflijst, overdrachtsnotitie). Alle regelingen, uitzonderingen en het account staan in het tabblad Instellingen.
- Uitzonderingen (vakantie, ruil) gaan altijd voor.
- `S.fixes` onthoudt eenmalige correcties van gegevens (zoals `mj2026`: regeling Millie en Jerom op 17 december 2026 teruggezet naar om het andere weekend vanaf 18 december, week om week vanaf 30 juli 2027; `mb2026`: weekend van Maybelle gelijkgezet zodat 18–20 december 2026 haar weekend bij ons is).

## Roadmap
Werkwijze van Koen en Saartje: ideeën eerst op deze roadmap, dan blok per blok (tabblad per tabblad) inbouwen.

Dringend (genoteerd 18 december 2026, snel aanpakken):
- Boodschappenlijst op de gsm netjes uitlijnen: alles op één lijn (vinkje, naam, hoeveelheid, "voor …", prijs, zoeken); de zoekknop wordt gewoon een vergrootglasje zonder achtergrond. Nu is het een kakofonie.
- "Niet vergeten mee te nemen": lettertype en layout herzien (boodschappentassen en diepvrieszak staan in een te groot, verkeerd lettertype).
- Slimmere hoeveelheden: "1 eigeel" moet "eieren" worden (eieren koop je per doos); zo ook andere delen van een product (eiwit, sap van een citroen…) omzetten naar wat je echt koopt.
- "2× zak" bij de ovenschotel met bugles komt nog terug, en de zoekknop zoekt dan naar vuilzakken: een naam die enkel een eenheid is nooit tonen of zoeken; het product uit het recept halen of duidelijk vragen.

Uit de brainstorm van 17 december 2026:
- Na de verhuis de weken van Millie en Jerom zo leggen dat ze samen met Maybelle zijn (wissel op zondag, dezelfde weekends als Maybelle). Agenda daarop afstemmen.
- Werkagenda's van Koen en Saartje tonen op het Overzicht (Google Calendar), pas nadat Koen de agenda in Studio herwerkt heeft.
- Collect&Go (Colruyt): geen publieke API, dus geen automatisch mandje (inloggen namens jou mag niet en breekt). Wel gebouwd: zoekknop per product en prijzen van kastickets.
- Kinderen kiezen zelf waarmee ze helpen op het gezinsbord; voor Jerom grote prentjes.
- Weekmenu: tikken op een dag moet meer tonen dan nu. Restjeskermis (een avond uit de diepvries) eventueel later als eigen keuze.
- Ons huis, later: kastickets als pdf (de opslag neemt nu enkel jpg; pdf vraagt een aanpassing in schema.sql), en een melding als een garantie bijna afloopt.
- Foto's van het gezin in de rondjes in plaats van letters: voorlopig niet, de kleurtjes werken goed (17 december 2026).
- "Ons fijne moment" koppelen aan de agenda.
- "Ons fijne moment" wordt een herinneringsfeed: week per week terugkijken, en de momenten tonen op het Overzicht en in de fotolijst. (Eigen foto of stockfoto bij een moment zit er al in.)

Gedaan op 17 december 2026: nieuwe namen van de tabbladen (Boodschappen in Eten), foto's bij fijne momenten, huiswerk, ideeën in Samen, tabblad Uitjes, tabblad Ons huis met kastickets, Liefjes-kaart (dagen samen, humeur, afstand, berichtjes getypt of getekend, melding bij een nieuw berichtje), eigen foto's in de fotolijst, koelkast naar de fotolijst na 5 minuten.

Eerder gepland:
1. Eerst: foodprep echt bruikbaar maken (weekmenu, prepplan, boodschappen) en een paar weken gebruiken.
2. Recepten van de week en zoeken (gedaan, gratis via Leuke Recepten in plaats van AI). Later eventueel praten tegen de koelkast.
3. Keto voor Koen: per gerecht een keto-variant (bv. zelfde saus op courgetti) en een apart blok "Koen keto" in de boodschappenlijst.
4. Foto bij elke maaltijd in het "vanavond"-vak (stockfoto's), en stockfoto's in de fotolijst.
5. Koppeling met Studio (alleen lezen): shoots in de gezinsagenda, waarschuwing bij een shoot op een kinderweekend of wisseldag, bewerkingsdeadlines als "drukke week", snelle diepvriesmaaltijd op shootdagen.
6. Boodschappen eventueel naar Google Keep (lastig: geen gewone API voor privé-accounts; een afvinklijst in de app zelf kan beter zijn).
7. Na de verhuis: slim huis via Home Assistant (Philips Hue in de woonkamer, eventueel IKEA voor gang en badkamer; Somfy-zonwering, rolluiken, automatische poort, zonnepanelen) en meldingen op de LaMetric-klok. In de hub alleen eenvoudige knoppen en tegels.
8. Later: een eigen weergave voor de kinderen; nieuwe accounts afsluiten zodra Koen en Saartje allebei binnen zijn.

## Werkwijze
- Kleine, duidelijke stappen; laat Koen het eerst zien voor grote veranderingen.
- Test op gsm-breedte (320–412 px) voor je pusht: niets mag breder zijn dan het scherm.
- Gegevens uit de databank nooit als HTML invoegen: altijd via `esc()`.
- Elke knop met `data-del…` (en `data-nofoto`) vraagt eerst "… verwijderen?" in het venster `#ask`; geef zo'n knop altijd een `aria-label` als "<naam> verwijderen".
