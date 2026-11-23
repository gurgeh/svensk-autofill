# Svensk autofyll

Ett fristående Chrome-tillägg som kompletterar svenska adress-, kontakt- och kortfält med HTML-attributet `autocomplete`. Chrome eller Bitwarden visar sina vanliga förslag och fyller i efter användarens val.

## Installera

Öppna `chrome://extensions`, slå på **Utvecklarläge**, klicka på **Läs in okomprimerat** (Load unpacked) och välj katalogen `extension`. Ladda om öppna formulär. Efter en kodändring, klicka på tilläggets omladdningsknapp och ladda om webbsidan.

För att använda Bitwardens meny för adresser behöver du en sparad identitet och aktiverade identitetsförslag i Bitwarden. För Chromes adressifyllning behöver du en sparad adress och aktiverad adressifyllning i Chrome.

## Rätta ett fält

Högerklicka i ett textfält och välj **Kom ihåg som** och fälttypen. Regeln börjar gälla direkt. På andra sajter används dina sparade kopplingar när de inbyggda reglerna saknar träff. Samma etikett, aria-text eller platshållare kan ge träff även om fältets id skiljer sig. För fält utan sådana texter jämförs namn med namn och id med id. Motstridiga kopplingar ger ingen automatisk märkning. På ursprungsfältet gäller ditt uttryckliga val. Om Bitwardens redan öppna meny visar gamla förslag, ladda om sidan. **Lämna omärkt** stänger av tilläggets märkning för fältet. **Glöm min regel** tar bort kopplingen där du skapade den. Alla öppna sidor uppdateras.

Matchningen använder exakta etiketter, aria-texter och platshållare. Utan sådan text prövas fältets namn och id. Webbplatsens egna autocomplete-instruktioner har företräde. Ändrade formulär klassas om. Webbkomponenter med interna shadow DOM-fält och fält utan igenkänningstecken kräver ytterligare stöd. Personnummer saknar standardtoken.

Reglerna sparas lokalt i Chrome. Tillägget märker upp fält i HTTP- och HTTPS-dokument, även i ramar. Det har ingen koppling till valvet och gör inga nätanrop.

## Webbläsartest

Kör `python3 tests/browser.py` med Google Chrome och Python-paketet Playwright installerade. Testet laddar tillägget i en tillfällig profil, serverar ett lokalt testformulär via Playwright och provar Chromes adressifyllning med påhittade uppgifter.
