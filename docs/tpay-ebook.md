# Tpay dla e-booków

Integracja dotyczy koszyków zawierających wyłącznie e-booki i magazynu zamówień
`SHOP_STORAGE=sanity`. Pobranie dla produktów fizycznych pozostaje niezależne.

## Konfiguracja SEOHOST

- `SALES_ENABLED=true`, `PAYMENT_PROVIDER=tpay`, `TPAY_ENVIRONMENT=production`.
- `TPAY_CLIENT_ID` i `TPAY_CLIENT_SECRET`: dane Open API, wyłącznie na serwerze.
- `TPAY_MERCHANT_ID`: numer sprzedawcy z panelu Tpay.
- `TPAY_SECURITY_CODE`: kod z Powiadomienia → Bezpieczeństwo; pusty wyłącznie
  gdy nie ustawiono go również w Tpay. To nie jest Client Secret.
- `SITE_URL=https://dietetykadlasmyka.pl`, prywatny zbiór zamówień, stały klucz
  szyfrowania oraz działające `SMTP_*`.

W panelu Tpay ustaw URL powiadomień na
`https://dietetykadlasmyka.pl/api/tpay/notify` i zezwól na jego nadpisywanie.
Po zmianie zmiennych zrestartuj aplikację Node.js. Test autoryzacji:
`cd studio` i `npx sanity exec ../scripts/check-tpay.ts --with-user-token`.
Test nie tworzy transakcji i nie potwierdza jeszcze całego procesu zakupu.

## Przebieg i odporność

Kwota i plik pochodzą z katalogu na serwerze. Zamówienie jest zapisane przed
jednorazowym POST do Tpay. Ponowienie tego samego checkoutu zwraca istniejącą
płatność. Timeout nie powoduje kolejnego POST: `registration_unknown` wymaga
sprawdzenia w panelu operatora przed jakąkolwiek ponowną rejestracją.

Webhook weryfikuje JWS RS256, certyfikat podpisany przez CA Tpay, checksum MD5,
sprzedawcę, środowisko, tytuł transakcji, identyfikator zamówienia i kwoty.
Zmiana statusu, granty do plików i e-mail trafiają do jednej transakcji Sanity
z kontrolą rewizji. Duplikaty nie tworzą nowych uprawnień. Niedopłata, nadpłata
lub zapłata po anulowaniu trafiają do `payment_review`. Pełny zwrot wyłącza
uprawnienia; późniejsze powtórzenie powiadomienia o zapłacie ich nie przywraca.

Linki są dostępne przez 72 godziny po potwierdzeniu płatności, na stronie
zamówienia i w wiadomości. W zamówieniu utrwalany jest zaakceptowany regulamin
i zgoda; ich kopia jest dołączona do e-maila. Obecny magazyn plików to Sanity CDN.
Link aplikacji jest chroniony tokenem, ale pobrany adres CDN nie jest DRM i może
zostać przekazany dalej — jest to właściwość dotychczasowego magazynu plików.

Webhook uruchamia wysyłkę zapisanej kolejki. Na SEOHOST należy również utrzymać
proces `npm run worker:start` lub cron uruchamiający raz na minutę
`node --env-file-if-exists=.env dist/jobs/worker.mjs --once` w katalogu aplikacji,
z tymi samymi zmiennymi środowiskowymi. To zapewnia ponowienia po awarii SMTP.

## Weryfikacja

Testy lokalne obejmują rzeczywiste podpisy RSA z syntetycznym łańcuchem
certyfikatów, podmienione dane/podpisy, niedopłatę, duplikaty, timeout POST,
zwrot oraz zapłatę po anulowaniu. Pełny odbiór produkcyjny wymaga rzeczywistej
płatności, potwierdzenia webhooka, dostarczenia e-maila i pobrania PDF.

Źródła: [pierwsza transakcja](https://docs-api.tpay.com/en/first-steps/first-transaction/),
[webhooki](https://docs-api.tpay.com/en/webhooks/),
[referencja API i certyfikaty sandbox](https://api.tpay.com/).
