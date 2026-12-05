# Podgląd strony głównej w Sanity

Studio: https://dietetyka-dla-smyka.sanity.studio/ → **Podgląd strony**.
Zakres podglądu to `/`. Inne podstrony korzystają wyłącznie z opublikowanej treści.

## Konfiguracja

- Na serwerze strony ustaw `SANITY_READ_TOKEN` na token Sanity z rolą Viewer dla projektu `fip0o8g2`, dataset `production`.
- Token pozostaje na serwerze; nie dodawaj prefiksu `PUBLIC_` ani `SANITY_STUDIO_`.
- Po zmianie zmiennych zrestartuj aplikację Node na hostingu.
- Studio domyślnie otwiera `https://dietetykadlasmyka.pl/`. Do pracy lokalnej można ustawić `SANITY_STUDIO_PREVIEW_URL=http://localhost:4321` przed uruchomieniem lokalnego Studio.

Presentation uwierzytelnia wejście przez `/api/draft-mode/enable`. Podpisana sesja wygasa po godzinie. Podgląd ma `private, no-store` oraz `noindex`; iframe jest dozwolony tylko z domeny Studio i lokalnego Studio. Tryb publiczny nie udostępnia szkiców.

Kliknięcie tekstu lub zdjęcia przechodzi do pola w dokumencie. Zmiany w Studio odświeżają stronę z serwera. Dostępne są perspektywy szkicu i treści opublikowanej. Przycisk „Zakończ podgląd” usuwa sesję. Podgląd nie publikuje dokumentu.

## Weryfikacja

```powershell
npx vitest run tests/homepage-preview.test.ts
npm run check
npm run build
cd studio
npx sanity exec ../scripts/verify-homepage-preview.ts --with-user-token
```

Ostatni test korzysta z istniejącego logowania CLI wyłącznie w pamięci tymczasowego lokalnego serwera. Nie zapisuje tokenu ani nie zmienia treści dokumentów. Testuje odczyt rzeczywistego szkicu, oznaczenia edytowalnych elementów, odrzucanie niepoprawnego dostępu, nagłówki, zakres strony głównej i wyjście z podglądu. Pełne połączenie z panelem i odświeżanie po edycji trzeba dodatkowo sprawdzić w zalogowanym Studio.
