# Płatności za konsultacje

Płatne warianty kalendarza korzystają z obecnej integracji TPay i osobnych tabel MariaDB. Ceny są liczone na serwerze z `src/data/booking-services.ts`, w groszach. Pakiety są opłacane w całości; rezerwacja obejmuje pierwsze spotkanie. Bezpłatna rozmowa nie tworzy transakcji TPay.

## Wdrożenie

1. Wdróż kod razem z `dist/jobs/worker.mjs`, skryptem przygotowania bazy i migracją `0002_real_trauma.sql` (skrypt budujący paczkę SEOHOST je dołącza).
2. Na dotychczasowej, ręcznie importowanej bazie uruchom w aktywowanym środowisku Node:
   `node --env-file-if-exists=.env scripts/setup-booking-payments-db.mjs`.
   Tworzy wyłącznie `booking_payments` oraz `booking_payment_locks`. Nie zmienia zamówień ani tabel OAuth.
   Alternatywnie użyj `npm run db:migrate`, wyłącznie gdy historia migracji Drizzle jest już zgodna z bazą. Nie uruchamiaj obu sposobów dla tej samej migracji.
3. Zachowaj istniejące `DATABASE_URL`, Google OAuth i SMTP. Wymagane są `SALES_ENABLED=true`, `PAYMENT_PROVIDER=tpay`, `TPAY_ENVIRONMENT`, `TPAY_CLIENT_ID`, `TPAY_CLIENT_SECRET`, `TPAY_MERCHANT_ID`, `TPAY_SECURITY_CODE` zgodne z panelem TPay i prawidłowy HTTPS `SITE_URL`.
4. Uruchom worker stale (`npm run worker:start`) lub przez cron co minutę: `node --env-file-if-exists=.env dist/jobs/worker.mjs --once`. Proces musi mieć te same zmienne środowiskowe co aplikacja; aktywacja Node nie gwarantuje zmiennych panelu w cron.
5. Ustaw `BOOKING_PAYMENTS_ENABLED=true` zarówno dla aplikacji, jak i workera. Zrestartuj aplikację. Bez tej flagi płatne rezerwacje są niedostępne, a bezpłatna rozmowa zachowuje dotychczasowy przepływ.
6. Zweryfikuj pełny przepływ w sandboxie: płatność, podpisany webhook `/api/tpay/notify`, stronę `/rezerwacja/status`, wpis Google i e-mail. Następnie zweryfikuj konfigurację produkcyjną. Kod nie został automatycznie wdrożony i nie wykonuje testowej płatności rzeczywistymi środkami.

## Stany i obsługa wyjątków

- Termin jest blokowany w bazie na 20 minut. Wszystkie rezerwacje (także bezpłatne po włączeniu flagi) korzystają ze wspólnej blokady transakcyjnej, która chroni również nakładające się godziny i bufor.
- Sam powrót z TPay nie oznacza zapłaty. Webhook sprawdza istniejącą w projekcie weryfikację JWS, sumę kontrolną, sprzedawcę, środowisko, kwotę i powiązanie transakcji.
- Stan `paid` jest trwałą kolejką zapisu do Google. Worker ponawia zapis. Stały identyfikator wydarzenia pozwala odzyskać wynik po timeoutach bez tworzenia drugiej wizyty. E-mail trafia do trwałej kolejki dopiero po zapisie do Google.
- Po uruchomieniu płatności pozostaw `BOOKING_PAYMENTS_ENABLED=true`, dopóki istnieją rezerwacje w toku. Do wstrzymania nowych płatności służy `SALES_ENABLED=false` (dotyczy również sklepu); nie wyłączaj obsługi istniejących blokad i kolejki.
- Niepewnego POST tworzącego transakcję nie ponawiamy. Stan `registration_unknown` można potwierdzić podpisanym webhookiem; w razie braku płatności wymaga weryfikacji w panelu TPay.
- Po 20 minutach nieopłacony termin zostaje automatycznie zwolniony przy odczycie dostępności. To nie anuluje transakcji u operatora. Spóźniona płatność trafia do `review`, bez automatycznego zajęcia terminu.
- Niezgodna wpłata, spóźniona płatność lub konflikt w zewnętrznym kalendarzu powodują wiadomość do klienta oraz na `GOOGLE_OAUTH_OWNER_EMAIL`. Należy uzgodnić nowy termin lub wykonać zwrot w panelu TPay. Zwrot nie jest automatyczny.
- Potwierdzenie zwrotu zmienia stan na `refunded`. Istniejące wydarzenie Google pozostaje do ręcznej decyzji dietetyka; nie usuwamy spotkania automatycznie.
- Płatności wizyt są w `booking_payments`, nie na liście zamówień e-booków. Status klienta jest dostępny wyłącznie z losowym tokenem; w bazie przechowywany jest jego hash. Dane osobowe nie trafiają do opisu transakcji ani jej publicznego numeru.
- Zewnętrzny zapis bezpośrednio w Google może wejść w konflikt z blokadą w bazie. Przed finalizacją sprawdzamy Google ponownie; dostęp bezpośredni do kalendarza nie podlega blokadzie aplikacji.

Przed włączeniem płatności treść regulaminu publikowana w CMS powinna obejmować konsultacje, pakiety i zasady odwołania wizyty. Ten zakres treści nie został zmieniony przez integrację techniczną.

## Weryfikacja lokalna

Testy transakcyjne korzystają z PGlite i odpowiednika schematu PostgreSQL. Nie zastępują próby na MariaDB/InnoDB ani rzeczywistego testu operatora. Testy TPay weryfikują podpis kryptograficzny i odrzucanie niepoprawnych danych. Testy przeglądarkowe używają atrap odpowiedzi i nie tworzą wizyt ani płatności produkcyjnych.
