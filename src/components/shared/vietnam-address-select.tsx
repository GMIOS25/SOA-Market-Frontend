import { RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SearchableCombobox, type ComboboxOption } from '@/components/ui/searchable-combobox'
import {
  findMatchedLocation,
  loadVietnamAddresses,
  type VietnamAddressLoader,
  type VietnamProvince,
} from '@/lib/vietnam-addresses'
import { cn } from '@/lib/utils'

export type VietnamAddressValue = {
  province: string
  district: string
  ward: string
}

export type VietnamAddressErrors = {
  province?: string
  district?: string
  ward?: string
}

export type VietnamAddressSelectProps = {
  idPrefix?: string
  value: VietnamAddressValue
  onChange: (next: VietnamAddressValue) => void
  errors?: VietnamAddressErrors
  disabled?: boolean
  labels?: {
    province?: string
    district?: string
    ward?: string
  }
  loader?: VietnamAddressLoader
  className?: string
}

/**
 * Bộ 3 Selectbox phân cấp Tỉnh/Thành phố → Quận/Huyện → Phường/Xã có tìm kiếm nhanh tiếng Việt (REQ-QOL-007).
 * Dùng chung cho modal thêm địa chỉ ở `/checkout` và trang quản lý sổ địa chỉ `/account/addresses`.
 */
