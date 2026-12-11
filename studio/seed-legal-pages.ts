import {getCliClient} from 'sanity/cli'
import {privacyPolicy} from '../src/data/privacy-policy'
import {termsOfService} from '../src/data/terms-of-service'

const client = getCliClient({apiVersion: '2026-12-11'})

const pages = [
  {slug: 'regulamin', title: 'Regulamin', content: termsOfService.content},
  {
    slug: 'platnosci',
    title: 'Płatności',
    content: textBlocks([
      ['h2', 'Płatności online Tpay'],
      ['normal', 'Za e-booki możesz zapłacić online przez Tpay. Po zatwierdzeniu zamówienia przejdziesz do bezpiecznego panelu operatora.'],
      ['normal', 'Wybór dostępnej metody płatności następuje na stronie operatora. Przed przekierowaniem zobaczysz pełną kwotę zamówienia w złotych polskich, wraz z podatkami.'],
      ['normal', 'Operatorem systemu Tpay jest Krajowy Integrator Płatności S.A., plac Andersa 3, 17. piętro, 61-894 Poznań, KRS 0000412357, NIP 7773061579.'],
      ['h2', 'Potwierdzenie i pomoc'],
      ['normal', 'Samo złożenie zamówienia lub powrót ze strony operatora nie oznacza potwierdzenia zapłaty. Informację o przyjęciu płatności otrzymasz e-mailem po jej potwierdzeniu przez operatora.'],
      ['normal', 'Jeśli pieniądze zostały pobrane, a status się nie zmienił, nie opłacaj zamówienia ponownie. Skontaktuj się z nami i podaj numer zamówienia.'],
    ]),
  },
  {
    slug: 'dostawa-i-zwroty',
    title: 'Dostawa i zwroty',
    content: textBlocks([
      ['h2', 'E-booki'],
      ['normal', 'Dostarczenie pliku nie wiąże się z kosztem przesyłki. Po potwierdzeniu płatności wysyłamy e-mail z linkiem do pobrania. Link jest ważny przez 72 godziny; w razie wygaśnięcia skontaktuj się z nami po nowy.'],
      ['normal', 'Przed zakupem sprawdź opis produktu, format pliku i wymagania techniczne. Natychmiastowe dostarczenie treści cyfrowej wymaga wyraźnej zgody oraz przyjęcia do wiadomości utraty prawa odstąpienia po spełnieniu świadczenia.'],
      ['h2', 'Odstąpienie od umowy'],
      ['normal', 'Przy zakupie na odległość konsument co do zasady może odstąpić od umowy w ciągu 14 dni, bez podawania przyczyny. Wyjątki wynikają z obowiązujących przepisów, w tym warunków dostarczenia treści cyfrowych.'],
      ['normal', 'Oświadczenie możesz wysłać e-mailem. Wskaż dane umożliwiające identyfikację zamówienia i poinformuj o odstąpieniu.'],
      ['h2', 'Reklamacje'],
      ['normal', 'Jeżeli plik nie działa lub wystąpił problem z zamówieniem, skontaktuj się z nami. Opisz problem i podaj numer zamówienia, jeśli go posiadasz.'],
    ]),
  },
  {slug: 'polityka-prywatnosci', title: 'Polityka prywatności', content: privacyPolicy.content},
]

function textBlocks(items: Array<['normal' | 'h2', string]>) {
  return items.map(([style, text], index) => ({
    _key: `legal-${index}`,
    _type: 'block',
    style,
    children: [{_key: `span-${index}`, _type: 'span', text, marks: []}],
    markDefs: [],
  }))
}

function normalizeBlocks(blocks: Array<Record<string, any>>) {
  return blocks.map((block, index) => ({
    ...block,
    _key: block._key || `legal-${index}`,
    children: (block.children || []).map((child: Record<string, any>, childIndex: number) => ({
      ...child,
      _key: child._key || `span-${index}-${childIndex}`,
      _type: 'span',
      marks: child.marks || [],
    })),
    markDefs: block.markDefs || [],
  }))
}

for (const page of pages) {
  const existingId = await client.fetch<string | null>(
    '*[_type == "page" && slug.current == $slug][0]._id',
    {slug: page.slug},
  )

  if (existingId) {
    const hasContent = await client.fetch<boolean>(
      'count(*[_id == $id][0].content) > 0',
      {id: existingId},
    )
    if (!hasContent) {
      await client.patch(existingId).set({content: normalizeBlocks(page.content)}).commit()
      console.log(`Uzupełniono treść: ${page.title} (${existingId})`)
    } else {
      console.log(`Pominięto istniejącą treść: ${page.title} (${existingId})`)
    }
    continue
  }

  const created = await client.create({
    _id: `page-${page.slug}`,
    _type: 'page',
    title: page.title,
    slug: {_type: 'slug', current: page.slug},
    content: normalizeBlocks(page.content),
  })
  console.log(`Utworzono: ${page.title} (${created._id})`)
}
