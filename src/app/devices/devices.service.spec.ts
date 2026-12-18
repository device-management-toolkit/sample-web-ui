/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TestBed } from '@angular/core/testing'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { provideHttpClient } from '@angular/common/http'
import { DevicesService } from './devices.service'
import { BACKGROUND_REQUEST } from '../error-handling.interceptor'
import { environment } from '../../environments/environment'
import {
  AMTFeaturesResponse,
  DataWithCount,
  Device,
  PowerState,
  DeviceStats,
  RedirectionToken,
  RedirectionStatus,
  UserConsentResponse,
  DiskInformation,
  IPSAlarmClockOccurrence,
  IPSAlarmClockOccurrenceInput,
  BootDetails,
  DisplaySelectionResponse,
  WirelessProfileSyncResponse,
  WirelessProfileSyncRequest
} from '../../models/models'
import { provideTranslateService } from '@ngx-translate/core'

describe('DevicesService', () => {
  let service: DevicesService
  let httpMock: HttpTestingController

  const mockEnvironment = { mpsServer: 'https://test-mps', rpsServer: 'https://test-rps' }

  beforeEach(() => {
    environment.mpsServer = mockEnvironment.mpsServer
    environment.rpsServer = mockEnvironment.rpsServer

    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        DevicesService,
        { provide: environment, useValue: mockEnvironment },
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    })

    service = TestBed.inject(DevicesService)
    httpMock = TestBed.inject(HttpTestingController)
  })

  afterEach(() => {
    httpMock.verify()
  })

  it('should be created', () => {
    expect(service).toBeTruthy()
  })

  describe('getDiskInformation', () => {
    it('should fetch disk information for a device', () => {
      const mockResponse: DiskInformation = { CIM_MediaAccessDevice: [], CIM_PhysicalPackage: [] } as any

      service.getDiskInformation('device1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/diskInfo/device1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getDiskInformation('device1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/diskInfo/device1`)
      req.flush(null, mockError)
    })
  })

  describe('getAMTFeatures', () => {
    const mockResponse: AMTFeaturesResponse = {
      userConsent: 'none',
      optInState: 0,
      redirection: true,
      kvmAvailable: true,
      KVM: true,
      SOL: true,
      IDER: true,
      ocr: false,
      httpsBootSupported: false,
      winREBootSupported: false,
      localPBABootSupported: false,
      rpe: false,
      rpeSupported: true,
      pbaBootFilesPath: [],
      winREBootFilesPath: {
        instanceID: '',
        biosBootString: '',
        bootString: ''
      }
    }

    it('should fetch AMT features for a device', () => {
      service.getAMTFeatures('device1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getAMTFeatures('device1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
      req.flush(null, mockError)
    })

    it('populates the featuresChanges stream on success', () => {
      const emitted: any[] = []
      service.featuresChanges('device1').subscribe((v) => emitted.push(v))
      service.getAMTFeatures('device1').subscribe()
      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
      req.flush(mockResponse)
      expect(emitted).toEqual([
        null,
        mockResponse
      ])
    })

    describe('getAMTFeaturesCached', () => {
      it('returns the cached value without an HTTP call when present', () => {
        service.getAMTFeatures('device1').subscribe()
        httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush(mockResponse)

        let cached: AMTFeaturesResponse | undefined
        service.getAMTFeaturesCached('device1').subscribe((r) => (cached = r))
        httpMock.expectNone(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
        expect(cached).toEqual(mockResponse)
      })

      it('falls through to HTTP when no cache is present', () => {
        service.getAMTFeaturesCached('device1').subscribe()
        const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
        req.flush(mockResponse)
      })

      it('dedupes simultaneous callers into a single HTTP request', () => {
        let first: AMTFeaturesResponse | undefined
        let second: AMTFeaturesResponse | undefined
        service.getAMTFeaturesCached('device1').subscribe((r) => (first = r))
        service.getAMTFeaturesCached('device1').subscribe((r) => (second = r))

        const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
        req.flush(mockResponse)

        expect(first).toEqual(mockResponse)
        expect(second).toEqual(mockResponse)
      })
    })
  })

  describe('getAlarmOccurrences', () => {
    it('should fetch alarm occurrences for a device', () => {
      const mockResponse: IPSAlarmClockOccurrence[] = []

      service.getAlarmOccurrences('device1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/alarmOccurrences/device1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getAlarmOccurrences('device1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/alarmOccurrences/device1`)
      req.flush(null, mockError)
    })
  })

  describe('deleteAlarmOccurrence', () => {
    it('should delete an alarm occurrence for a device', () => {
      const instanceID = 'alarm1'

      service.deleteAlarmOccurrence('device1', instanceID).subscribe((response) => {
        expect(response).toBeTruthy()
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/alarmOccurrences/device1`)
      expect(req.request.method).toBe('DELETE')
      expect(req.request.body).toEqual({ Name: instanceID })
      req.flush({})
    })

    it('should handle errors', () => {
      const instanceID = 'alarm1'
      const mockError = { status: 404, statusText: 'Not Found' }

      service.deleteAlarmOccurrence('device1', instanceID).subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/alarmOccurrences/device1`)
      req.flush(null, mockError)
    })
  })

  describe('addAlarmOccurrence', () => {
    it('should add an alarm occurrence for a device', () => {
      const mockRequest: IPSAlarmClockOccurrenceInput = {
        ElementName: 'TestAlarm',
        InstanceID: 'alarm1',
        StartTime: '2024-01-01T00:00:00Z',
        DeleteOnCompletion: true
      }

      service.addAlarmOccurrence('device1', mockRequest).subscribe((response) => {
        expect(response).toBeTruthy()
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/alarmOccurrences/device1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(mockRequest)
      req.flush({})
    })

    it('should handle errors', () => {
      const mockRequest: IPSAlarmClockOccurrenceInput = {
        ElementName: 'TestAlarm',
        InstanceID: 'alarm1',
        StartTime: '2024-01-01T00:00:00Z',
        DeleteOnCompletion: true
      }
      const mockError = { status: 400, statusText: 'Bad Request' }

      service.addAlarmOccurrence('device1', mockRequest).subscribe({
        error: (error) => {
          expect(error.status).toBe(400)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/alarmOccurrences/device1`)
      req.flush(null, mockError)
    })
  })

  describe('sendPowerAction', () => {
    it('should send a power action for a device', () => {
      const action = 2
      const useSOL = true
      const bootDetails = {} as BootDetails
      const mockPayload = { method: 'PowerAction', action, useSOL, bootDetails: {} }

      service.sendPowerAction('device1', action, useSOL, bootDetails).subscribe((response) => {
        expect(response).toBeTruthy()
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/action/device1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(mockPayload)
      req.flush({})
    })

    it('should send a boot options action for a device if action >= 100', () => {
      const action = 100
      const useSOL = false
      const bootDetails = {} as BootDetails
      const mockPayload = { method: 'PowerAction', action, useSOL, bootDetails: {} }

      service.sendPowerAction('device1', action, useSOL, bootDetails).subscribe((response) => {
        expect(response).toBeTruthy()
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/bootOptions/device1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(mockPayload)
      req.flush({})
    })

    it('should include bootDetails when provided', () => {
      const action = 105
      const useSOL = false
      const bootDetails: BootDetails = {
        url: 'https://example.com/boot.iso',
        username: 'user',
        password: 'password',
        enforceSecureBoot: true
      }
      const mockPayload = { method: 'PowerAction', action, useSOL, bootDetails }

      service.sendPowerAction('device1', action, useSOL, bootDetails).subscribe((response) => {
        expect(response).toBeTruthy()
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/bootOptions/device1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(mockPayload)
      req.flush({})
    })

    it('should handle errors', () => {
      const action = 2
      const useSOL = true
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.sendPowerAction('device1', action, useSOL).subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/action/device1`)
      req.flush(null, mockError)
    })
  })
  describe('sendDeactivate', () => {
    it('should deactivate a device in cloud mode', () => {
      const guid = 'device1'
      environment.cloud = true

      service.sendDeactivate(guid).subscribe((response) => {
        expect(response).toBeTruthy()
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/deactivate/${guid}`)
      expect(req.request.method).toBe('DELETE')
      req.flush({})
    })

    it('should deactivate a device in non-cloud mode', () => {
      const guid = 'device1'
      environment.cloud = false

      service.sendDeactivate(guid).subscribe((response) => {
        expect(response).toBeTruthy()
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/${guid}`)
      expect(req.request.method).toBe('DELETE')
      req.flush({})
    })

    it('should handle errors', () => {
      const guid = 'device1'
      environment.cloud = true
      const mockError = { status: 404, statusText: 'Not Found' }

      service.sendDeactivate(guid).subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/deactivate/${guid}`)
      req.flush(null, mockError)
    })
  })

  describe('getTags', () => {
    it('should fetch tags for devices', () => {
      const mockResponse = ['tag1', 'tag2']

      service.getTags().subscribe((response) => {
        expect(response).toEqual(['tag1', 'tag2'])
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/tags`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getTags().subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/tags`)
      req.flush(null, mockError)
    })
  })

  describe('addDevice', () => {
    it('should add a new device', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any

      service.addDevice(mockDevice).subscribe((response) => {
        expect(response).toEqual(mockDevice)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(mockDevice)
      req.flush(mockDevice)
    })

    it('should ask for a connection test when told to', () => {
      const mockDevice: Device = { hostname: 'device1' } as any

      service.addDevice(mockDevice, true).subscribe()

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices?testConnection=true`)
      expect(req.request.method).toBe('POST')
      req.flush(mockDevice)
    })

    it('should handle errors', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.addDevice(mockDevice).subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices`)
      req.flush(null, mockError)
    })
  })

  describe('editDevice', () => {
    it('should edit an existing device', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any

      service.editDevice(mockDevice).subscribe((response) => {
        expect(response).toEqual(mockDevice)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices`)
      expect(req.request.method).toBe('PATCH')
      expect(req.request.body).toEqual(mockDevice)
      req.flush(mockDevice)
    })

    it('should ask for a connection test when told to', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1' } as any

      service.editDevice(mockDevice, true).subscribe()

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices?testConnection=true`)
      expect(req.request.method).toBe('PATCH')
      req.flush(mockDevice)
    })

    it('should handle errors', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.editDevice(mockDevice).subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices`)
      req.flush(null, mockError)
    })
  })

  describe('getDevice', () => {
    it('should fetch a specific device by GUID', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any

      service.getDevice('guid1').subscribe((response) => {
        expect(response).toEqual(mockDevice)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockDevice)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getDevice('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('getDeviceShared', () => {
    it('shares one request between simultaneous callers, then fetches afresh', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any
      const results: Device[] = []
      service.getDeviceShared('guid1').subscribe((d) => results.push(d))
      service.getDeviceShared('guid1').subscribe((d) => results.push(d))
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/guid1`).flush(mockDevice)
      expect(results).toEqual([mockDevice, mockDevice])

      service.getDeviceShared('guid1').subscribe()
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/guid1`).flush(mockDevice)
    })
  })

  describe('getDevices', () => {
    it('should fetch a list of devices', () => {
      const mockDevices: DataWithCount<Device> = {
        data: [{ hostname: 'device1', guid: 'guid1', connectionStatus: true }] as any,
        totalCount: 1
      }

      service.getDevices({ pageSize: 10, startsFrom: 0, count: 'true' }).subscribe((response) => {
        expect(response).toEqual(mockDevices)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices?$top=10&$skip=0&$count=true`)
      expect(req.request.method).toBe('GET')
      req.flush(mockDevices)
    })

    it('should handle errors', () => {
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.getDevices({ pageSize: 10, startsFrom: 0, count: 'true' }).subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices?$top=10&$skip=0&$count=true`)
      req.flush(null, mockError)
    })

    it('should append the activated filter when status is activated', () => {
      const mockDevices: DataWithCount<Device> = {
        data: [{ hostname: 'device1', guid: 'guid1', connectionStatus: true }] as any,
        totalCount: 1
      }

      service.getDevices({ pageSize: 10, startsFrom: 0, count: 'true', status: 'activated' }).subscribe((response) => {
        expect(response).toEqual(mockDevices)
      })

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/devices?$top=10&$skip=0&$count=true&activated=true`
      )
      expect(req.request.method).toBe('GET')
      req.flush(mockDevices)
    })

    it('should append an encoded $orderby after the filters', () => {
      service
        .getDevices({ pageSize: 10, startsFrom: 0, count: 'true', status: 'activated', orderBy: 'hostname desc' })
        .subscribe()

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/devices?$top=10&$skip=0&$count=true&activated=true&$orderby=hostname%20desc`
      )
      req.flush({ data: [], totalCount: 0 })
    })

    it('should append $orderby to a tag query', () => {
      service.getDevices({ pageSize: 10, startsFrom: 0, count: 'true', tags: ['a'], orderBy: 'guid asc' }).subscribe()

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/devices?tags=a&$top=10&$skip=0&$count=true&$orderby=guid%20asc`
      )
      req.flush({ data: [], totalCount: 0 })
    })

    it('should append the discovered filter when status is discovered', () => {
      const mockDevices: DataWithCount<Device> = {
        data: [{ hostname: 'device1', guid: 'guid1', connectionStatus: true }] as any,
        totalCount: 1
      }

      service.getDevices({ pageSize: 10, startsFrom: 0, count: 'true', status: 'discovered' }).subscribe((response) => {
        expect(response).toEqual(mockDevices)
      })

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/devices?$top=10&$skip=0&$count=true&discovered=true`
      )
      expect(req.request.method).toBe('GET')
      req.flush(mockDevices)
    })
  })

  describe('updateDevice', () => {
    it('should update a device', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any

      service.updateDevice(mockDevice).subscribe((response) => {
        expect(response).toEqual(mockDevice)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices`)
      expect(req.request.method).toBe('PATCH')
      expect(req.request.body).toEqual(mockDevice)
      req.flush(mockDevice)
    })

    it('should handle errors', () => {
      const mockDevice: Device = { hostname: 'device1', guid: 'guid1', connectionStatus: true } as any
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.updateDevice(mockDevice).subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices`)
      req.flush(null, mockError)
    })
  })
  describe('setAmtFeatures', () => {
    it('should set AMT features', () => {
      const mockResponse: AMTFeaturesResponse = {
        redirection: true,
        KVM: true,
        SOL: true,
        IDER: true,
        kvmAvailable: true,
        userConsent: 'all',
        optInState: 1,
        ocr: false,
        httpsBootSupported: false,
        winREBootSupported: false,
        localPBABootSupported: false,
        rpe: true,
        rpeSupported: true,
        pbaBootFilesPath: [],
        winREBootFilesPath: {
          instanceID: '',
          biosBootString: '',
          bootString: ''
        }
      }
      const payload = {
        userConsent: 'none',
        enableKVM: true,
        enableSOL: true,
        enableIDER: true,
        httpsBootSupported: true,
        ocr: true,
        winREBootSupported: true,
        localPBABootSupported: true,
        rpe: true
      }

      service.setAmtFeatures('device1', payload).subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual({
        userConsent: 'none',
        enableKVM: true,
        enableSOL: true,
        enableIDER: true,
        ocr: true,
        winREBootSupported: true,
        localPBABootSupported: true,
        rpe: true
      })
      req.flush(mockResponse)
    })

    it('merges server response onto the cached features after setAmtFeatures', () => {
      const seeded: AMTFeaturesResponse = {
        userConsent: 'none',
        optInState: 0,
        redirection: true,
        kvmAvailable: true,
        KVM: true,
        SOL: false,
        IDER: false,
        ocr: false,
        httpsBootSupported: true,
        winREBootSupported: true,
        localPBABootSupported: true,
        rpe: false,
        rpeSupported: true,
        pbaBootFilesPath: [],
        winREBootFilesPath: { instanceID: '', biosBootString: '', bootString: '' }
      }
      const emitted: AMTFeaturesResponse[] = []
      service.featuresChanges('device1').subscribe((v) => {
        if (v) emitted.push(v)
      })
      // seed the cache with a full features object via GET
      service.getAMTFeatures('device1').subscribe()
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush(seeded)

      const payload = {
        userConsent: 'all',
        enableKVM: false,
        enableSOL: true,
        enableIDER: true,
        ocr: true,
        rpe: true
      }
      service.setAmtFeatures('device1', payload).subscribe()
      // server returns the full applied features
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush({
        userConsent: 'all',
        KVM: false,
        SOL: true,
        IDER: true,
        ocr: true,
        rpe: true,
        redirection: true
      } as any)
      // no refetch is triggered
      httpMock.expectNone(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)

      const latest = emitted[emitted.length - 1]
      expect(latest.KVM).toBe(false)
      expect(latest.SOL).toBe(true)
      expect(latest.IDER).toBe(true)
      expect(latest.ocr).toBe(true)
      expect(latest.userConsent).toBe('all')
      expect(latest.rpe).toBe(true)
      // untouched fields are preserved from the cached features
      expect(latest.kvmAvailable).toBe(true)
      expect(latest.httpsBootSupported).toBe(true)
      expect((latest as any).status).toBeUndefined()
    })

    it('applies the server rpe value when a GET response arrives, overwriting the optimistic POST cache', () => {
      const seeded: AMTFeaturesResponse = {
        userConsent: 'none',
        optInState: 0,
        redirection: true,
        kvmAvailable: true,
        KVM: true,
        SOL: false,
        IDER: false,
        ocr: false,
        httpsBootSupported: true,
        winREBootSupported: true,
        localPBABootSupported: true,
        rpe: true,
        rpeSupported: true,
        pbaBootFilesPath: [],
        winREBootFilesPath: { instanceID: '', biosBootString: '', bootString: '' }
      }
      const emitted: AMTFeaturesResponse[] = []
      service.featuresChanges('device1').subscribe((v) => {
        if (v) emitted.push(v)
      })
      service.getAMTFeatures('device1').subscribe()
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush(seeded)

      service
        .setAmtFeatures('device1', {
          userConsent: 'all',
          enableKVM: true,
          enableSOL: true,
          enableIDER: true,
          ocr: true,
          rpe: false
        })
        .subscribe()
      const request = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
      expect(request.request.body.rpe).toBe(false)
      request.flush({ status: 'SUCCESS' } as any)

      let latestGet: AMTFeaturesResponse | undefined
      service.getAMTFeatures('device1').subscribe((r) => {
        latestGet = r
      })
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush({
        ...seeded,
        rpe: true
      })

      expect(emitted[emitted.length - 1].rpe).toBe(true)
      expect(latestGet?.rpe).toBe(true)
    })

    describe('when RPE is unsupported', () => {
      let emitted: AMTFeaturesResponse[]

      beforeEach(() => {
        const seeded: AMTFeaturesResponse = {
          userConsent: 'none',
          optInState: 0,
          redirection: false,
          kvmAvailable: true,
          KVM: false,
          SOL: false,
          IDER: false,
          ocr: false,
          httpsBootSupported: false,
          winREBootSupported: false,
          localPBABootSupported: false,
          rpeSupported: false,
          rpe: false,
          pbaBootFilesPath: [],
          winREBootFilesPath: { instanceID: '', biosBootString: '', bootString: '' }
        }
        emitted = []
        service.featuresChanges('device1').subscribe((v) => {
          if (v) emitted.push(v)
        })
        service.getAMTFeatures('device1').subscribe()
        httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush(seeded)
      })

      it('omits rpe false and derives redirection from the chosen features', () => {
        service
          .setAmtFeatures('device1', {
            userConsent: 'none',
            enableKVM: true,
            enableSOL: false,
            enableIDER: false,
            ocr: false,
            rpe: false
          })
          .subscribe()
        const request = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
        expect(request.request.body).not.toHaveProperty('rpe')
        request.flush({ status: 'SUCCESS' } as any)

        expect(emitted[emitted.length - 1].redirection).toBe(true)
      })

      it('omits rpe true and preserves the cached RPE state', () => {
        service
          .setAmtFeatures('device1', {
            userConsent: 'none',
            enableKVM: true,
            enableSOL: false,
            enableIDER: false,
            ocr: false,
            rpe: true
          })
          .subscribe()
        const request = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
        expect(request.request.body).not.toHaveProperty('rpe')
        expect(emitted[emitted.length - 1].rpe).toBe(false)
        request.flush({ status: 'SUCCESS' } as any)
        expect(emitted[emitted.length - 1].rpe).toBe(false)
      })

      it('omits rpe from the default payload', () => {
        service.setAmtFeatures('device1').subscribe()
        const request = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
        expect(request.request.body).not.toHaveProperty('rpe')
        request.flush({ status: 'SUCCESS' } as any)
      })
    })

    it('clears redirection when no redirection feature remains enabled', () => {
      const seeded: AMTFeaturesResponse = {
        userConsent: 'all',
        optInState: 0,
        redirection: true,
        kvmAvailable: true,
        KVM: true,
        SOL: true,
        IDER: false,
        ocr: false,
        httpsBootSupported: false,
        winREBootSupported: false,
        localPBABootSupported: false,
        rpeSupported: false,
        rpe: false,
        pbaBootFilesPath: [],
        winREBootFilesPath: { instanceID: '', biosBootString: '', bootString: '' }
      }
      const emitted: AMTFeaturesResponse[] = []
      service.featuresChanges('device1').subscribe((v) => {
        if (v) emitted.push(v)
      })
      service.getAMTFeatures('device1').subscribe()
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush(seeded)

      service
        .setAmtFeatures('device1', {
          userConsent: 'all',
          enableKVM: false,
          enableSOL: false,
          enableIDER: false,
          ocr: false,
          rpe: false
        })
        .subscribe()
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush({ status: 'SUCCESS' } as any)

      expect(emitted[emitted.length - 1].redirection).toBe(false)
    })

    it('sends rpe false when capabilities are unknown', () => {
      service
        .setAmtFeatures('device1', {
          userConsent: 'none',
          enableKVM: true,
          enableSOL: true,
          enableIDER: true,
          ocr: false,
          rpe: false
        })
        .subscribe()

      const request = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
      expect(request.request.body.rpe).toBe(false)
      request.flush({ status: 'SUCCESS' } as any)
    })

    it('does not seed the cache from a POST response when no features were loaded', () => {
      const emitted: any[] = []
      service.featuresChanges('device1').subscribe((v) => emitted.push(v))
      service
        .setAmtFeatures('device1', {
          userConsent: 'all',
          enableKVM: true,
          enableSOL: true,
          enableIDER: true,
          ocr: true,
          rpe: true
        })
        .subscribe()
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`).flush({ status: 'SUCCESS' } as any)
      expect(emitted).toEqual([null])
    })

    it('should handle errors', () => {
      const mockError = { status: 400, statusText: 'Bad Request' }

      service.setAmtFeatures('device1').subscribe({
        error: (error) => {
          expect(error.status).toBe(400)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/features/device1`)
      req.flush(null, mockError)
    })
  })

  describe('getPowerState', () => {
    const mockResponse: PowerState = { powerstate: 2 }

    it('sends power-state reads as foreground requests by default', () => {
      service.getPowerState('device1').subscribe()

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`)
      expect(req.request.context.get(BACKGROUND_REQUEST)).toBe(false)
      req.flush(mockResponse)
    })

    it('marks the read as a background request when asked', () => {
      service.getPowerState('device1', { background: true }).subscribe()

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`)
      expect(req.request.context.get(BACKGROUND_REQUEST)).toBe(true)
      req.flush(mockResponse)
    })

    it('reports a read as pending until it completes or fails', () => {
      const url = `${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`
      expect(service.isPowerStateReadPending('device1')).toBe(false)

      service.getPowerState('device1').subscribe()
      expect(service.isPowerStateReadPending('device1')).toBe(true)
      expect(service.isPowerStateReadPending('device2')).toBe(false)
      httpMock.expectOne(url).flush(mockResponse)
      expect(service.isPowerStateReadPending('device1')).toBe(false)

      service.getPowerState('device1').subscribe({ error: () => undefined })
      httpMock.expectOne(url).flush({}, { status: 500, statusText: 'Error' })
      expect(service.isPowerStateReadPending('device1')).toBe(false)
    })

    it('should fetch power state for a device', () => {
      service.getPowerState('device1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getPowerState('device1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`)
      req.flush(null, mockError)
    })

    it('populates the powerStateChanges stream on success', () => {
      const emitted: any[] = []
      service.powerStateChanges('device1').subscribe((v) => emitted.push(v))
      service.getPowerState('device1').subscribe()
      httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`).flush(mockResponse)
      expect(emitted).toEqual([
        null,
        mockResponse
      ])
    })

    describe('getPowerStateCached', () => {
      it('returns the cached value without an HTTP call when present', () => {
        service.getPowerState('device1').subscribe()
        httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`).flush(mockResponse)

        let cached: PowerState | undefined
        service.getPowerStateCached('device1').subscribe((r) => (cached = r))
        httpMock.expectNone(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`)
        expect(cached).toEqual(mockResponse)
      })

      it('falls through to HTTP when no cache is present', () => {
        service.getPowerStateCached('device1').subscribe()
        httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`).flush(mockResponse)
      })

      it('dedupes simultaneous callers into a single HTTP request', () => {
        let first: PowerState | undefined
        let second: PowerState | undefined
        service.getPowerStateCached('device1').subscribe((r) => (first = r))
        service.getPowerStateCached('device1').subscribe((r) => (second = r))

        httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/power/state/device1`).flush(mockResponse)

        expect(first).toEqual(mockResponse)
        expect(second).toEqual(mockResponse)
      })
    })
  })

  describe('getStats', () => {
    it('should fetch device statistics', () => {
      const mockResponse: DeviceStats = {
        totalCount: 100,
        connectedCount: 80,
        disconnectedCount: 20,
        activatedCount: 60,
        discoveredCount: 40
      }

      service.getStats().subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/stats`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.getStats().subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/stats`)
      req.flush(null, mockError)
    })
  })

  describe('reqUserConsentCode', () => {
    it('should request user consent code', () => {
      const mockResponse: UserConsentResponse = {
        Header: {},
        Body: { ReturnValue: 0, ReturnValueStr: 'Success' }
      } as any

      service.reqUserConsentCode('device1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/userConsentCode/device1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.reqUserConsentCode('device1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/userConsentCode/device1`)
      req.flush(null, mockError)
    })
  })

  describe('cancelUserConsentCode', () => {
    it('should cancel user consent code', () => {
      const mockResponse: UserConsentResponse = {
        Header: {},
        Body: { ReturnValue: 0, ReturnValueStr: 'Cancelled' }
      } as any

      service.cancelUserConsentCode('device1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/userConsentCode/cancel/device1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.cancelUserConsentCode('device1').subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/userConsentCode/cancel/device1`)
      req.flush(null, mockError)
    })
  })

  describe('sendUserConsentCode', () => {
    it('should send user consent code', () => {
      const mockResponse: UserConsentResponse = {
        Header: {},
        Body: { ReturnValue: 0, ReturnValueStr: 'Accepted' }
      } as any
      const payload = { consentCode: 1234 }

      service.sendUserConsentCode('device1', 1234).subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/userConsentCode/device1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(payload)
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 400, statusText: 'Bad Request' }

      service.sendUserConsentCode('device1', 1234).subscribe({
        error: (error) => {
          expect(error.status).toBe(400)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/userConsentCode/device1`)
      req.flush(null, mockError)
    })
  })

  describe('getRedirectionExpirationToken', () => {
    it('should fetch redirection expiration token', () => {
      const mockResponse: RedirectionToken = { token: 'abcd1234' }

      service.getRedirectionExpirationToken('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/authorize/redirection/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getRedirectionExpirationToken('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/authorize/redirection/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('getRedirectionStatus', () => {
    it('should fetch redirection status', () => {
      const mockResponse: RedirectionStatus = { isKVMConnected: true, isSOLConnected: false, isIDERConnected: false }

      service.getRedirectionStatus('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/redirectstatus/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.getRedirectionStatus('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/redirectstatus/guid1`)
      req.flush(null, mockError)
    })
  })
  describe('getWsmanOperations', () => {
    it('should fetch WSMAN operations', () => {
      const mockResponse = ['Operation1', 'Operation2']

      service.getWsmanOperations().subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/explorer`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.getWsmanOperations().subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/explorer`)
      req.flush(null, mockError)
    })
  })

  describe('executeExplorerCall', () => {
    it('should execute a WSMAN operation', () => {
      const mockResponse = { success: true }

      service.executeExplorerCall('guid1', 'Operation1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/explorer/guid1/Operation1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.executeExplorerCall('guid1', 'Operation1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/explorer/guid1/Operation1`)
      req.flush(null, mockError)
    })
  })

  describe('getCertificates', () => {
    it('should fetch certificates for a device', () => {
      const mockResponse = { profileAssociation: '', certificates: '', publicKeys: '' }

      service.getCertificates('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/certificates/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.getCertificates('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/certificates/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('getNetworkSettings', () => {
    it('should fetch network settings for a device', () => {
      const mockResponse = { ip: '192.168.0.1' } as any

      service.getNetworkSettings('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getNetworkSettings('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('getTLSSettings', () => {
    it('should fetch TLS settings for a device', () => {
      const mockResponse = { tlsEnabled: true } as any

      service.getTLSSettings('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/tls/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 500, statusText: 'Internal Server Error' }

      service.getTLSSettings('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(500)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/tls/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('getWiredNetworkSettings', () => {
    it('should fetch wired network settings for a device', () => {
      const mockResponse = { dhcpEnabled: true } as any

      service.getWiredNetworkSettings('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wired/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })
  })

  describe('patchWiredNetworkSettings', () => {
    it('should patch wired network settings for a device', () => {
      const payload = {
        dhcpEnabled: false,
        ipSyncEnabled: false,
        ipAddress: '192.168.1.20',
        subnetMask: '255.255.255.0',
        defaultGateway: '192.168.1.1',
        primaryDNS: '8.8.8.8'
      }

      service.patchWiredNetworkSettings('guid1', payload).subscribe()

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wired/guid1`)
      expect(req.request.method).toBe('PATCH')
      expect(req.request.body).toEqual(payload)
      req.flush(null)
    })
  })

  describe('wireless network configuration endpoints', () => {
    it('should get wireless state', () => {
      const mockResponse = { state: 'WifiEnabledS0SxAC' }

      service.getWirelessState('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse as any)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/state/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should request wireless state change', () => {
      const payload = { state: 'WifiDisabled' }

      service.requestWirelessStateChange('guid1', payload as any).subscribe((response) => {
        expect(response).toEqual(payload as any)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/state/guid1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(payload)
      req.flush(payload)
    })

    it('should get profile sync setting', () => {
      const mockResponse: WirelessProfileSyncResponse = {
        localProfileSync: true,
        uefiProfileSync: false,
        uefiProfileSyncSupported: true
      }

      service.getWirelessProfileSync('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/profileSync/guid1`
      )
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should update profile sync setting', () => {
      const payload: WirelessProfileSyncRequest = {
        localProfileSync: true,
        uefiProfileSync: false
      }

      const mockResponse: WirelessProfileSyncResponse = {
        localProfileSync: true,
        uefiProfileSync: false,
        uefiProfileSyncSupported: true
      }

      service.setWirelessProfileSync('guid1', payload).subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/profileSync/guid1`
      )
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(payload)
      req.flush(mockResponse)
    })

    it('should get wireless profiles', () => {
      const mockResponse = [
        {
          profileName: 'office',
          ssid: 'CorpNet',
          authenticationMethod: 'WPA2PSK',
          encryptionMethod: 'CCMP',
          priority: 1
        }
      ]

      service.getWirelessProfiles('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse as any)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/profile/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should add wireless profile', () => {
      const payload = {
        profileName: 'office',
        ssid: 'CorpNet',
        authenticationMethod: 'WPA2PSK',
        encryptionMethod: 'CCMP',
        priority: 1,
        password: 'password123'
      }

      service.addWirelessProfile('guid1', payload).subscribe()

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/profile/guid1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(payload)
      req.flush(null)
    })

    it('should update wireless profile', () => {
      const payload = {
        profileName: 'office',
        ssid: 'CorpNet-2',
        authenticationMethod: 'WPA2PSK',
        encryptionMethod: 'CCMP',
        priority: 2,
        password: 'password123'
      }

      service.updateWirelessProfile('guid1', payload).subscribe()

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/profile/guid1`)
      expect(req.request.method).toBe('PATCH')
      expect(req.request.body).toEqual(payload)
      req.flush(null)
    })

    it('should delete wireless profile', () => {
      service.deleteWirelessProfile('guid1', 'office profile').subscribe()

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/amt/networkSettings/wireless/profile/guid1/${encodeURIComponent('office profile')}`
      )
      expect(req.request.method).toBe('DELETE')
      req.flush(null)
    })
  })

  describe('getDeviceCertificate', () => {
    it('should fetch device certificate', () => {
      const mockResponse = { certificate: 'device-cert' }

      service.getDeviceCertificate('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/cert/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getDeviceCertificate('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/cert/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('pinDeviceCertificate', () => {
    it('should pin a device certificate', () => {
      const mockResponse = { success: true }
      const payload = { sha256Fingerprint: 'fingerprint123' }

      service.pinDeviceCertificate('guid1', 'fingerprint123').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/cert/guid1`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(payload)
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 400, statusText: 'Bad Request' }

      service.pinDeviceCertificate('guid1', 'fingerprint123').subscribe({
        error: (error) => {
          expect(error.status).toBe(400)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/cert/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('deleteDeviceCertificate', () => {
    it('should delete a device certificate', () => {
      const mockResponse = { success: true }

      service.deleteDeviceCertificate('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/cert/guid1`)
      expect(req.request.method).toBe('DELETE')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.deleteDeviceCertificate('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/devices/cert/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('deleteCertificate', () => {
    it('should delete a certificate', () => {
      const mockResponse = { message: 'Certificate deleted successfully' }
      const guid = 'test-guid'
      const instanceId = 'Intel(r) AMT Certificate: Handle: 1'

      service.deleteCertificate(guid, instanceId).subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/amt/certificates/${guid}/${encodeURIComponent(instanceId)}`
      )
      expect(req.request.method).toBe('DELETE')
      req.flush(mockResponse)
    })

    it('should handle errors when deleting certificate', () => {
      const mockError = { status: 400, statusText: 'Bad Request' }
      const guid = 'test-guid'
      const instanceId = 'Intel(r) AMT Certificate: Handle: 1'

      service.deleteCertificate(guid, instanceId).subscribe({
        error: (error) => {
          expect(error.status).toBe(400)
        }
      })

      const req = httpMock.expectOne(
        `${mockEnvironment.mpsServer}/api/v1/amt/certificates/${guid}/${encodeURIComponent(instanceId)}`
      )
      req.flush(null, mockError)
    })
  })

  describe('getDisplaySelection', () => {
    it('should fetch current display selection for a device', () => {
      const mockResponse: DisplaySelectionResponse = {
        displays: [
          { displayIndex: 0, isActive: true, resolutionX: 1920, resolutionY: 1080, upperLeftX: 0, upperLeftY: 0 },
          { displayIndex: 1, isActive: false, resolutionX: 0, resolutionY: 0, upperLeftX: 0, upperLeftY: 0 }
        ]
      }

      service.getDisplaySelection('guid1').subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/kvm/displays/guid1`)
      expect(req.request.method).toBe('GET')
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const mockError = { status: 404, statusText: 'Not Found' }

      service.getDisplaySelection('guid1').subscribe({
        error: (error) => {
          expect(error.status).toBe(404)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/kvm/displays/guid1`)
      req.flush(null, mockError)
    })
  })

  describe('setDisplaySelection', () => {
    it('should update display selection for a device', () => {
      const payload = { displayIndex: 2 }
      const mockResponse = { success: true }

      service.setDisplaySelection('guid1', payload).subscribe((response) => {
        expect(response).toEqual(mockResponse)
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/kvm/displays/guid1`)
      expect(req.request.method).toBe('PUT')
      expect(req.request.body).toEqual(payload)
      req.flush(mockResponse)
    })

    it('should handle errors', () => {
      const payload = { displayIndex: 3 }
      const mockError = { status: 400, statusText: 'Bad Request' }

      service.setDisplaySelection('guid1', payload).subscribe({
        error: (error) => {
          expect(error.status).toBe(400)
        }
      })

      const req = httpMock.expectOne(`${mockEnvironment.mpsServer}/api/v1/amt/kvm/displays/guid1`)
      req.flush(null, mockError)
    })
  })
})
