import { getSanityClient } from './sanity';
import { isDemo } from './server/env';
import { storefrontStock } from './server/storefront-stock';
import { demoProducts, demoPosts } from '../data/demo';
import { privacyPolicy } from '../data/privacy-policy';
import { termsOfService } from '../data/terms-of-service';
import { externalProductLinks } from './external-products';
import type { Product, HomeContent, SiteSettings, Post, Block } from './types';
const projection = `_id,name,"slug":slug.current,sku,description,content,shortDescription,"image":images[0].asset->url + "?auto=format&w=900&fit=max", "images":images[].asset->url,price,compareAtPrice,productType,"category":category->name,featured,active,stock,weight,"digitalFileUrl":digitalFile.asset->url,taxRate,seoTitle,seoDescription,demo`;
const externalProductSlugs = Object.keys(externalProductLinks);
export async function products(fresh = false): Promise<Product[]> {
  if (isDemo()) return demoProducts;
  const catalog = await getSanityClient(fresh).fetch<Product[]>(
    `*[_type=="product" && active==true && (productType=="digital" || (productType=="physical" && slug.current in $externalProductSlugs))] | order(featured desc,name asc){${projection}}`,
    { externalProductSlugs },
  );
  return fresh ? catalog : storefrontStock(catalog);
}
export async function product(slug: string) {
  return (await products()).find((p) => p.slug === slug);
}
export async function homepage(preview = false, perspective: 'drafts' | 'published' = 'drafts'): Promise<HomeContent> {
  if (isDemo() && !preview) return {};
  return (
    (await getSanityClient(true).withConfig({
      perspective: preview ? perspective : 'published',
      stega: {
        enabled: preview,
        studioUrl: 'https://dietetyka-dla-smyka.sanity.studio',
        filter: (context) => {
          const field = String(context.sourcePath.at(-1));
          if (['key', 'imagePath', 'path', 'breadHref', 'instagramHref', 'linkHref', 'privacyHref', 'primaryHref', 'secondaryHref'].includes(field)) return false;
          return context.filterDefault(context);
        },
      },
    }).fetch(
      `*[_type=="homepage"] | order((_id == "homepage") desc)[0]{...,"heroImage":heroImage.asset->url+"?auto=format&w=1200",sections[]{...,"image":image.asset->url+"?auto=format&w=1000",photos[]{...,"image":image.asset->url+"?auto=format&w=1200"}},featuredProducts[]->{${projection}}}`,
    )) || {}
  );
}
export async function settings(): Promise<SiteSettings> {
  if (isDemo()) return { phone: '+48 664 051 357' };
  return {
    ...((await getSanityClient().fetch(
      '*[_type=="siteSettings"][0]{...,"logo":logo.asset->url}',
    )) || {}),
    phone: '+48 664 051 357',
  };
}
export async function posts(): Promise<Post[]> {
  if (isDemo()) return demoPosts;
  return getSanityClient().fetch(
    '*[_type=="blogPost" && publishedAt<=now()] | order(publishedAt desc){...,"slug":slug.current,"image":coverImage.asset->url+"?auto=format&w=1000","imageAlt":coalesce(coverImage.alt,title),"seoTitle":seo.title,"seoDescription":seo.description}',
  );
}
export async function contentPage(
  slug: string,
): Promise<{ title: string; content: Block[] } | null> {
  if (isDemo()) {
    if (slug === 'polityka-prywatnosci') return privacyPolicy;
    if (slug === 'regulamin') return termsOfService;
    return null;
  }
  const page = await getSanityClient().fetch<{ title: string; content: Block[] } | null>(
    '*[_type=="page" && slug.current==$slug][0]',
    { slug },
  );
  if (page?.content?.length) {
    return {
      ...page,
      content: page.content.map((block) => ({
        ...block,
        children: block.children?.map((child) => ({
          ...child,
          text: child.text.replaceAll(
            'kontakt@dietetykadlasmyka.pl',
            'dietetykadlasmyka@gmail.com',
          ),
        })),
      })),
    };
  }
  if (slug === 'polityka-prywatnosci') return privacyPolicy;
  if (slug === 'regulamin') return termsOfService;
  return null;
}
