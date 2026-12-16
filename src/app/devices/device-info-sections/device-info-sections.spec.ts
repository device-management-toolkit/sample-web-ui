/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { describe, expect, it } from 'vitest'
import { Device, DeviceInfo } from '../../../models/models'
import {
  buildDeviceInfoSections,
  deviceControlMode,
  discoveredProductType,
  productTypeHint
} from './device-info-sections'

describe('device info sections', () => {
  const device = (info: Partial<DeviceInfo>): Device =>
    ({ guid: 'g', hostname: 'h', deviceInfo: info as DeviceInfo }) as Device

  it('treats a null control mode like a missing one', () => {
    expect(deviceControlMode(device({ currentMode: null as unknown as string }))).toBe('unknown')
    expect(deviceControlMode(device({}))).toBe('unknown')
  })

  it('leaves out null UPID fields instead of showing "null"', () => {
    const sections = buildDeviceInfoSections(device({ fwVersion: '18.1.18', upid: { csmeId: 'ABC', oemId: null } }))
    const upid = sections.flatMap((s) => s.subsections ?? []).find((s) => s.title.includes('sectionUpid'))
    expect(upid?.rows.map((r) => r.value)).toEqual(['ABC'])
  })

  describe('discoveredProductType', () => {
    it('is the type from the SKU when there is one', () => {
      expect(discoveredProductType(device({ fwSku: '16392', isElevated: false }))).toBe('vPro')
    })

    it('is Unknown with the reason when the device reported no SKU and the details say why', () => {
      expect(discoveredProductType(device({ fwSku: '', isElevated: true, heciAvailable: false }))).toEqual({
        key: 'common.unknown.value',
        hint: 'devices.productType.hintNoIntelMe.value'
      })
    })

    it('is Unknown without a hint when nothing explains the missing SKU', () => {
      expect(discoveredProductType({ guid: 'g', hostname: 'h' } as Device)).toEqual({ key: 'common.unknown.value' })
    })
  })

  describe('productTypeHint', () => {
    it('explains that rpc-go needs admin rights when it ran without them', () => {
      expect(productTypeHint(device({ fwSku: '', isElevated: false, heciAvailable: false }))).toBe(
        'devices.productType.hintNotElevated.value'
      )
    })

    it('says Intel ME was not detected when an elevated run found no HECI', () => {
      expect(productTypeHint(device({ fwSku: '', isElevated: true, heciAvailable: false }))).toBe(
        'devices.productType.hintNoIntelMe.value'
      )
    })

    it('leaves the missing driver out when Windows reported an MEI driver version', () => {
      expect(
        productTypeHint(
          device({
            fwSku: '',
            isElevated: true,
            heciAvailable: false,
            meInterfaceVersion: '2229.3.2.0',
            osName: 'windows'
          })
        )
      ).toBe('devices.productType.hintNoIntelMeWithDriver.value')
    })

    it('keeps the missing driver in on Linux, where the version can be the kernel release', () => {
      expect(
        productTypeHint(
          device({
            fwSku: '',
            isElevated: true,
            heciAvailable: false,
            meInterfaceVersion: '6.8.0-149-generic',
            osName: 'linux'
          })
        )
      ).toBe('devices.productType.hintNoIntelMe.value')
    })

    it.each([
      ['a usable SKU', { fwSku: '16392', isElevated: false }],
      ['no elevation info', { fwSku: '', heciAvailable: false }],
      ['HECI available on an elevated run', { fwSku: '', isElevated: true, heciAvailable: true }]
    ])('gives no hint for %s', (_, info) => {
      expect(productTypeHint(device(info))).toBe('')
    })

    it('gives no hint when the device reported no details', () => {
      expect(productTypeHint({ guid: 'g', hostname: 'h' } as Device)).toBe('')
    })
  })
})
