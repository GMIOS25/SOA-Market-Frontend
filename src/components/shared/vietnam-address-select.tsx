import { useQuery } from '@tanstack/react-query'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SearchableCombobox, type ComboboxOption } from '@/components/ui/searchable-combobox'
import {
  apiListProvinces,
  apiListWardsByProvince,
  findMatchedLocation,
  type ProvincesLoader,
  type WardsLoader,
} from '@/lib/vietnam-addresses'
import { cn } from '@/lib/utils'

export type VietnamAddressValue = {
  province: string
  district?: string
  ward: string
}

export type VietnamAddressErrors = {
  province?: string
  ward?: string
}

export type VietnamAddressSelectProps = {
  idPrefix?: string
  value: VietnamAddressValue
  onChange: (next: { province: string; district: string; ward: string }) => void
  errors?: VietnamAddressErrors
  disabled?: boolean
  labels?: {
    province?: string
    ward?: string
  }
  provincesLoader?: ProvincesLoader
  wardsLoader?: WardsLoader
  className?: string
}

/**
 * Bộ 2 Selectbox phân cấp Tỉnh/Thành phố → Phường/Xã theo mô hình hành chính 2 cấp (34 Tỉnh/TP, 3.320 Phường/Xã).
 * Dữ liệu được nạp trực tiếp từ API backend (`GET /v1/locations/provinces`, `GET /v1/locations/provinces/{code}/wards`).
 */
export function VietnamAddressSelect({
  idPrefix,
  value,
  onChange,
  errors,
  disabled = false,
  labels,
  provincesLoader,
  wardsLoader,
  className,
}: VietnamAddressSelectProps) {
  const { t } = useTranslation()
  const generatedId = useId()
  const prefix = idPrefix ?? generatedId

  const provincesQuery = useQuery({
    queryKey: ['locations', 'provinces'],
    queryFn: () => (provincesLoader ? provincesLoader() : apiListProvinces()),
    staleTime: Infinity,
    retry: false,
  })

  const provinces = useMemo(() => provincesQuery.data ?? [], [provincesQuery.data])

  const matchedProvince = useMemo(
    () => findMatchedLocation(provinces, value.province),
    [provinces, value.province],
  )

  const wardsQuery = useQuery({
    queryKey: ['locations', 'wards', matchedProvince?.code ?? ''],
    queryFn: () =>
      wardsLoader
        ? wardsLoader(matchedProvince!.code)
        : apiListWardsByProvince(matchedProvince!.code),
    enabled: Boolean(matchedProvince?.code),
    staleTime: Infinity,
    retry: false,
  })

  const wards = useMemo(() => wardsQuery.data ?? [], [wardsQuery.data])

  const matchedWard = useMemo(() => findMatchedLocation(wards, value.ward), [wards, value.ward])

  const provinceOptions = useMemo<ComboboxOption[]>(
    () => provinces.map((p) => ({ value: p.fullName, label: p.fullName, searchText: p.searchText })),
    [provinces],
  )
  const wardOptions = useMemo<ComboboxOption[]>(
    () => wards.map((w) => ({ value: w.fullName, label: w.fullName, searchText: w.searchText })),
    [wards],
  )

  const provinceLabel = labels?.province ?? t('vietnamAddress.province')
  const wardLabel = labels?.ward ?? t('vietnamAddress.ward')

  const provinceId = `${prefix}-province`
  const wardId = `${prefix}-ward`

  const provincesLoading = provincesQuery.isLoading
  const provincesReady = provincesQuery.isSuccess
  const wardsLoading = Boolean(matchedProvince) && wardsQuery.isLoading
  const wardsReady = Boolean(matchedProvince) && wardsQuery.isSuccess

  function handleProvinceChange(nextProvince: string) {
    if (matchedProvince && matchedProvince.fullName === nextProvince) {
      if (value.province !== nextProvince) {
        onChange({
          province: nextProvince,
          district: value.district ?? '',
          ward: value.ward,
        })
      }
      return
    }
    onChange({ province: nextProvince, district: '', ward: '' })
  }

  function handleWardChange(nextWard: string) {
    onChange({
      province: matchedProvince?.fullName ?? value.province,
      district: '',
      ward: nextWard,
    })
  }

  return (
    <div className={cn('space-y-3', className)}>
      {provincesQuery.isError && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-status-danger-border bg-status-danger px-3 py-2.5 text-xs text-status-danger-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2 font-medium">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t('vietnamAddress.loadError')}</span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void provincesQuery.refetch()}
            className="shrink-0 bg-card text-foreground"
          >
            <RefreshCw aria-hidden="true" />
            {t('vietnamAddress.retryLoad')}
          </Button>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor={provinceId}>{provinceLabel}</Label>
        <SearchableCombobox
          id={provinceId}
          value={matchedProvince?.fullName ?? value.province}
          displayValue={matchedProvince?.fullName ?? value.province}
          options={provinceOptions}
          onValueChange={handleProvinceChange}
          placeholder={
            provincesLoading
              ? t('vietnamAddress.loadingProvinces')
              : t('vietnamAddress.provincePlaceholder')
          }
          searchPlaceholder={t('vietnamAddress.searchPlaceholder')}
          searchAriaLabel={t('vietnamAddress.searchAriaLabel', { label: provinceLabel })}
          clearSearchLabel={t('vietnamAddress.clearSearch')}
          emptyMessage={t('vietnamAddress.emptyResult')}
          disabled={disabled || !provincesReady}
          loading={provincesLoading}
          invalid={Boolean(errors?.province)}
          describedBy={errors?.province ? `${provinceId}-err` : undefined}
        />
        {errors?.province && (
          <p id={`${provinceId}-err`} className="text-xs text-status-danger-foreground">
            {errors.province}
          </p>
        )}
      </div>

      {wardsQuery.isError && matchedProvince && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-status-danger-border bg-status-danger px-3 py-2.5 text-xs text-status-danger-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2 font-medium">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t('vietnamAddress.loadWardsError')}</span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void wardsQuery.refetch()}
            className="shrink-0 bg-card text-foreground"
          >
            <RefreshCw aria-hidden="true" />
            {t('vietnamAddress.retryLoad')}
          </Button>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor={wardId}>{wardLabel}</Label>
        <SearchableCombobox
          id={wardId}
          value={matchedWard?.fullName ?? value.ward}
          displayValue={matchedWard?.fullName ?? (matchedProvince ? value.ward : '')}
          options={wardOptions}
          onValueChange={handleWardChange}
          placeholder={
            !matchedProvince
              ? t('vietnamAddress.wardDisabledPlaceholder')
              : wardsLoading
                ? t('vietnamAddress.loadingWards')
                : t('vietnamAddress.wardPlaceholder')
          }
          searchPlaceholder={t('vietnamAddress.searchPlaceholder')}
          searchAriaLabel={t('vietnamAddress.searchAriaLabel', { label: wardLabel })}
          clearSearchLabel={t('vietnamAddress.clearSearch')}
          emptyMessage={t('vietnamAddress.emptyResult')}
          disabled={disabled || !wardsReady}
          loading={wardsLoading}
          invalid={Boolean(errors?.ward)}
          describedBy={errors?.ward ? `${wardId}-err` : undefined}
        />
        {errors?.ward && (
          <p id={`${wardId}-err`} className="text-xs text-status-danger-foreground">
            {errors.ward}
          </p>
        )}
      </div>
    </div>
  )
}
