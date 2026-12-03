/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { DeviceInfo } from '../../models/models'
import { connectionTypeOf, isCIRADevice, productTypeOf } from './device-connection'

describe('connectionTypeOf', () => {
  const discovered = { discovered: true } as DeviceInfo
  const managed = { discovered: false } as DeviceInfo

  it('returns blank when there is no device', () => {
    expect(connectionTypeOf(null)).toBe('')
    expect(connectionTypeOf(undefined)).toBe('')
  })

  it('uses the value recorded by Console', () => {
    expect(connectionTypeOf({ connectionType: 'CIRA', mpsusername: '' })).toBe('CIRA')
    expect(connectionTypeOf({ connectionType: 'Direct', mpsusername: 'admin' })).toBe('Direct')
    expect(connectionTypeOf({ connectionType: 'CIRA', mpsusername: '', deviceInfo: discovered })).toBe('CIRA')
  })

  it('falls back to the MPS username on rows without a recorded value', () => {
    expect(connectionTypeOf({ mpsusername: 'admin' })).toBe('CIRA')
    expect(connectionTypeOf({ mpsusername: 'admin', deviceInfo: discovered })).toBe('CIRA')
    expect(connectionTypeOf({ mpsusername: '' })).toBe('Direct')
    expect(connectionTypeOf({ mpsusername: '', deviceInfo: managed })).toBe('Direct')
  })

  it('leaves a discovered device blank when nothing is known yet', () => {
    expect(connectionTypeOf({ mpsusername: '', deviceInfo: discovered })).toBe('')
    expect(isCIRADevice({ mpsusername: '', deviceInfo: discovered })).toBe(false)
  })
})

describe('productTypeOf', () => {
  it('returns blank when there is no device or nothing to go on', () => {
    expect(productTypeOf(null)).toBe('')
    expect(productTypeOf(undefined)).toBe('')
    expect(productTypeOf({})).toBe('')
    expect(productTypeOf({ deviceInfo: { fwSku: 'not-a-number' } as DeviceInfo })).toBe('')
  })

  it('prefers the value stored by Console', () => {
    expect(productTypeOf({ productType: 'ISM', deviceInfo: { fwSku: '16392' } as DeviceInfo })).toBe('ISM')
  })

  it('falls back to the firmware SKU bits on servers that do not send productType', () => {
    expect(productTypeOf({ deviceInfo: { fwSku: '16392' } as DeviceInfo })).toBe('vPro')
    expect(productTypeOf({ deviceInfo: { fwSku: '16400' } as DeviceInfo })).toBe('ISM')
    expect(productTypeOf({ deviceInfo: { fwSku: '16384' } as DeviceInfo })).toBe('non-vPro')
  })
})
