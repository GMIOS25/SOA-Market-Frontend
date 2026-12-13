import { useQuery } from '@tanstack/react-query'
import { ArrowRight, FolderTree, PackageCheck, PackageSearch, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiError } from '@/api/errors'
import { ServiceFallbackBanner } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiListPublicCategories, apiSearchProducts, catalogKeys } from '../api'
import { CategoryShowcase } from '../components/CategoryTree'
import { ProductCard } from '../components/ProductCard'
import { ProductGrid, ProductGridSkeleton } from '../components/ProductGrid'
import { StorefrontMessage } from '../components/StorefrontState'
import { StorefrontSection } from '../components/StorefrontSection'
import { HOME_SECTION_SIZE } from '../storefront-helpers'

type HomeSort = 'newest' | 'popular'

/** Một khối sản phẩm ở Trang chủ, với query riêng để lỗi chỉ làm giảm cấp khối đó (D5). */
function HomeProductSection({ sort, title, viewAllTo }: { sort: HomeSort; title: string; viewAllTo: string }) {
  const { t } = useTranslation('catalog')
  const query = useQuery({
    queryKey: catalogKeys.search({ sort, page: 1, pageSize: HOME_SECTION_SIZE }),
    queryFn: () => apiSearchProducts({ sort, page: 1, pageSize: HOME_SECTION_SIZE }),
    staleTime: 60_000,
  })
  const items = query.data?.data ?? []
  const unavailable = query.error instanceof ApiError && query.error.isServiceUnavailable

  return (
    <StorefrontSection
      title={title}
      action={
        <Button asChild variant="ghost" size="sm" className="group text-primary hover:bg-primary-soft hover:text-primary">
          <Link to={viewAllTo}>
            {t('home.viewAll')}
            <ArrowRight aria-hidden="true" className="soa-arrow size-4" />
          </Link>
        </Button>
      }
    >
      {query.isPending ? (
        <ProductGridSkeleton />
      ) : query.isError ? (
        <ServiceFallbackBanner
          message={unavailable ? t('search.unavailable') : t('home.sectionLoadError')}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : items.length === 0 ? (
        <StorefrontMessage icon={<PackageSearch aria-hidden="true" />} title={t('common.noProducts')} />
      ) : (
        <ProductGrid>
          {items.map((item) => (
            <ProductCard key={item.productId} product={item} />
          ))}
        </ProductGrid>
      )}
    </StorefrontSection>
  )
}

/** Trang chủ của cổng người mua: Hero tách gói đa nhà bán + cây danh mục 2 cấp + "Sản phẩm mới nhất" + "Bán chạy". */
export function HomePage() {
  const { t } = useTranslation('catalog')
  const categoriesQuery = useQuery({
    queryKey: catalogKeys.categories,
    queryFn: apiListPublicCategories,
    staleTime: 5 * 60_000,
  })
  const categories = categoriesQuery.data ?? []

  return (
    <div className="space-y-10 sm:space-y-12">
      <section
        aria-labelledby="home-hero-title"
        className="relative overflow-hidden rounded-lg border border-[#1E40AF]/25 bg-gradient-to-br from-[#1468DA] via-[#176CE2] to-[#1D4ED8] text-white shadow-[var(--shadow-rest)]"
      >
        <h1 id="home-hero-title" className="sr-only">
          {`${t('home.brandName')} — ${t('home.srSubtitle')}`}
        </h1>

        {/* Banner hoàn chỉnh trên tablet & desktop (>= 768px) */}
        <Link
          to="/products"
          aria-label={`${t('home.brandName')} — ${t('home.primaryCta')}`}
          className="group hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none md:block"
        >
          <img
            src="/images/hero-banner-courier.jpg"
            alt={`${t('home.brandName')} — ${t('home.badges.authenticShop')}, ${t('home.badges.fastPackage')}`}
            decoding="async"
            className="block aspect-[16/5] h-auto w-full object-cover"
          />
        </Link>

        {/* Phiên bản responsive dễ đọc cho mobile (< 768px) */}
        <div className="md:hidden">
          <div aria-hidden="true" className="relative h-64 w-full overflow-hidden sm:h-72">
            <img
              src="/images/hero-banner-mobile.jpg"
              alt=""
              decoding="async"
              className="h-full w-full object-cover object-top"
            />
            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1468DA] via-[#1468DA]/65 to-transparent" />
          </div>

          <div className="soa-hero-enter flex flex-col items-center px-5 pt-2 pb-6 text-center">
            <img
              src="/images/wordmark-soa-market.png"
              alt="SOA-Market"
              decoding="async"
              className="h-11 w-auto object-contain drop-shadow-[0_3px_10px_rgba(9,32,86,0.35)]"
            />

            <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <li className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-white">
                <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                <span>{t('home.badges.authenticShop')}</span>
              </li>
              <li className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-white">
                <PackageCheck aria-hidden="true" className="size-4 shrink-0" />
                <span>{t('home.badges.fastPackage')}</span>
              </li>
            </ul>

            <p className="mt-3 max-w-[38ch] text-xs leading-relaxed text-white/95">
              {t('home.subtitle')}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                asChild
                size="cta"
                className="group bg-white font-semibold text-[#1E40AF] shadow-sm hover:bg-blue-50 focus-visible:ring-white"
              >
                <Link to="/products">
                  {t('home.primaryCta')}
                  <ArrowRight aria-hidden="true" className="soa-arrow size-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="cta"
                className="border-white/45 bg-[#0F48A8]/55 text-white hover:bg-[#0F48A8]/80 hover:text-white focus-visible:ring-white"
              >
                <Link to="/products?sort=popular">{t('home.secondaryCta')}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <StorefrontSection title={t('home.categoriesTitle')}>
        {categoriesQuery.isPending ? (
          <div role="status">
            <span className="sr-only">{t('home.categoriesLoading')}</span>
            <div
              aria-hidden="true"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5"
            >
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-32 rounded-lg" />
              ))}
            </div>
          </div>
        ) : categoriesQuery.isError ? (
          <ServiceFallbackBanner
            message={t('home.categoriesLoadError')}
            onRetry={() => void categoriesQuery.refetch()}
            isRetrying={categoriesQuery.isFetching}
          />
        ) : categories.length === 0 ? (
          <StorefrontMessage icon={<FolderTree aria-hidden="true" />} title={t('home.noCategories')} />
        ) : (
          <CategoryShowcase categories={categories} />
        )}
      </StorefrontSection>

      <HomeProductSection sort="newest" title={t('home.newestTitle')} viewAllTo="/products" />
      <HomeProductSection sort="popular" title={t('home.popularTitle')} viewAllTo="/products?sort=popular" />
    </div>
  )
}
