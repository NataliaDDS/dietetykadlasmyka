# Ustawienia kalendarza w Sanity

W Studio otwórz **Kalendarz rezerwacji**. Po edycji kliknij **Publish**.
Strona i API pobierają opublikowany dokument `bookingSettings` bez CDN.
Zmiany w szkicu nie wpływają na dostępność. Otwarta wcześniej strona może wymagać
odświeżenia, aby odświeżyć opis i zaznaczone dni; zapis rezerwacji zawsze ponownie
sprawdza aktualne ustawienia oraz zajętość w Google.

- Minimalne wyprzedzenie: godziny od chwili rezerwowania do początku wizyty.
- Przerwa: odstęp od zajętych wydarzeń Google; wpływa też na odstęp między slotami.
- Horyzont: ile dni naprzód można wybrać termin.
- Długości rozmów: osobno konsultacja i bezpłatna rozmowa wstępna.
- Przedziały: dni tygodnia i godziny w Europe/Warsaw; kilka przedziałów danego dnia
  pozwala zostawić np. przerwę obiadową. Pusta lista oznacza brak dostępności.

Slot musi mieścić się w całości w przedziale. Zajęte terminy w Kalendarzu Google
są wykluczane automatycznie. Harmonogram spotkań Google nie jest źródłem tych
ustawień. Wygląd formularza strony pozostaje własny, bez osadzania Google.

Jeżeli dokument nie istnieje, używana jest dotychczasowa konfiguracja `BOOKING_*`.
Błąd pobrania lub nieprawidłowy dokument nie pozwala rezerwować według zastępczych
godzin. Inicjalizacja dokumentu bez nadpisywania istniejących danych:

```powershell
cd studio
npx sanity exec ../scripts/init-booking-settings.ts --with-user-token
```

Wdrożenie Studio udostępnia edytor. Osobne wdrożenie aplikacji Astro na hosting
jest konieczne, aby publiczny formularz korzystał z ustawień Sanity.
