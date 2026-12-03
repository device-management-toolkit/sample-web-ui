/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSpyObj, type SpyObj } from '../../../test-helpers'
import { ComponentFixture, TestBed } from '@angular/core/testing'

import { GeneralComponent } from './general.component'
import { ActivatedRoute } from '@angular/router'
import { of, Subject, throwError } from 'rxjs'
import { Device, DeviceInfo } from '../../../models/models'
import { DevicesService } from '../devices.service'
import { provideTranslateService } from '@ngx-translate/core'
import { By } from '@angular/platform-browser'

describe('GeneralComponent', () => {
  let component: GeneralComponent
  let fixture: ComponentFixture<GeneralComponent>
  let devicesServiceSpy: SpyObj<DevicesService>

  const managedDevice: Device = {
    hostname: '192.168.10.86',
    friendlyName: 'amt18-NUC14RVH',
    icon: 1,
    connectionStatus: true,
    guid: '548722af-4247-b42f-f677-88aedd665a00',
    tags: [],
    mpsInstance: '',
    mpsusername: '',
    tenantId: '',
    dnsSuffix: ''
  }
  const reportedInfo: DeviceInfo = {
    fwVersion: '18.1.18',
    fwBuild: '2724',
    fwSku: '16392',
    currentMode: 'admin control mode',
    features: 'AMT Pro Corporate',
    ipAddress: '192.168.10.86',
    lastSynced: '2026-11-30T23:16:53.005490913Z' as unknown as Date,
    cpuModel: 'Intel(R) Core(TM) Ultra 5 135H',
    osDistro: 'Ubuntu 26.04.1 LTS',
    certHashes: ['43df5774b03e7fef5fe40d931a7bedf1bb2e6b42738c4e6d3841103d3aa7f339'],
    meNetwork: { wired: { ipAddress: '192.168.10.86', macAddress: '88:ae:dd:66:5a:00', linkStatus: 'up' } }
  }

  beforeEach(() => {
    devicesServiceSpy = createSpyObj('DevicesService', [
      'getDevices',
      'getDevice',
      'updateDevice',
      'getTags',
      'getPowerState',
      'getAMTVersion',
      'getAMTFeatures',
      'getAMTFeaturesCached',
      'getDeviceShared',
      'getGeneralSettings',
      'PowerStates',
      'sendPowerAction',
      'bulkPowerAction',
      'sendDeactivate',
      'sendBulkDeactivate',
      'getWsmanOperations',
      'featuresChanges',
      'setAmtFeatures'
    ])
    const amtFeaturesResponse = {
      userConsent: 'ALL',
      KVM: true,
      SOL: true,
      IDER: true,
      redirection: true,
      optInState: 1,
      kvmAvailable: true,
      httpsBootSupported: true,
      ocr: true,
      winREBootSupported: true,
      localPBABootSupported: true,
      rpe: true,
      rpeSupported: true,
      pbaBootFilesPath: [],
      winREBootFilesPath: {
        instanceID: '',
        biosBootString: '',
        bootString: ''
      }
    }
    devicesServiceSpy.getAMTFeatures.mockReturnValue(of(amtFeaturesResponse))
    devicesServiceSpy.getAMTFeaturesCached.mockReturnValue(of(amtFeaturesResponse))
    devicesServiceSpy.featuresChanges.mockReturnValue(of(null))
    devicesServiceSpy.getGeneralSettings.mockReturnValue(of({}))
    devicesServiceSpy.getAMTVersion.mockReturnValue(of(['']))
    devicesServiceSpy.getDeviceShared.mockReturnValue(
      of({
        ...managedDevice,
        id: 'record-id-1',
        createdDate: '2026-05-26T12:00:00Z',
        lastUpdated: '2026-06-19T09:30:00Z',
        connectionType: 'CIRA',
        productType: 'vPro'
      } as Device)
    )
    TestBed.configureTestingModule({
      imports: [GeneralComponent],
      providers: [
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { params: of({ id: 1 }) } },
        { provide: DevicesService, useValue: devicesServiceSpy }
      ]
    })

    fixture = TestBed.createComponent(GeneralComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should show warning when feature is enabled but redirection is false', () => {
    component.amtEnabledFeatures().get('enableKVM')?.setValue(true)
    component.amtEnabledFeatures().get('redirection')?.setValue(false)
    fixture.changeDetectorRef.markForCheck()
    fixture.detectChanges()
    fixture.detectChanges()
    const icons = fixture.debugElement.queryAll(By.css('mat-icon'))
    const hasWarning = icons.some((el) => el.nativeElement.textContent.trim() === 'warning')
    expect(hasWarning).toBe(true)
  })

  it('should show the RPE checkbox when supported', () => {
    component.amtEnabledFeatures().get('rpeSupported')?.setValue(true)
    fixture.changeDetectorRef.markForCheck()
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('mat-checkbox[formControlName="rpe"]')).not.toBeNull()
  })

  it('should hide the RPE checkbox when unsupported', () => {
    component.amtEnabledFeatures().get('rpeSupported')?.setValue(false)
    fixture.changeDetectorRef.markForCheck()
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('mat-checkbox[formControlName="rpe"]')).toBeNull()
  })

  it('should not show warning when redirection is true', () => {
    component.amtEnabledFeatures().get('enableKVM')?.setValue(true)
    component.amtEnabledFeatures().get('redirection')?.setValue(true)
    fixture.detectChanges()
    const icons = fixture.debugElement.queryAll(By.css('mat-icon'))
    const hasWarning = icons.some((el) => el.nativeElement.textContent.trim() === 'warning')
    expect(hasWarning).toBe(false)
  })

  it('should not show warning when no features are enabled', () => {
    component.amtEnabledFeatures().get('enableKVM')?.setValue(false)
    component.amtEnabledFeatures().get('enableSOL')?.setValue(false)
    component.amtEnabledFeatures().get('enableIDER')?.setValue(false)
    component.amtEnabledFeatures().get('redirection')?.setValue(false)
    fixture.changeDetectorRef.markForCheck()
    fixture.detectChanges()
    fixture.detectChanges()
    const icons = fixture.debugElement.queryAll(By.css('mat-icon'))
    const hasWarning = icons.some((el) => el.nativeElement.textContent.trim() === 'warning')
    expect(hasWarning).toBe(false)
  })

  it('should report isRedirectionRequired when any feature is enabled', () => {
    component.amtEnabledFeatures().get('enableKVM')?.setValue(true)
    component.amtEnabledFeatures().get('enableSOL')?.setValue(false)
    component.amtEnabledFeatures().get('enableIDER')?.setValue(false)
    expect(component.isRedirectionRequired).toBe(true)
  })

  it('should not require redirection when no features are enabled', () => {
    component.amtEnabledFeatures().get('enableKVM')?.setValue(false)
    component.amtEnabledFeatures().get('enableSOL')?.setValue(false)
    component.amtEnabledFeatures().get('enableIDER')?.setValue(false)
    expect(component.isRedirectionRequired).toBe(false)
  })

  it('should call setAmtFeatures when Enable button is clicked', () => {
    devicesServiceSpy.setAmtFeatures = vi.fn().mockReturnValue(of({}))
    component.amtEnabledFeatures().get('enableKVM')?.setValue(true)
    component.amtEnabledFeatures().get('redirection')?.setValue(false)
    fixture.changeDetectorRef.markForCheck()
    fixture.detectChanges()
    fixture.detectChanges()
    const enableButton = fixture.debugElement.query(By.css('button'))
    enableButton.triggerEventHandler('click', null)
    expect(devicesServiceSpy.setAmtFeatures).toHaveBeenCalled()
  })

  it('shows ISM redirection warning text for ISM systems', () => {
    fixture.componentRef.setInput('isISM', true)
    component.amtEnabledFeatures().get('enableKVM')?.setValue(true)
    component.amtEnabledFeatures().get('redirection')?.setValue(false)
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toContain('general.redirectionWarningISM.value')
    expect(fixture.nativeElement.textContent).not.toContain('general.redirectionWarning.value')
  })

  it('shows standard redirection warning text for non-ISM systems', () => {
    fixture.componentRef.setInput('isISM', false)
    component.amtEnabledFeatures().get('enableKVM')?.setValue(true)
    component.amtEnabledFeatures().get('redirection')?.setValue(false)
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toContain('general.redirectionWarning.value')
    expect(fixture.nativeElement.textContent).not.toContain('general.redirectionWarningISM.value')
  })

  it('sends remoteErase from the loaded features, not the default', () => {
    devicesServiceSpy.setAmtFeatures = vi.fn().mockReturnValue(of({}))
    component.setAmtFeatures()
    expect(devicesServiceSpy.setAmtFeatures).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ rpe: true })
    )
  })

  it('should update only feature loading state while setAmtFeatures is in flight', () => {
    const response$ = new Subject<any>()
    devicesServiceSpy.setAmtFeatures.mockReturnValue(response$)
    const loadingBefore = component.isLoading()

    component.setAmtFeatures()

    expect(component.isUpdatingFeatures()).toBe(true)
    expect(component.isLoading()).toBe(loadingBefore)

    response$.next({ redirection: true, status: 'ok' })
    response$.complete()

    expect(component.isUpdatingFeatures()).toBe(false)
    expect(component.isLoading()).toBe(loadingBefore)
  })

  it('keeps summary loading state independent from feature update state', () => {
    const response$ = new Subject<any>()
    devicesServiceSpy.setAmtFeatures.mockReturnValue(response$)

    component.isLoading.set(false)
    component.setAmtFeatures()

    expect(component.isLoading()).toBe(false)
    expect(component.isUpdatingFeatures()).toBe(true)

    response$.next({ redirection: true, status: 'ok' })
    response$.complete()

    expect(component.isLoading()).toBe(false)
    expect(component.isUpdatingFeatures()).toBe(false)
  })

  it('keeps feature loading state true until the last overlapping update completes', () => {
    const firstResponse$ = new Subject<any>()
    const secondResponse$ = new Subject<any>()
    devicesServiceSpy.setAmtFeatures.mockReturnValueOnce(firstResponse$).mockReturnValueOnce(secondResponse$)

    component.setAmtFeatures()
    component.setAmtFeatures()

    expect(component.isUpdatingFeatures()).toBe(true)

    firstResponse$.next({ redirection: true, status: 'ok' })
    firstResponse$.complete()

    expect(component.isUpdatingFeatures()).toBe(true)

    secondResponse$.next({ redirection: true, status: 'ok' })
    secondResponse$.complete()

    expect(component.isUpdatingFeatures()).toBe(false)
  })

  it('keeps tracking an in-flight feature update after destroy until it completes', () => {
    const response$ = new Subject<any>()
    devicesServiceSpy.setAmtFeatures.mockReturnValue(response$)

    component.setAmtFeatures()

    expect(component.isUpdatingFeatures()).toBe(true)

    component.ngOnDestroy()

    expect(component.isUpdatingFeatures()).toBe(true)

    response$.next({ redirection: true, status: 'ok' })
    response$.complete()

    expect(component.isUpdatingFeatures()).toBe(false)
  })

  describe('device information card', () => {
    const card = (): HTMLElement | null => fixture.nativeElement.querySelector('[data-cy="deviceInfoCard"]')

    it('stays hidden when the device reported no details', () => {
      expect(devicesServiceSpy.getDeviceShared).toHaveBeenCalled()
      expect(card()).toBeNull()
    })

    it('shows everything the device reported, grouped like the discovered pane', () => {
      component.device.set({ ...managedDevice, deviceInfo: reportedInfo })
      fixture.detectChanges()

      expect(component.deviceInfoSections().map((s) => s.title)).toEqual([
        'devices.discoveredPane.sectionPlatform.value',
        'devices.discoveredPane.sectionAmt.value',
        'devices.discoveredPane.sectionOs.value',
        'devices.discoveredPane.sectionNetwork.value'
      ])
      const amt = component.deviceInfoSections()[1]
      // Product type and control mode use the devices table's labels.
      expect(amt.rows).toContainEqual({
        label: 'devices.discoveredPane.productType.value',
        value: 'vPro',
        mono: undefined
      })
      expect(amt.rows).toContainEqual({
        label: 'devices.discoveredPane.currentMode.value',
        value: { key: 'devices.controlMode.acm.value' },
        mono: undefined
      })
      const text = card()?.textContent ?? ''
      expect(text).toContain('Intel(R) Core(TM) Ultra 5 135H')
      expect(text).toContain('88:ae:dd:66:5a:00')
      expect(card()?.querySelector('[data-cy="discoveredPaneCertHashes"]')).toBeTruthy()
      // One card per section, like the AMT cards above.
      expect(card()?.querySelectorAll('mat-card').length).toBe(4)
      // Formatted like the discovered pane, with plain spaces so it copies cleanly.
      const synced = card()?.querySelector('mat-card-subtitle')?.textContent ?? ''
      expect(synced).toContain('2026')
      expect(synced).not.toMatch(/[\u202F]/)
    })

    it('follows deviceId: clears the previous device and ignores its late response', () => {
      const first = new Subject<Device>()
      const second = new Subject<Device>()
      devicesServiceSpy.getDeviceShared.mockImplementation((id: string) => (id === 'a' ? first : second))
      const reused = TestBed.createComponent(GeneralComponent)
      reused.componentRef.setInput('deviceId', 'a')
      reused.detectChanges()
      reused.componentRef.setInput('deviceId', 'b')
      reused.detectChanges()
      first.next({ ...managedDevice, guid: 'a', deviceInfo: reportedInfo })
      expect(reused.componentInstance.device()).toBeNull()
      second.next({ ...managedDevice, guid: 'b', deviceInfo: reportedInfo })
      expect(reused.componentInstance.device()?.guid).toBe('b')
    })

    it('stays hidden and keeps the page working when loading the device fails', () => {
      devicesServiceSpy.getDeviceShared.mockReturnValue(throwError(() => new Error('boom')))
      const failed = TestBed.createComponent(GeneralComponent)
      failed.detectChanges()
      expect(failed.componentInstance.device()).toBeNull()
      expect(failed.nativeElement.querySelector('[data-cy="deviceInfoCard"]')).toBeNull()
      expect(failed.componentInstance.isLoading()).toBe(false)
    })
  })

  it('reads connection and product type from the loaded device record', () => {
    component.device.set({
      ...managedDevice,
      id: 'record-id-2',
      connectionType: 'Direct',
      deviceInfo: { fwSku: '16400' }
    } as Device)

    expect(component.connectionType()).toBe('Direct')
    expect(component.productType()).toBe('ISM')
  })
})
