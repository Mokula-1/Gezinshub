# Gezinshub · Heuvelstraat 18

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
- Receptenbronnen: Leuke Recepten (laat kopiëren voor eigen gebruik toe; ook de recepten van de week), en om in te zoeken Kokerellen en Voedzaam & Snel (verbieden het nergens; nagekeken op 17 december 2026). Lekker en Simpel verbiedt overnemen zonder toestemming, Chickslovefood verbiedt automatisch verzamelen voor hun club, Cookameal heeft geen leesbare receptgegevens. Njam, Dagelijkse Kost, 15gram, Solo en 24Kitchen verbieden automatisch uitlezen; Albert Heijn en Colruyt weigeren het. Lees eerst de voorwaarden voor je een site toevoegt, omzeil nooit een blokkering, en toon altijd de link in plaats van de bereidingstekst.
- Vercel deployt automatisch bij elke push naar `main`.

## Design
Kleurrijk en roze (lievelingskleur van Saartje en Koen), speels maar eenvoudig. Fonts: Fredoka (titels) en Nunito (tekst). Kleur per persoon: Koen zwart, Saartje roze, Millie paars, Maybelle rood, Jerom blauw (fel, met witte letters; bij Saartje een donkere letter). Licht of donker kies je met de knop bovenaan (per toestel bewaard in localStorage; standaard volgt de app het toestel). Grote knoppen (min. 44px) maar niet overdreven. Moet goed werken op de gsm (geen zijwaarts scrollen), op een laptop, en later op een Samsung Family Hub-koelkast (staand scherm, via de browser).

## Wat er al in zit
Thuis (wie is er thuis, vanavond eten, aftellen naar de volgende wissel), Eten & prep (weekmenu voor deze en volgende week met porties per dag en "dubbel maken", prepdag met kloktijden en timers, voorraad van koelkast en diepvries, eigen recepten, Ideeën met zoekbalk, recepten van de week en een link plakken), Boodschappen (basisvoorraad zoals zout, peper en olie: tik op wat op is en het komt op de lijst; per afdeling, volgorde per winkel: Albert Heijn, Lidl, Aldi, Jumbo; meeneemlijstje met tassen en diepvrieszak), Agenda & hobby's (afspraken kunnen herhalen: elke week, om de 2 weken, elke maand, elk jaar), Samen (gezinsbord zonder punten of sterren: wie helpt mee, en "ons fijne moment" van de dag), Wissels (regeling per kind, overzicht van twee weken, uitzonderingen, meegeeflijst, overdrachtsnotitie), Huisregels met prentjes, Fotolijst.

Foodprep in de gegevens: `weeks` (per maandag: menu, vinkjes, prepstappen), `stock`, `recipes` (eigen of aangepaste recepten, voor 5 personen), `hidden`, `timers`, `prepStart`, `tips` (per maandag: de acht voorgestelde recepten). Een recept met `live` kook je vers op de avond zelf en staat niet in het prepplan; `url` en `img` komen van de bron. De oude rijen `menu`, `prep` en `checked` worden één keer omgezet (`migrate`) en daarna niet meer gebruikt.

Verblijf van de kinderen:
- Millie en Jerom: nu om het andere weekend, vrijdag 17u tot zondag 17u (weekend van 18–20 december 2026 is bij Koen). Uiterlijk vanaf 30 juli 2027 week om week (co-ouderschap) met wissel op zondag. Instelbaar in Instellingen.
- Maybelle: op haar weekend vrijdag om 15u (meteen na school) bij ons; elke zondag om 18u terug bij ons; ma–di bij ons; is ze dat weekend (vr–zo) bij ons, dan gaat ze woensdagochtend naar school en naar papa, anders blijft ze woensdag tot 18u; donderdag bij papa; om het andere weekend vr–zo bij ons.
- Tabblad Wissels = dashboard (aftellen, maandkalender waarin je per dag kan aanpassen wie er is, komende uitzonderingen, meegeeflijst, overdrachtsnotitie). Alle regelingen, uitzonderingen en het account staan in het tabblad Instellingen.
- Uitzonderingen (vakantie, ruil) gaan altijd voor.
- `S.fixes` onthoudt eenmalige correcties van gegevens (zoals `mj2026`: regeling Millie en Jerom op 17 december 2026 teruggezet naar om het andere weekend vanaf 18 december, week om week vanaf 30 juli 2027; `mb2026`: weekend van Maybelle gelijkgezet zodat 18–20 december 2026 haar weekend bij ons is).

## Roadmap
Werkwijze van Koen en Saartje: ideeën eerst op deze roadmap, dan blok per blok (tabblad per tabblad) inbouwen.

Uit de brainstorm van 17 december 2026:
- Na de verhuis de weken van Millie en Jerom zo leggen dat ze samen met Maybelle zijn (wissel op zondag, dezelfde weekends als Maybelle). Agenda daarop afstemmen.
- Werkagenda's van Koen en Saartje tonen op Thuis (Google Calendar), pas nadat Koen de agenda in Studio herwerkt heeft.
- Prijzen vergelijken tussen Albert Heijn, Lidl, Aldi en Jumbo, zodat de winkelkeuze iets doet.
- Collect&Go (Colruyt): geen publieke API, dus geen automatisch mandje. Alternatief: lijst met Colruyt-productnamen en een prijsschatting op basis van vorige keren.
- Huiswerk niet vergeten: voor Millie (9) en straks Maybelle (eerste leerjaar).
- Kinderen kiezen zelf waarmee ze helpen op het gezinsbord; voor Jerom grote prentjes.
- Nieuw tabblad voor het huis: lijst van wat we nog moeten kopen (wasmachine, droogkast, koelkast, bed, zetel… met voorstellen per kamer). Na de aankoop een foto van het kasticket toevoegen; het toestel schuift dan naar "ons huis" met datum, winkel en einde van de garantie, zodat het ticket altijd terug te vinden is.
- Namen van de tabbladen herzien: "Thuis" wordt bv. "Overzicht"; "Eten & prep" wordt "Eten", met Boodschappen erin (weekmenu, ideeën, prepdag en boodschappen samen in één tabblad).
- Samen: veel meer leuke dingen om samen te doen (ideeën voor activiteiten).
- Nieuw tabblad "Uitjes": ideeën voor uitstapjes met het hele gezin (vooral) en voor Koen en Saartje met z'n tweeën. Per idee: voor wie, binnen of buiten (ook iets voor regendagen), ongeveer wat het kost, een link, en "gedaan" met een foto voor de herinneringsfeed. Startideeën per soort: speeltuin, zwembad, dierenpark, boswandeling met picknick, pannenkoekenhuis, museum voor kinderen, fietstocht; met z'n tweeën: etentje, wellness, concert of film, citytrip.
- Foto's van het gezin in de rondjes in plaats van letters (Millie en Maybelle hebben allebei een M; hun kleur maakt het nu duidelijk).
- "Ons fijne moment" koppelen aan de agenda.
- "Ons fijne moment" wordt een herinneringsfeed: bij elk moment een passende stockfoto, met een knop om een eigen foto toe te voegen; week per week terugkijken, en de momenten tonen op het Thuis-scherm en in de fotolijst.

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
