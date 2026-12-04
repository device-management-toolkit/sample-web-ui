/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { describe, expect, it } from 'vitest'
import { Device } from '../../models/models'
import { deviceMatchesFilter, matchingFields, normalizeSearchTerm } from './device-search'

describe('device search', () => {
  const device: Device = {
    hostname: '10.20.0.12',
    friendlyName: 'fol-lab-002',
    icon: 1,
    connectionStatus: false,
    guid: '5eed0000-0000-4000-8000-000000000002',
    tags: ['fol', 'windows-fleet'],
    mpsInstance: '',
    mpsusername: '',
    tenantId: '',
    dnsSuffix: 'vprodemo.com',
    deviceInfo: {
      fwVersion: '18.1.18',
      fwBuild: '2724',
      fwSku: '16392',
      currentMode: 'admin control mode',
      features: 'AMT Pro Corporate',
      ipAddress: '10.20.0.12',
      osName: 'windows',
      osDistro: 'Windows 11 Enterprise',
      lmsInstalled: true,
      osNetwork: { wired: [{ name: 'Ethernet', macAddress: '88:AE:DD:66:5A:00' }] },
      certHashes: ['aa11', 'bb22']
    }
  }

  describe('deviceMatchesFilter', () => {
    it('matches nested deviceInfo values, case-insensitively', () => {
      expect(deviceMatchesFilter(device, 'windows 11')).toBe(true)
      expect(deviceMatchesFilter(device, '88:ae:dd')).toBe(true)
      expect(deviceMatchesFilter(device, 'bb22')).toBe(true)
    })

    it('matches flags and numbers as text, but not object placeholders', () => {
      expect(deviceMatchesFilter(device, 'true')).toBe(true)
      expect(deviceMatchesFilter(device, 'object')).toBe(false)
    })
  })

  describe('matchingFields', () => {
    const allColumns = new Set([
      'hostname',
      'friendlyName',
      'guid',
      'tags'
    ])

    it('gives each matched value with its path in the device record', () => {
      expect(matchingFields(device, 'windows', allColumns)).toEqual([
        { key: 'deviceInfo.osName', value: 'windows' },
        { key: 'deviceInfo.osDistro', value: 'Windows 11 Enterprise' }
      ])
      expect(matchingFields(device, '5a:00', allColumns)).toEqual([
        { key: 'deviceInfo.osNetwork.wired[0].macAddress', value: '88:AE:DD:66:5A:00' }
      ])
    })

    it('leaves out values the row already shows', () => {
      // hostname and friendlyName, guid and tags are shown; the AMT IP is not.
      expect(matchingFields(device, '10.20.0.12', allColumns)).toEqual([
        { key: 'deviceInfo.ipAddress', value: '10.20.0.12' }
      ])
      expect(matchingFields(device, 'lab-002', allColumns)).toEqual([])
      expect(matchingFields(device, '5eed0000', allColumns)).toEqual([])
      expect(matchingFields(device, 'fleet', allColumns)).toEqual([])
      // Without a GUID column, a GUID match is listed.
      expect(matchingFields(device, '5eed0000', new Set(['hostname']))).toEqual([
        { key: 'guid', value: device.guid }
      ])
    })

    it('returns nothing for an empty term', () => {
      expect(matchingFields(device, '', allColumns)).toEqual([])
    })
  })

  it('normalizeSearchTerm trims and lower-cases', () => {
    expect(normalizeSearchTerm('  Windows 11 ')).toBe('windows 11')
  })
})
