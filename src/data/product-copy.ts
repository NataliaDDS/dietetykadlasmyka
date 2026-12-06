import type { Product } from '../lib/types';

export const breadNote = 'Powstaje w rodzinnym cateringu mojej mamy, gdzie osobiście dbam o jego wypiek i skład. Pełny wykaz składników, alergenów oraz warunki dostawy znajdziesz bezpośrednio na stronie sklepu.';

export const isMothersGuide = (product: Product) =>
  product.productType === 'digital' && (
    product.slug === 'ebook' || /rozszerzani[ae][ -]diety/i.test(`${product.name} ${product.slug}`)
  );
