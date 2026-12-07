/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { describe, expect, it } from 'vitest'
import { Device, DeviceInfo } from '../../../models/models'
import { buildDeviceInfoSections, deviceControlMode } from './device-info-sections'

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
})
