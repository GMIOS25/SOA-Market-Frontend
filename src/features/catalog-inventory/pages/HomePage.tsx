import { useQuery } from '@tanstack/react-query'
import { ArrowRight, FolderTree, PackageSearch } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiError } from '@/api/errors'
import { ServiceFallbackBanner } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiListPublicCategories, apiSearchProducts, catalogKeys } from '../api'
import { CategoryShowcase } from '../components/CategoryTree'
import { HeroCarousel, type HeroSlide } from '../components/HeroCarousel'
import { ProductCard } from '../components/ProductCard'
import { ProductGrid, ProductGridSkeleton } from '../components/ProductGrid'
import { StorefrontMessage } from '../components/StorefrontState'
import { StorefrontSection } from '../components/StorefrontSection'
import { HOME_SECTION_SIZE } from '../storefront-helpers'

type HomeSort = 'newest' | 'popular'

/**
 * Một khối sản phẩm ở Trang chủ, với query riêng để lỗi chỉ làm giảm cấp khối đó (D5).
 * `onlySold` (khối "Bán chạy"): backend xếp theo số đã bán rồi tới mới nhất, nên chỉ giữ sản phẩm đã bán ra —
 * khi sàn chưa có đơn nào, khối này được ẩn thay vì lặp hệt "Sản phẩm mới nhất".
 */
function HomeProductSection({
  sort,
  title,
  viewAllTo,
  onlySold = false,
}: {
  sort: HomeSort
  title: string
  viewAllTo: string
  onlySold?: boolean
}) {
  const { t } = useTranslation('catalog')
  const query = useQuery({
    queryKey: catalogKeys.search({ sort, page: 1, pageSize: HOME_SECTION_SIZE }),
    queryFn: () => apiSearchProducts({ sort, page: 1, pageSize: HOME_SECTION_SIZE }),
    staleTime: 60_000,
  })
  const items = onlySold ? (query.data?.data ?? []).filter((item) => item.soldCount > 0) : (query.data?.data ?? [])
  const unavailable = query.error instanceof ApiError && query.error.isServiceUnavailable

  if (onlySold && query.isSuccess && items.length === 0) return null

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

/** Thứ tự banner hero; ảnh ở `public/images` (desktop 2224×768, mobile 1080×1080). */
const HERO_SLIDES = [
  { id: 'courier', desktopSrc: '/images/hero-banner-courier.jpg', mobileSrc: '/images/hero/courier-mobile.jpg', href: '/products' },
  { id: 'sale1212', desktopSrc: '/images/hero/1212-gia-sap-san.jpg', mobileSrc: '/images/hero/1212-gia-sap-san-mobile.jpg', href: '/products?sort=popular' },
  { id: 'elevenDays', desktopSrc: '/images/hero/11-ngay-re.jpg', mobileSrc: '/images/hero/11-ngay-re-mobile.jpg', href: '/products?sort=popular' },
  { id: 'legendSale', desktopSrc: '/images/hero/mua-sale-huyen-thoai.jpg', mobileSrc: '/images/hero/mua-sale-huyen-thoai-mobile.jpg', href: '/products?sort=popular' },
  { id: 'momBaby', desktopSrc: '/images/hero/me-be.jpg', mobileSrc: '/images/hero/me-be-mobile.jpg', href: '/products' },
  { id: 'health', desktopSrc: '/images/hero/health-dat-thuoc.jpg', mobileSrc: '/images/hero/health-dat-thuoc-mobile.jpg', href: '/products' },
  { id: 'egift', desktopSrc: '/images/hero/egift.jpg', mobileSrc: '/images/hero/egift-mobile.jpg', href: '/products' },
] as const

/** Trang chủ của cổng người mua: Hero carousel + cây danh mục 2 cấp + "Sản phẩm mới nhất" + "Bán chạy". */
export function HomePage() {
  const { t } = useTranslation('catalog')
  const heroSlides: HeroSlide[] = HERO_SLIDES.map((slide) => ({ ...slide, alt: t(`home.hero.slides.${slide.id}`) }))
  const categoriesQuery = useQuery({
    queryKey: catalogKeys.categories,
    queryFn: apiListPublicCategories,
    staleTime: 5 * 60_000,
  })
  const categories = (categoriesQuery.data ?? []).filter((category) => category.status === 'VISIBLE')

  return (
    <div className="space-y-10 sm:space-y-12">
      <section aria-labelledby="home-hero-title">
        <h1 id="home-hero-title" className="sr-only">
          {`${t('home.brandName')} — ${t('home.srSubtitle')}`}
        </h1>
        <HeroCarousel label={t('home.hero.label')} slides={heroSlides} />
      </section>

      <StorefrontSection title={t('home.categoriesTitle')}>
        {categoriesQuery.isPending ? (
          <div role="status">
            <span className="sr-only">{t('home.categoriesLoading')}</span>
            <div
              aria-hidden="true"
              className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5"
            >
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="soa-surface flex flex-col gap-3 p-3.5 sm:p-4">
                  <Skeleton className="size-12 rounded-xl" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                </div>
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
      <HomeProductSection
        sort="popular"
        title={t('home.popularTitle')}
        viewAllTo="/products?sort=popular"
        onlySold
      />
    </div>
  )
}
