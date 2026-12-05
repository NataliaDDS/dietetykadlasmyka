# Newsletter — MailerLite

Formularz `newsletter-form` wysyła imię, e-mail i zgodę do `POST /api/newsletter`.
Backend sprawdza dane, źródło żądania i limit prób, a następnie zapisuje kontakt
przez API MailerLite w grupie wskazanej w konfiguracji.

Ustaw w środowisku aplikacji Node na hostingu (lokalnie w `.env`):

```dotenv
NEWSLETTER_ENABLED=true
MAILERLITE_API_KEY=
MAILERLITE_GROUP_ID=
```

Wpisz rzeczywisty token API i liczbowe ID istniejącej grupy. Nie używaj prefiksu
`PUBLIC_` i nie zapisuj sekretów w repozytorium. Po wdrożeniu kodu i zmianie
konfiguracji uruchom ponownie aplikację Node.

W MailerLite włącz Account settings → Subscribe settings → Double opt-in for API
and integrations oraz przygotuj wiadomość potwierdzającą. To ustawienie konta
decyduje o wysłaniu potwierdzenia. Backend nie wymusza aktywacji ani ponownego
zapisu wypisanych kontaktów. Formularz pokazuje komunikat zgodny ze statusem
zwróconym przez API.

Nowe zapisy nie trafiają do lokalnej tabeli newslettera ani kolejki SMTP.
Dotychczasowe dane i stare linki potwierdzenia/rezygnacji pozostają bez zmian;
integracja nie migruje wcześniejszych odbiorców do MailerLite.

Po wdrożeniu zapisz własny adres przez formularz, sprawdź wiadomość potwierdzającą,
potwierdź zapis i sprawdź grupę oraz status kontaktu w MailerLite. Testy lokalne
korzystają z atrap API i nie wysyłają wiadomości.

Dokumentacja API: https://developers.mailerlite.com/api/subscribers