export function VietnamAddressSelect({
  idPrefix,
  value,
  onChange,
  errors,
  disabled = false,
  labels,
  loader,
  className,
}: VietnamAddressSelectProps) {
  const { t } = useTranslation()
  const generatedId = useId()
  const prefix = idPrefix ?? generatedId

  const [provinces, setProvinces] = useState<VietnamProvince[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadVietnamAddresses(loader)
      .then((data) => {
        if (cancelled) return
        setProvinces(data)
        setStatus('ready')
      })
      .catch(() => {
        if (cancelled) return
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [loader, attempt])

  const matchedProvince = useMemo(
    () => findMatchedLocation(provinces, value.province),
    [provinces, value.province],
  )
  const districts = useMemo(() => matchedProvince?.districts ?? [], [matchedProvince])

  const matchedDistrict = useMemo(
    () => findMatchedLocation(districts, value.district),
    [districts, value.district],
  )
  const wards = useMemo(() => matchedDistrict?.wards ?? [], [matchedDistrict])

  const matchedWard = useMemo(() => findMatchedLocation(wards, value.ward), [wards, value.ward])

  const provinceOptions = useMemo<ComboboxOption[]>(
    () => provinces.map((p) => ({ value: p.name, label: p.name, searchText: p.searchText })),
    [provinces],
  )
  const districtOptions = useMemo<ComboboxOption[]>(
    () => districts.map((d) => ({ value: d.name, label: d.name, searchText: d.searchText })),
    [districts],
  )
  const wardOptions = useMemo<ComboboxOption[]>(
    () => wards.map((w) => ({ value: w.name, label: w.name, searchText: w.searchText })),
    [wards],
  )

  const provinceLabel = labels?.province ?? t('vietnamAddress.province')
  const districtLabel = labels?.district ?? t('vietnamAddress.district')
  const wardLabel = labels?.ward ?? t('vietnamAddress.ward')

  const provinceId = `${prefix}-province`
  const districtId = `${prefix}-district`
  const wardId = `${prefix}-ward`

  const isLoading = status === 'loading'
  const isReady = status === 'ready'

  function handleRetry() {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }

  function handleProvinceChange(nextProvince: string) {
    if (matchedProvince && matchedProvince.name === nextProvince) {
      if (value.province !== nextProvince) {
        onChange({
          province: nextProvince,
          district: value.district,
          ward: value.ward,
        })
      }
      return
    }
    onChange({ province: nextProvince, district: '', ward: '' })
  }

  function handleDistrictChange(nextDistrict: string) {
    const parentProvince = matchedProvince?.name ?? value.province
    if (matchedDistrict && matchedDistrict.name === nextDistrict) {
      if (value.district !== nextDistrict || value.province !== parentProvince) {
        onChange({
          province: parentProvince,
          district: nextDistrict,
          ward: value.ward,
        })
      }
      return
    }
    onChange({ province: parentProvince, district: nextDistrict, ward: '' })
  }

  function handleWardChange(nextWard: string) {
    onChange({
      province: matchedProvince?.name ?? value.province,
      district: matchedDistrict?.name ?? value.district,
      ward: nextWard,
    })
  }

  return (
    <div className={cn('space-y-3', className)}>
      {status === 'error' && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-status-danger-border bg-status-danger px-3 py-2.5 text-xs text-status-danger-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2 font-medium">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{t('vietnamAddress.loadError')}</span>
          </p>
          <Button type="button" variant="outline" size="sm" onClick={handleRetry} className="shrink-0 bg-card text-foreground">
            <RefreshCw aria-hidden="true" />
            {t('vietnamAddress.retryLoad')}
          </Button>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor={provinceId}>{provinceLabel}</Label>
        <SearchableCombobox
          id={provinceId}
          value={matchedProvince?.name ?? value.province}
          displayValue={matchedProvince?.name ?? value.province}
          options={provinceOptions}
          onValueChange={handleProvinceChange}
          placeholder={isLoading ? t('vietnamAddress.loading') : t('vietnamAddress.provincePlaceholder')}
          searchPlaceholder={t('vietnamAddress.searchPlaceholder')}
          searchAriaLabel={t('vietnamAddress.searchAriaLabel', { label: provinceLabel })}
          clearSearchLabel={t('vietnamAddress.clearSearch')}
          emptyMessage={t('vietnamAddress.emptyResult')}
          disabled={disabled || !isReady}
          loading={isLoading}
          invalid={Boolean(errors?.province)}
          describedBy={errors?.province ? `${provinceId}-err` : undefined}
        />
        {errors?.province && (
          <p id={`${provinceId}-err`} className="text-xs text-status-danger-foreground">
            {errors.province}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor={districtId}>{districtLabel}</Label>
        <SearchableCombobox
          id={districtId}
          value={matchedDistrict?.name ?? value.district}
          displayValue={matchedDistrict?.name ?? (matchedProvince ? value.district : '')}
          options={districtOptions}
          onValueChange={handleDistrictChange}
          placeholder={
            !matchedProvince
              ? t('vietnamAddress.districtDisabledPlaceholder')
              : t('vietnamAddress.districtPlaceholder')
          }
          searchPlaceholder={t('vietnamAddress.searchPlaceholder')}
          searchAriaLabel={t('vietnamAddress.searchAriaLabel', { label: districtLabel })}
          clearSearchLabel={t('vietnamAddress.clearSearch')}
          emptyMessage={t('vietnamAddress.emptyResult')}
          disabled={disabled || !isReady || !matchedProvince}
          invalid={Boolean(errors?.district)}
          describedBy={errors?.district ? `${districtId}-err` : undefined}
        />
        {errors?.district && (
          <p id={`${districtId}-err`} className="text-xs text-status-danger-foreground">
            {errors.district}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor={wardId}>{wardLabel}</Label>
        <SearchableCombobox
          id={wardId}
          value={matchedWard?.name ?? value.ward}
          displayValue={matchedWard?.name ?? (matchedDistrict ? value.ward : '')}
          options={wardOptions}
          onValueChange={handleWardChange}
          placeholder={
            !matchedDistrict
              ? t('vietnamAddress.wardDisabledPlaceholder')
              : t('vietnamAddress.wardPlaceholder')
          }
          searchPlaceholder={t('vietnamAddress.searchPlaceholder')}
          searchAriaLabel={t('vietnamAddress.searchAriaLabel', { label: wardLabel })}
          clearSearchLabel={t('vietnamAddress.clearSearch')}
          emptyMessage={t('vietnamAddress.emptyResult')}
          disabled={disabled || !isReady || !matchedDistrict}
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
