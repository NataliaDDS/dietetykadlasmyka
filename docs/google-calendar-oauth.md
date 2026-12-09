# Google Calendar OAuth na produkcji

Klient OAuth: Aplikacja internetowa. Produkcyjny URI przekierowania:

https://dietetykadlasmyka.pl/api/google-calendar/callback

Źródła JavaScript pozostaw puste. Zakresy: openid, email,
https://www.googleapis.com/auth/calendar.events oraz
https://www.googleapis.com/auth/calendar.freebusy.
Status publikacji OAuth: W wersji produkcyjnej (tryb Testing ogranicza refresh token do 7 dni).
Publikacja statusu nie oznacza weryfikacji aplikacji przez Google.

## Konfiguracja serwera Node na SEOHOST

```dotenv
SITE_URL=https://dietetykadlasmyka.pl
APP_ENV=production
GOOGLE_OAUTH_STORAGE=mariadb
GOOGLE_OAUTH_ENCRYPTION_KEY=<stały klucz 64 znaki hex>
GOOGLE_OAUTH_CLIENT_ID=<client_id z JSON klienta OAuth>
GOOGLE_OAUTH_CLIENT_SECRET=<client_secret z JSON klienta OAuth>
GOOGLE_OAUTH_OWNER_EMAIL=dietetykadlasmyka@gmail.com
GOOGLE_CALENDAR_ID=dietetykadlasmyka@gmail.com
GOOGLE_OAUTH_SETUP_KEY=<losowy klucz 64 znaki hex>
```

Wygeneruj klucz konfiguracji lokalnie:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Klucz wpisuje tylko administrator w formularzu połączenia. Nie umieszczaj go w URL,
repozytorium ani zmiennych PUBLIC_. JSON klienta OAuth przechowuj poza repozytorium.
Trwały zapis OAuth korzysta z MariaDB wskazanej przez `DATABASE_URL`.
Nie wymaga datasetu `orders`, tokena Sanity ani płatnego planu Sanity.
Harmonogram `bookingSettings` oraz treści strony nadal są czytane z publicznego CMS.

Przed ponownym podłączeniem Google uruchom w środowisku aplikacji Node na hostingu:
`node --env-file-if-exists=.env scripts/setup-google-oauth-db.mjs`.
Skrypt tworzy tylko nową tabelę `google_oauth_records`, bez zmiany tabel sklepu.
Dla baz zarządzanych migracjami Drizzle alternatywą jest `npm run db:migrate`
(migracja `0001_steep_sabretooth.sql`). Nie importuj ponownie migracji bazowej.

Tokeny i próby logowania są szyfrowane AES-256-GCM. Zachowaj stabilny
`GOOGLE_OAUTH_ENCRYPTION_KEY` oraz jego bezpieczną kopię. Jeśli go nie ustawiono,
kod używa istniejącego `SANITY_ORDERS_ENCRYPTION_KEY` jako klucza, bez dostępu do Sanity.
Nie zmieniaj klucza po podłączeniu konta.

Ustaw `GOOGLE_OAUTH_STORAGE=mariadb`, usuń nieużywane `GOOGLE_PRIVATE_KEY`
i `GOOGLE_SERVICE_ACCOUNT_EMAIL`, zrestartuj aplikację i otwórz
`https://dietetykadlasmyka.pl/api/google-calendar/connect`.
Podaj klucz konfiguracji i zaloguj się na konto właściciela, udzielając zgód.
Stary rekord Sanity nie jest automatycznie kopiowany; konieczne jest nowe połączenie.
Po sukcesie sprawdź dostępność terminów i usuń `GOOGLE_OAUTH_SETUP_KEY` z hostingu.

## Wdrożenie i połączenie

### Potwierdzenia rezerwacji e-mail

