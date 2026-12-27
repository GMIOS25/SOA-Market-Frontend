import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import type { SvcIdn } from '@/api/generated'
import { VietnamAddressSelect, type VietnamAddressValue } from '@/components/shared'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import type { VietnamAddressLoader } from '@/lib/vietnam-addresses'
import { AuthAccountShell } from '../components/AuthAccountShell'
import {
  AuthApiError,
  apiCreateAddress,
  apiDeleteAddress,
  apiListAddresses,
  apiUpdateAddress,
} from '../api'
import { addressSchema, type AddressFormValues } from '../schemas'
import { useAuthSession } from '../session'

type AddressItem = SvcIdn.components['schemas']['AddressDTO']

export type AddressesPageProps = {
  /** Cho phép truyền loader tùy chỉnh (phục vụ kiểm thử luồng tải lỗi / thử tải lại). */
  addressLoader?: VietnamAddressLoader
}

export function AddressesPage({ addressLoader }: AddressesPageProps = {}) {
  const { t } = useTranslation()
  const session = useAuthSession()
  const queryClient = useQueryClient()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AddressItem | null>(null)
  const [bannerError, setBannerError] = useState<string | null>(null)

  const addressesQuery = useQuery({
    queryKey: ['auth', 'addresses'],
    queryFn: apiListAddresses,
    enabled: Boolean(session.accessToken),
  })

  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      receiver: '',
      phone: '',
      line: '',
      ward: '',
      district: '',
      province: '',
      isDefault: false,
    },
  })

  const [provinceValue, districtValue, wardValue] = useWatch({
    control: form.control,
    name: ['province', 'district', 'ward'],
  })

  const openCreateModal = () => {
    setEditing(null)
    setBannerError(null)
    form.reset({
      receiver: session.user?.fullName ?? '',
      phone: session.user?.phone ?? '',
      line: '',
      ward: '',
      district: '',
      province: '',
      isDefault: false,
    })
    setModalOpen(true)
  }

  const openEditModal = (addr: AddressItem) => {
    setEditing(addr)
    setBannerError(null)
    form.reset({
      receiver: addr.receiver,
      phone: addr.phone,
      line: addr.line,
      ward: addr.ward,
      district: addr.district,
      province: addr.province,
      isDefault: addr.isDefault,
    })
    setModalOpen(true)
  }

  const saveMutation = useMutation({
    mutationFn: async (values: AddressFormValues) => {
      if (editing) {
        return apiUpdateAddress(editing.addressId, values)
      }
      return apiCreateAddress(values)
    },
    onMutate: () => {
      setBannerError(null)
    },
    onSuccess: () => {
      setModalOpen(false)
      setEditing(null)
      void queryClient.invalidateQueries({ queryKey: ['auth', 'addresses'] })
    },
    onError: (err) => {
      if (err instanceof AuthApiError) {
        const fieldKeys = new Set<keyof AddressFormValues>([
          'receiver',
          'phone',
          'line',
          'ward',
          'district',
          'province',
          'isDefault',
        ])
        for (const detail of err.parsed.details) {
          if (fieldKeys.has(detail.field as keyof AddressFormValues)) {
            form.setError(detail.field as keyof AddressFormValues, { message: detail.reason })
          }
        }
        setBannerError(err.parsed.message)
        return
      }
      setBannerError('Không thể lưu địa chỉ.')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: apiDeleteAddress,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'addresses'] })
    },
    onError: (err) => {
      setBannerError(err instanceof AuthApiError ? err.parsed.message : 'Không thể xóa địa chỉ.')
    },
  })

  const setDefaultMutation = useMutation({
    mutationFn: (addr: AddressItem) =>
      apiUpdateAddress(addr.addressId, {
        receiver: addr.receiver,
        phone: addr.phone,
        line: addr.line,
        ward: addr.ward,
        district: addr.district,
        province: addr.province,
        isDefault: true,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth', 'addresses'] })
    },
  })

  function handleAddressChange(next: VietnamAddressValue) {
    const currentProvince = form.getValues('province')
    const currentDistrict = form.getValues('district')

    if (next.province !== currentProvince) {
      form.setValue('province', next.province, { shouldDirty: true, shouldValidate: true })
      form.setValue('district', next.district, { shouldDirty: true, shouldValidate: false })
      form.setValue('ward', next.ward, { shouldDirty: true, shouldValidate: false })
      form.clearErrors(['district', 'ward'])
      return
    }

    if (next.district !== currentDistrict) {
      form.setValue('district', next.district, { shouldDirty: true, shouldValidate: true })
      form.setValue('ward', next.ward, { shouldDirty: true, shouldValidate: false })
      form.clearErrors('ward')
      return
    }

    form.setValue('ward', next.ward, { shouldDirty: true, shouldValidate: true })
  }

  const addresses = addressesQuery.data?.data ?? []
  const { errors } = form.formState

  return (
    <AuthAccountShell
      title={t('authProfile.addresses.title')}
      subtitle="Địa chỉ được chụp cố định vào đơn hàng tại thời điểm thanh toán."
    >
      <div className="mb-4 flex justify-end">
        <Button type="button" onClick={openCreateModal}>
          <Plus aria-hidden="true" />
          {t('authProfile.addresses.addBtn')}
        </Button>
      </div>

      {bannerError && !modalOpen && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-sm text-status-danger-foreground"
        >
          {bannerError}
        </p>
      )}

      {addressesQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-36 animate-pulse rounded-lg bg-muted" />
          <div className="h-36 animate-pulse rounded-lg bg-muted" />
        </div>
      ) : addresses.length === 0 ? (
        <div className="soa-surface flex flex-col items-center gap-3 p-10 text-center">
          <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <MapPin className="size-6" />
          </span>
          <h2 className="text-lg font-semibold">{t('authProfile.addresses.emptyTitle')}</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            {t('authProfile.addresses.emptyDesc')}
          </p>
          <Button type="button" onClick={openCreateModal} className="mt-2">
            <Plus aria-hidden="true" />
            {t('authProfile.addresses.addBtn')}
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {addresses.map((addr) => (
            <article
              key={addr.addressId}
              className="soa-surface flex flex-col justify-between p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">{addr.receiver}</p>
                    <p className="font-mono text-xs text-muted-foreground">{addr.phone}</p>
                  </div>
                  {addr.isDefault && (
                    <span className="rounded-full border border-status-success-border bg-status-success px-2.5 py-0.5 text-xs font-medium text-status-success-foreground">
                      Mặc định
                    </span>
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-foreground">
                  {addr.line}, {addr.ward}, {addr.district}, {addr.province}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {!addr.isDefault && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={setDefaultMutation.isPending}
                    onClick={() => setDefaultMutation.mutate(addr)}
                  >
                    Đặt làm mặc định
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEditModal(addr)}
                >
                  <Pencil aria-hidden="true" />
                  Sửa
                </Button>
                <Button
                  type="button"
                  variant="destructive-outline"
                  size="sm"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(addr.addressId)}
                >
                  <Trash2 aria-hidden="true" />
                  Xóa
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onOpenChange={(next) => {
          if (!saveMutation.isPending) {
            setBannerError(null)
            setModalOpen(next)
            if (!next) setEditing(null)
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Cập nhật địa chỉ' : 'Thêm địa chỉ giao hàng mới'}
            </DialogTitle>
            <DialogDescription>
              Chọn Tỉnh/Thành phố, Quận/Huyện, Phường/Xã và địa chỉ chi tiết để giao hàng chính xác.
            </DialogDescription>
          </DialogHeader>

          {bannerError && (
            <p
              role="alert"
              className="rounded-md border border-status-danger-border bg-status-danger px-3 py-2 text-xs text-status-danger-foreground"
            >
              {bannerError}
            </p>
          )}

          <form
            onSubmit={(e) => void form.handleSubmit((values) => saveMutation.mutate(values))(e)}
            className="space-y-3"
            noValidate
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="addr-receiver">Người nhận</Label>
                <input
                  id="addr-receiver"
                  type="text"
                  aria-invalid={Boolean(errors.receiver)}
                  aria-describedby={errors.receiver ? 'addr-receiver-err' : undefined}
                  {...form.register('receiver')}
                  className="soa-input"
                />
                {errors.receiver && (
                  <p id="addr-receiver-err" className="text-xs text-status-danger-foreground">
                    {errors.receiver.message}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-phone">Số điện thoại</Label>
                <input
                  id="addr-phone"
                  type="tel"
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'addr-phone-err' : undefined}
                  {...form.register('phone')}
                  className="soa-input"
                />
                {errors.phone && (
                  <p id="addr-phone-err" className="text-xs text-status-danger-foreground">
                    {errors.phone.message}
                  </p>
                )}
              </div>
            </div>

            <VietnamAddressSelect
              idPrefix="addr"
              value={{
                province: provinceValue ?? '',
                district: districtValue ?? '',
                ward: wardValue ?? '',
              }}
              onChange={handleAddressChange}
              errors={{
                province: errors.province?.message,
                district: errors.district?.message,
                ward: errors.ward?.message,
              }}
              disabled={saveMutation.isPending}
              loader={addressLoader}
            />

            <div className="space-y-1">
              <Label htmlFor="addr-line">Số nhà, tên đường</Label>
              <input
                id="addr-line"
                type="text"
                aria-invalid={Boolean(errors.line)}
                aria-describedby={errors.line ? 'addr-line-err' : undefined}
                {...form.register('line')}
                className="soa-input"
              />
              {errors.line && (
                <p id="addr-line-err" className="text-xs text-status-danger-foreground">
                  {errors.line.message}
                </p>
              )}
            </div>

            <label htmlFor="addr-default" className="flex items-center gap-2 pt-1 text-sm">
              <input
                id="addr-default"
                type="checkbox"
                {...form.register('isDefault')}
                className="size-4 rounded border-input accent-primary"
              />
              <span>Đặt làm địa chỉ giao hàng mặc định</span>
            </label>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={() => {
                  setBannerError(null)
                  setModalOpen(false)
                  setEditing(null)
                }}
              >
                Hủy bỏ
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Đang lưu...' : 'Lưu địa chỉ'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AuthAccountShell>
  )
}
