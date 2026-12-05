import {useState} from 'react';
import type {ImageValue, ObjectInputProps, StringInputProps} from 'sanity';

export function resolvePreviewUrl(value: string) {
  try {
    const url = new URL(value, process.env.SANITY_STUDIO_SHOP_URL || 'https://dietetykadlasmyka.pl');
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function Preview({src}: {src: string}) {
  const [failed, setFailed] = useState(false);
  return (
    <figure style={{margin: '16px 0 0'}}>
      <figcaption style={{fontSize: 13, marginBottom: 8}}>Podgląd zdjęcia</figcaption>
      {failed ? (
        <p role="status">Nie udało się wczytać zdjęcia. Sprawdź adres i dostępność pliku na stronie.</p>
      ) : (
        <a href={src} target="_blank" rel="noopener noreferrer" aria-label="Otwórz zdjęcie w pełnym rozmiarze">
          <img src={src} alt="Podgląd wybranego zdjęcia" onError={() => setFailed(true)}
            style={{display: 'block', maxWidth: '100%', maxHeight: 280, objectFit: 'contain', borderRadius: 8}} />
        </a>
      )}
    </figure>
  );
}

export function ImagePathInput(props: StringInputProps) {
  const src = props.value?.trim() ? resolvePreviewUrl(props.value.trim()) : null;
  return <div>{props.renderDefault(props)}{src && <Preview key={src} src={src} />}</div>;
}

export function HeroImageInput(props: ObjectInputProps<ImageValue>) {
  const src = resolvePreviewUrl('/images/o-mnie/DSC7981.jpg');
  return <div>
    {props.renderDefault(props)}
    {!props.value?.asset && src && <>
      <p style={{fontSize: 13}}>Obecnie strona korzysta ze zdjęcia domyślnego. Prześlij plik, aby je zmienić.</p>
      <Preview key={src} src={src} />
    </>}
  </div>;
}