Po utworzeniu wydarzenia aplikacja wysyła klientowi potwierdzenie przez SMTP
(domyślnie Gmail: `smtp.gmail.com:465`, TLS, nadawca `dietetykadlasmyka@gmail.com`).
W tej konfiguracji wystarczy ustawić na serwerze `SMTP_PASSWORD` na hasło aplikacji Google.
Pozostałe zmienne SMTP nadpisują ustawienia domyślne.
(usługa, data, godzina, strefa czasowa i czas trwania). Na serwerze ustaw
`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM` oraz, jeśli serwer wymaga
logowania, `SMTP_USER` i `SMTP_PASSWORD`. Adres nadawcy powinien odbierać odpowiedzi klientów.
Wysyłka jest wykonywana bezpośrednio, bez automatycznych ponowień.
Awaria SMTP nie anuluje rezerwacji: formularz informuje o zapisanym terminie
i nieudanej wysyłce, a log serwera zawiera identyfikator rezerwacji bez danych klienta.
Przyjęcie wiadomości przez SMTP nie potwierdza jej doręczenia do skrzynki.
Po wdrożeniu sprawdź doręczenie przy kontrolnej rezerwacji na własny adres.

### Połączenie kalendarza

1. Wdróż kod zwykłą procedurą projektu, ustaw zmienne na hostingu i zrestartuj Node.
2. Otwórz https://dietetykadlasmyka.pl/api/google-calendar/connect.
3. Wpisz GOOGLE_OAUTH_SETUP_KEY, kliknij Połącz z Google, zaloguj się jako
   dietetykadlasmyka@gmail.com i zaakceptuj wszystkie zgody.
4. Callback sprawdzi sesję, jednorazowy state, PKCE, konto właściciela, wymagane
   zakresy oraz odczyt zajętości. Dopiero wtedy zapisze zaszyfrowany token.
5. Po sukcesie usuń GOOGLE_OAUTH_SETUP_KEY z hostingu i zrestartuj Node.
   Wyłącza to możliwość nowego łączenia, ale rezerwacje działają dalej.
6. Sprawdź wolne terminy i wykonaj testową rezerwację, potwierdzając wydarzenie
   w Google. Sam odczyt zajętości nie potwierdza zapisu rezerwacji.

Token i sesja są szyfrowane AES-256-GCM w MariaDB. Dwa rekordy operacyjne
mają ID integration.googleCalendar i integration.googleCalendarAttempt.
Sesja ma 10 minut ważności, wiąże się z cookie HttpOnly/Secure/SameSite=Lax i jest
konsumowana atomowo z kontrolą rewizji przed wymianą kodu. Kolejna próba zastępuje
poprzednią. Tokeny nie trafiają do strony. Callback przekierowuje na czysty adres wyniku.
Ustaw logi hostingu tak, aby nie rejestrować query string callbacku (kod OAuth).
Odpowiedzi mają no-store oraz no-referrer. Restart i wdrożenie nie usuwają połączenia.
Awaria bazy lub Google powoduje błąd dostępności zamiast oferowania
potencjalnie zajętych terminów. Nieudane logowanie zachowuje poprzednie połączenie.

## Ponowne połączenie

Po cofnięciu zgody Google lub zmianie klienta/kalendarza ustaw nowy klucz konfiguracji,
zrestartuj Node i przejdź ponownie przez formularz. Wyłącz klucz po sukcesie.
Aby odłączyć integrację, cofnij jej uprawnienia w ustawieniach konta Google.
Spowoduje to przerwę w pobieraniu dostępności i przyjmowaniu rezerwacji.
Nie rotuj klucza szyfrowania bez migracji zapisanych danych.

Opcjonalny skrypt npm run calendar:connect pozostaje narzędziem lokalnym z osobnym
callbackiem 127.0.0.1 i GOOGLE_OAUTH_STORAGE=env. Nie jest częścią procedury produkcyjnej.

Dokumentacja: https://developers.google.com/identity/protocols/oauth2/web-server
oraz https://developers.google.com/identity/protocols/oauth2#expiration.

## Alternatywa: konto usługi Google

OAuth w MariaDB działa bez płatnego planu Sanity. Alternatywnie można użyć
konta usługi Google. Ustaw na serwerze:

```dotenv
GOOGLE_SERVICE_ACCOUNT_EMAIL=<adres konta usługi>
GOOGLE_PRIVATE_KEY=<klucz prywatny konta usługi>
GOOGLE_CALENDAR_ID=<ID kalendarza>
```

Udostępnij wskazany kalendarz adresowi konta usługi z uprawnieniem pozwalającym
na zarządzanie wydarzeniami. Kompletna konfiguracja konta usługi ma pierwszeństwo
przed OAuth w MariaDB. Klucz pozostaje wyłącznie w zmiennych serwerowych i nie może
mieć prefiksu `PUBLIC_`.
