/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { createSpyObj, type SpyObj } from '../../../test-helpers'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { DevicesService } from '../devices.service'
import {
  DeviceToolbarComponent,
  POWER_DOWN_CHECK_INTERVAL_MS,
  POWER_READ_TIMEOUT_MS,
  POWER_WATCH_INTERVAL_MS,
  POWER_WATCH_TIMEOUT_MS
} from './device-toolbar.component'
import { ActivatedRoute, RouterModule } from '@angular/router'
import { EMPTY, NEVER, Subject, delay, of, throwError } from 'rxjs'
import { MatDialog } from '@angular/material/dialog'
import { BootDetails, Device, PowerState } from '../../../models/models'
import { EventEmitter } from '@angular/core'
import { environment } from '../../../environments/environment'
import { MatSnackBar } from '@angular/material/snack-bar'
import { provideTranslateService } from '@ngx-translate/core'
import SnackbarDefaults from '../../shared/config/snackBarDefault'

describe('DeviceToolbarComponent', () => {
  let component: DeviceToolbarComponent
  let fixture: ComponentFixture<DeviceToolbarComponent>
  let sendPowerActionSpy: MockInstance
  let getDeviceSpy: MockInstance
  let sendDeactivateSpy: MockInstance
  let devicesService: SpyObj<DevicesService>
  let snackBar: SpyObj<MatSnackBar>

  const isCloudMode = environment.cloud

  beforeEach(async () => {
    // Create a spy for the snackBar service
    snackBar = createSpyObj('MatSnackBar', ['open'])

    devicesService = createSpyObj('DevicesService', [
      'sendPowerAction',
      'getDevice',
      'sendDeactivate',
      'getPowerState',
      'getPowerStateCached',
      'getAMTFeatures',
      'getAMTFeaturesCached',
      'getAMTVersion',
      'featuresChanges'
    ])
    devicesService.featuresChanges.mockReturnValue(of(null))
    devicesService.deviceState = new EventEmitter<number>()

    devicesService.TargetOSMap = { 0: 'Unknown' } as any
    sendPowerActionSpy = devicesService.sendPowerAction.mockReturnValue(
      of({
        Body: {
          ReturnValueStr: 'NOT_READY'
        }
      })
    )

    devicesService.getPowerState.mockReturnValue(of({ powerstate: 2 }))
    devicesService.getPowerStateCached.mockReturnValue(of({ powerstate: 2 }))
    const mockAMTFeatures = {
      userConsent: 'None',
      ocr: true,
      httpsBootSupported: true,
      kvm: true,
      sol: true,
      ider: true,
      redirection: true,
      optInState: 1,
      kvmAvailable: true,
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
    } as any
    devicesService.getAMTFeatures.mockReturnValue(of(mockAMTFeatures))
    devicesService.getAMTFeaturesCached.mockReturnValue(of(mockAMTFeatures))
    getDeviceSpy = devicesService.getDevice.mockReturnValue(of({ guid: 'guid' } as any))
    sendDeactivateSpy = devicesService.sendDeactivate.mockReturnValue(of({ status: 'SUCCESS' }))
    devicesService.getAMTVersion.mockReturnValue(
      of({
        AMT_SetupAndConfigurationService: {
          response: { ProvisioningMode: 1 } // Default to ACM mode
        }
      })
    )
    devicesService.device = new Subject<Device>()

    TestBed.configureTestingModule({
      imports: [
        RouterModule,
        DeviceToolbarComponent
      ],
      providers: [
        provideTranslateService(),
        { provide: DevicesService, useValue: devicesService },
        { provide: MatSnackBar, useValue: snackBar },
        {
          provide: ActivatedRoute,
          useValue: {
            params: of({ id: 'guid' })
          }
        }
      ]
    })

    fixture = TestBed.createComponent(DeviceToolbarComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('deviceId', 'guid')

    fixture.detectChanges()
  })

  afterEach(() => {
    environment.cloud = isCloudMode
    TestBed.resetTestingModule()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
    expect(getDeviceSpy).toHaveBeenCalledWith('guid')
  })

  it('should send power action', () => {
    fixture.componentRef.setInput('deviceId', 'guid')
    component.sendPowerAction(4)

    fixture.detectChanges()

    expect(sendPowerActionSpy).toHaveBeenCalledWith('guid', 4, false, {})
    fixture.detectChanges()
    expect(component.isLoading()()).toBe(false)
  })

  it('should fetch power state using cached API on initial load', () => {
    expect(devicesService.getPowerStateCached).toHaveBeenCalledWith('guid')
    expect(devicesService.getPowerState).not.toHaveBeenCalled()
  })

  it('should fetch power state using non-cached API on refresh', () => {
    devicesService.getPowerState.mockClear()
    devicesService.getPowerStateCached.mockClear()

    component.refreshPowerState()

    expect(devicesService.getPowerState).toHaveBeenCalledWith('guid')
    expect(devicesService.getPowerStateCached).not.toHaveBeenCalled()
  })

  it('should show snackbar and reset loading state when refresh power state fails', () => {
    devicesService.getPowerState.mockReturnValue(throwError(() => new Error('Network error')))

    component.refreshPowerState()

    expect(snackBar.open).toHaveBeenCalled()
    expect(component.isLoading()()).toBe(false)
  })

  it('should navigate to device', async () => {
    fixture.componentRef.setInput('deviceId', '12345-pokli-456772')
    const routerSpy = vi.spyOn(component.router, 'navigate').mockImplementation((() => undefined) as any)
    await component.navigateTo('guid')
    expect(routerSpy).toHaveBeenCalledWith([`/devices/${component.deviceId()}/guid`])
  })

  it('should navigate to devices', async () => {
    fixture.componentRef.setInput('deviceId', '12345-pokli-456772')

    const routerSpy = vi.spyOn(component.router, 'navigate').mockImplementation((() => undefined) as any)
    vi.spyOn(component.router, 'url', 'get').mockReturnValue(`/devices/${component.deviceId()}`)
    await component.navigateTo('devices')
    expect(routerSpy).toHaveBeenCalledWith(['/devices'])
  })

  it('should send deactivate action', async () => {
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(true), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
    const navigateToSpy = vi.spyOn(component, 'navigateTo').mockResolvedValue()

    component.sendDeactivate()
    await fixture.whenStable()

    expect(dialogSpy).toHaveBeenCalled()
    expect(dialogRefSpyObj.afterClosed).toHaveBeenCalled()
    expect(sendDeactivateSpy).toHaveBeenCalledWith(component.deviceId())
    expect(snackBar.open).toHaveBeenCalledWith('devices.deactivation.value', undefined, SnackbarDefaults.defaultSuccess)
    expect(navigateToSpy).toHaveBeenCalledWith('devices')
    expect(component.isLoading()()).toBe(false)
  })

  it('should show an error when deactivate fails', async () => {
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(true), close: null })
    vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
    const navigateToSpy = vi.spyOn(component, 'navigateTo').mockResolvedValue()
    sendDeactivateSpy.mockReturnValueOnce(throwError(() => ({ error: 'Error' })))

    component.sendDeactivate()
    await fixture.whenStable()

    expect(sendDeactivateSpy).toHaveBeenCalledWith(component.deviceId())
    expect(snackBar.open).toHaveBeenCalledWith(
      'devices.errorDeactivation.value',
      undefined,
      SnackbarDefaults.defaultError
    )
    expect(navigateToSpy).not.toHaveBeenCalled()
    expect(component.isLoading()()).toBe(false)
  })

  it('should open PBABootDialogComponent and send filtered PBA sources', () => {
    const pbaSources = [
      {
        biosBootString: 'PBA1',
        bootString: 'OemPba.efi',
        elementName: '',
        failThroughSupported: 0,
        instanceID: 'PBA1',
        structuredBootString: '',
        description: 'PBA Boot'
      },
      {
        biosBootString: 'Other',
        bootString: 'Other.efi',
        elementName: '',
        failThroughSupported: 0,
        instanceID: 'Other',
        structuredBootString: '',
        description: 'Other Boot'
      }
    ]
    devicesService.getBootSources = vi.fn().mockReturnValue(of(pbaSources))
    devicesService.getAMTVersion.mockReturnValue(
      of({ AMT_SetupAndConfigurationService: { response: { ProvisioningMode: 1 } } })
    )
    const dialogRefSpyObj = createSpyObj({
      afterClosed: of({ bootPath: 'OemPba.efi', enforceSecureBoot: true }),
      close: null
    })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
    const executeAuthSpy = vi.spyOn(component, 'executeAuthorizedPowerAction').mockImplementation(() => undefined)
    component.performPBABoot(107)
    expect(devicesService.getBootSources).toHaveBeenCalledWith('guid')
    expect(dialogSpy).toHaveBeenCalledWith(expect.any(Function), {
      width: '400px',
      disableClose: false,
      data: {
        pbaBootFilesPath: [
          {
            biosBootString: 'PBA1',
            bootString: 'OemPba.efi',
            elementName: '',
            failThroughSupported: 0,
            instanceID: 'PBA1',
            structuredBootString: '',
            description: 'PBA Boot'
          }
        ],
        action: 107,
        isCCM: false
      }
    })
    expect(dialogRefSpyObj.afterClosed).toHaveBeenCalled()
    expect(executeAuthSpy).toHaveBeenCalledWith(107, false, { bootPath: 'OemPba.efi', enforceSecureBoot: true })
  })

  it('should call executeAuthorizedPowerAction for WinRE without boot details', () => {
    const executeAuthSpy = vi.spyOn(component, 'executeAuthorizedPowerAction').mockImplementation(() => undefined)
    component.performWinREBoot(109)
    expect(executeAuthSpy).toHaveBeenCalledWith(109, false, { enforceSecureBoot: true })
  })
  it('should have OCR power option in non-cloud mode', () => {
    environment.cloud = false
    component.isCloudMode = false

    component.ngOnInit()

    const ocrOption = component.powerOptions()!.find((option: { action: number }) => option.action === 105)
    expect(ocrOption).toBeTruthy()
    expect(ocrOption?.label).toBe('powerOptions.resetToHTTPSBoot.value')
  })

  it('should open HttpbootDetailComponent dialog in non-cloud mode', () => {
    environment.cloud = false
    component.isCloudMode = false

    const dialogRefSpyObj = createSpyObj({ afterClosed: of(null), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

    component.performHTTPBoot(105)

    expect(dialogSpy).toHaveBeenCalledWith(expect.any(Function), {
      width: '400px',
      disableClose: false,
      data: { isCCM: false }
    })
    expect(dialogRefSpyObj.afterClosed).toHaveBeenCalled()
  })

  it('should process authorized power action for OCR with boot details', () => {
    environment.cloud = false
    component.isCloudMode = false

    const bootDetails: BootDetails = {
      url: 'http://example.com/boot.iso',
      username: 'user',
      password: 'pass',
      enforceSecureBoot: true
    }
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(bootDetails), close: null })
    vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

    const executeAuthSpy = vi.spyOn(component, 'executeAuthorizedPowerAction').mockImplementation(() => undefined)

    component.performHTTPBoot(105)

    expect(executeAuthSpy).toHaveBeenCalledWith(105, false, bootDetails)
  })

  it('should pass isCCM true to HTTPBootDialog when device is in CCM mode (ProvisioningMode 4)', () => {
    devicesService.getAMTVersion.mockReturnValue(
      of({ AMT_SetupAndConfigurationService: { response: { ProvisioningMode: 4 } } })
    )

    const dialogRefSpyObj = createSpyObj({ afterClosed: of(null), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

    component.performHTTPBoot(105)

    expect(dialogSpy).toHaveBeenCalledWith(expect.any(Function), {
      width: '400px',
      disableClose: false,
      data: { isCCM: true }
    })
  })

  it('should still open HTTPBootDialog with isCCM false when getAMTVersion fails', () => {
    devicesService.getAMTVersion.mockReturnValue(throwError(() => new Error('Network error')))

    const dialogRefSpyObj = createSpyObj({ afterClosed: of(null), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

    component.performHTTPBoot(105)

    expect(dialogSpy).toHaveBeenCalledWith(expect.any(Function), {
      width: '400px',
      disableClose: false,
      data: { isCCM: false }
    })
  })

  it('should still open PBABootDialog with isCCM false when getAMTVersion fails but boot sources succeed', () => {
    devicesService.getAMTVersion.mockReturnValue(throwError(() => new Error('Network error')))

    const pbaSources = [
      {
        biosBootString: 'PBA1',
        bootString: 'OemPba.efi',
        elementName: '',
        failThroughSupported: 0,
        instanceID: 'PBA1',
        structuredBootString: ''
      }
    ]
    devicesService.getBootSources = vi.fn().mockReturnValue(of(pbaSources))
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(null), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

    component.performPBABoot(107)

    expect(dialogSpy).toHaveBeenCalledWith(expect.any(Function), {
      width: '400px',
      disableClose: false,
      data: {
        pbaBootFilesPath: pbaSources,
        action: 107,
        isCCM: false
      }
    })
  })

  it('should pass isCCM true to PBABootDialog when device is in CCM mode (ProvisioningMode 4)', () => {
    devicesService.getAMTVersion.mockReturnValue(
      of({ AMT_SetupAndConfigurationService: { response: { ProvisioningMode: 4 } } })
    )

    const pbaSources = [
      {
        biosBootString: 'PBA1',
        bootString: 'OemPba.efi',
        elementName: '',
        failThroughSupported: 0,
        instanceID: 'PBA1',
        structuredBootString: ''
      }
    ]
    devicesService.getBootSources = vi.fn().mockReturnValue(of(pbaSources))
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(null), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

    component.performPBABoot(107)

    expect(dialogSpy).toHaveBeenCalledWith(expect.any(Function), {
      width: '400px',
      disableClose: false,
      data: {
        pbaBootFilesPath: pbaSources,
        action: 107,
        isCCM: true
      }
    })
  })

  describe('power state', () => {
    const ON = 'deviceToolbar.power.on.value'
    const SLEEP = 'deviceToolbar.power.sleep.value'
    const OFF = 'deviceToolbar.power.off.value'
    const RESTARTING = 'deviceToolbar.power.restarting.value'
    const PENDING = 'deviceToolbar.power.pending.value'
    const UNREACHABLE = 'deviceToolbar.power.unreachable.value'
    const SLEEP_UNCONFIRMED = 'deviceToolbar.power.sleepUnconfirmed.value'
    // Literal values on purpose, so a changed constant fails the tests.
    const BLUE = '#1e88e5'
    const RESTART_MIN = 40_000
    const SOFT_RESTART_DOWN = 60_000
    const SOFT_RESTART_MIN = 100_000
    type Read = PowerState | 'fail' | 'empty'

    // Each getPowerState call takes the next reading; the last one repeats.
    const queueReads = (...reads: Read[]): void => {
      devicesService.getPowerState.mockImplementation(() => {
        const read = reads.length > 1 ? reads.shift() : reads[0]
        if (read === 'fail') return throwError(() => new Error('Gateway Timeout'))
        if (read === 'empty') return EMPTY
        return of(read)
      })
    }

    const sendAccepted = (action: number): void => {
      component.isCloudMode = false
      sendPowerActionSpy.mockReturnValue(of({ ReturnValue: 0, ReturnValueStr: 'SUCCESS' }))
      devicesService.getPowerState.mockClear()
      component.executePowerAction(action)
    }

    const tick = (reads = 1): void => {
      vi.advanceTimersByTime(POWER_WATCH_INTERVAL_MS * reads)
    }

    const runPastDeadline = (): void => {
      vi.advanceTimersByTime(POWER_WATCH_TIMEOUT_MS + POWER_WATCH_INTERVAL_MS)
    }

    // Over 10 minutes: no reads at all while the button shows on; at most the 30 s down-check while asleep or off.
    const expectIdleReads = (): void => {
      devicesService.getPowerState.mockClear()
      const windowMs = 10 * 60_000
      vi.advanceTimersByTime(windowMs)
      const down = component.powerState() === SLEEP || component.powerState() === OFF
      expect(devicesService.getPowerState.mock.calls.length).toBeLessThanOrEqual(
        down ? windowMs / POWER_DOWN_CHECK_INTERVAL_MS : 0
      )
    }

    // The action has ended: the button shows AMT's state again, without pulsing, and the watch has stopped.
    const expectEnded = (color: string): void => {
      expect(component.powerActionInProgress()).toBe(false)
      expect(component.powerColor()).toBe(color)
      expectIdleReads()
    }

    beforeEach(() => {
      vi.useFakeTimers()
      // Recreate the component so the timers it starts in ngOnInit also run on the fake clock.
      fixture.destroy()
      fixture = TestBed.createComponent(DeviceToolbarComponent)
      component = fixture.componentInstance
      fixture.componentRef.setInput('deviceId', 'guid')
      fixture.detectChanges()
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('maps AMT readings to button states', () => {
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 2 })).toBe(ON)
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 2, osPowerSavingState: 2 })).toBe(ON)
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 2, osPowerSavingState: 3 })).toBe(SLEEP)
      // MPS (cloud) spells the field OSPowerSavingState.
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 2, OSPowerSavingState: 3 })).toBe(SLEEP)
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 2, OSPowerSavingState: 2 })).toBe(ON)
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 3 })).toBe(SLEEP)
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 4 })).toBe(SLEEP)
      for (const powerstate of [
        5,
        6,
        7,
        8,
        9,
        12,
        13
      ]) {
        expect(DeviceToolbarComponent.powerStateLabel({ powerstate })).toBe(OFF)
      }
      // These say nothing about power, so they must never change the button.
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 0 })).toBeNull()
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 1 })).toBeNull()
      expect(DeviceToolbarComponent.powerStateLabel(null)).toBeNull()
      expect(DeviceToolbarComponent.powerStateLabel({} as PowerState)).toBeNull()
      // A value sent as text maps the same way; garbage says nothing.
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: '2' } as unknown as PowerState)).toBe(ON)
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: '4' } as unknown as PowerState)).toBe(SLEEP)
      expect(DeviceToolbarComponent.powerStateLabel({ powerstate: 'x' } as unknown as PowerState)).toBeNull()
    })

    it('shows the colour of the state AMT reported', () => {
      component.powerState.set(ON)
      expect(component.powerColor()).toBe('green')
      component.powerState.set(SLEEP)
      expect(component.powerColor()).toBe('yellow')
      component.powerState.set(OFF)
      expect(component.powerColor()).toBe('red')
      component.powerState.set('Unknown')
      expect(component.powerColor()).toBe('gray')
    })

    it('does not read the power state while the device is on and idle (#3735)', () => {
      devicesService.getPowerState.mockClear()
      vi.advanceTimersByTime(10 * 60_000)
      expect(devicesService.getPowerState).not.toHaveBeenCalled()
      expect(component.powerState()).toBe(ON)
    })

    describe('as soon as AMT accepts the action', () => {
      it.each([
        5,
        10,
        101,
        105,
        107,
        109,
        202,
        400
      ])('turns Reset / Power Cycle / reset-to action %i red', (action) => {
        queueReads({ powerstate: 2 })
        sendAccepted(action)

        expect(component.powerColor()).toBe('red')
        expect(component.powerLabel()).toBe(RESTARTING)
        expect(component.powerActionInProgress()).toBe(true)
      })

      it('turns Sleep yellow', () => {
        queueReads({ powerstate: 2 })
        sendAccepted(4)

        expect(component.powerColor()).toBe('yellow')
        expect(component.powerLabel()).toBe(SLEEP)
        expect(component.powerActionInProgress()).toBe(true)
      })

      it.each([
        14,
        7,
        8,
        12,
        2,
        100,
        401
      ])('turns action %i blue', (action) => {
        queueReads({ powerstate: 2 })
        sendAccepted(action)

        expect(component.powerColor()).toBe(BLUE)
        expect(component.powerActionInProgress()).toBe(true)
      })

      it.each([
        4,
        5,
        7,
        8,
        10,
        12,
        14
      ])('does not read AMT yet for action %i, and keeps its last reading', (action) => {
        queueReads({ powerstate: 2 })
        sendAccepted(action)

        expect(devicesService.getPowerState).not.toHaveBeenCalled()
        expect(component.powerState()).toBe(ON)
        expect(component.powerStateNote()).toBe(PENDING)
      })
    })

    describe('on the button itself', () => {
      const button = (): HTMLElement =>
        fixture.nativeElement.querySelector('button[aria-label="deviceToolbar.power.refreshAriaLabel.value"]')

      it('pulses blue while waiting, then shows the result', () => {
        queueReads({ powerstate: 2 }, { powerstate: 8 })
        sendAccepted(8)
        fixture.detectChanges()

        expect(button().style.color).toBe(BLUE)
        expect(button().classList).toContain('power-pending')
        expect(button().getAttribute('aria-busy')).toBe('true')

        tick(2)
        fixture.detectChanges()

        expect(button().style.color).toBe('red')
        expect(button().classList).not.toContain('power-pending')
        expect(button().getAttribute('aria-busy')).toBe('false')
      })

      it('shows a restart solid red, then green', () => {
        queueReads({ powerstate: 2 })
        sendAccepted(10)
        fixture.detectChanges()

        expect(button().style.color).toBe('red')
        expect(button().classList).not.toContain('power-pending')
        expect(button().getAttribute('aria-busy')).toBe('true')

        vi.advanceTimersByTime(RESTART_MIN)
        fixture.detectChanges()

        expect(button().style.color).toBe('green')
        expect(button().getAttribute('aria-busy')).toBe('false')
      })

      it('shows Sleep solid yellow', () => {
        queueReads({ powerstate: 2 })
        sendAccepted(4)
        fixture.detectChanges()

        expect(button().style.color).toBe('yellow')
        expect(button().classList).not.toContain('power-pending')
      })
    })

    it('reads in the background', () => {
      queueReads({ powerstate: 2 })
      sendAccepted(7)
      tick()

      expect(devicesService.getPowerState).toHaveBeenCalledWith('guid', { background: true })
    })

    describe('Reset and Power Cycle', () => {
      it('stay red while AMT reports on through the reboot, and turn green after 40 s', () => {
        // Seen on a real device: AMT reported on during the whole reboot.
        queueReads({ powerstate: 2 })
        sendAccepted(10)

        vi.advanceTimersByTime(RESTART_MIN - 1)
        expect(component.powerColor()).toBe('red')
        expect(component.powerState()).toBe(ON)

        vi.advanceTimersByTime(1)
        expect(component.powerStateNote()).toBeNull()
        expectEnded('green')
      })

      it('stay red while AMT drops out, and turn green when AMT answers "on" again', () => {
        // Seen on a real device: during the reboot AMT closed every connection (EOF, 504) for about 80 s.
        queueReads(...Array<Read>(10).fill('fail'), { powerstate: 2 })
        sendAccepted(10)

        tick(10)
        expect(component.powerColor()).toBe('red')
        expect(component.powerStateNote()).toBe(UNREACHABLE)

        tick()
        expectEnded('green')
      })

      it('stay red when AMT reports the device off during a Power Cycle, then turn green after 60 s', () => {
        queueReads({ powerstate: 2 }, { powerstate: 9 }, 'fail', { powerstate: 2 })
        sendAccepted(5)

        tick(4)
        expect(component.powerColor()).toBe('red')
        expect(component.powerState()).toBe(ON)

        vi.advanceTimersByTime(RESTART_MIN - 4 * POWER_WATCH_INTERVAL_MS)
        expectEnded('green')
      })

      it('stay red past the deadline while AMT cannot be read, and turn green when it answers "on"', () => {
        queueReads('fail')
        sendAccepted(5)

        runPastDeadline()

        expect(component.powerColor()).toBe('red')
        expect(component.powerActionInProgress()).toBe(false)
        expect(component.powerStateNote()).toBe(UNREACHABLE)

        queueReads({ powerstate: 2 })
        vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)
        expect(component.powerStateNote()).toBeNull()
        expectEnded('green')
      })
    })

    describe('Soft Reset', () => {
      it('pulses blue while the OS shuts down, turns red after 60 s, and green after 100 s', () => {
        // Measured on a real device: the OS went down 64 s and was up 95 s after a soft reset; AMT reported on throughout.
        queueReads({ powerstate: 2 })
        sendAccepted(14)

        vi.advanceTimersByTime(SOFT_RESTART_DOWN - 1)
        expect(component.powerColor()).toBe(BLUE)
        expect(component.powerPulsing()).toBe(true)

        vi.advanceTimersByTime(1)
        expect(component.powerColor()).toBe('red')
        expect(component.powerLabel()).toBe(RESTARTING)
        expect(component.powerPulsing()).toBe(false)

        vi.advanceTimersByTime(SOFT_RESTART_MIN - SOFT_RESTART_DOWN - 1)
        expect(component.powerColor()).toBe('red')

        vi.advanceTimersByTime(1)
        expectEnded('green')
      })

      it('turns red as soon as AMT stops answering', () => {
        queueReads({ powerstate: 2 }, 'fail', { powerstate: 2 })
        sendAccepted(14)

        tick()
        expect(component.powerColor()).toBe(BLUE)

        tick()
        expect(component.powerColor()).toBe('red')
      })

      it('turns red as soon as AMT reports the device off', () => {
        queueReads({ powerstate: 2 }, { powerstate: 8 }, { powerstate: 2 })
        sendAccepted(14)

        tick(2)
        expect(component.powerColor()).toBe('red')
      })

      it('turns red at 60 s even while a slow read spans that moment', () => {
        // Each read takes 30 s: they finish at 35 s and 70 s, none at 60 s.
        devicesService.getPowerState.mockImplementation(() => of({ powerstate: 2 }).pipe(delay(30_000)))
        sendAccepted(14)

        vi.advanceTimersByTime(SOFT_RESTART_DOWN - 1)
        expect(component.powerColor()).toBe(BLUE)

        vi.advanceTimersByTime(1)
        expect(component.powerColor()).toBe('red')
        expect(component.powerLabel()).toBe(RESTARTING)
      })

      it('stays red until AMT answers "on" again when it drops out past 100 s', () => {
        queueReads(...Array<Read>(21).fill('fail'), { powerstate: 2 })
        sendAccepted(14)

        tick(21)
        expect(component.powerColor()).toBe('red')

        tick()
        expectEnded('green')
      })
    })

    describe('Sleep', () => {
      it('stays yellow when AMT confirms the sleep, and turns green when AMT reports the wake', () => {
        queueReads({ powerstate: 2 }, { powerstate: 4 })
        sendAccepted(4)

        tick(2)
        expect(component.powerColor()).toBe('yellow')
        expect(component.powerActionInProgress()).toBe(false)
        expect(component.powerStateNote()).toBeNull()

        // Woken outside the UI: the 30 s down-check sees it.
        queueReads({ powerstate: 2 })
        vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)
        expect(component.powerColor()).toBe('green')
        expectIdleReads()
      })

      it('stays yellow for Modern Standby', () => {
        queueReads({ powerstate: 2, osPowerSavingState: 3 })
        sendAccepted(4)

        tick()

        expect(component.powerState()).toBe(SLEEP)
        expect(component.powerColor()).toBe('yellow')
        expect(component.powerActionInProgress()).toBe(false)
      })

      it('stays yellow while AMT does not answer, and turns green when it answers "on" again', () => {
        // Measured on a real device: while it slept every read failed (504 context deadline exceeded).
        queueReads({ powerstate: 2 }, 'fail', 'fail', 'fail', { powerstate: 2 })
        sendAccepted(4)

        tick(4)
        expect(component.powerColor()).toBe('yellow')
        expect(component.powerStateNote()).toBe(UNREACHABLE)

        tick()
        expect(component.powerStateNote()).toBeNull()
        expectEnded('green')
      })

      it('does not turn green on an "on" read before the device has slept', () => {
        queueReads({ powerstate: 2 }, { powerstate: 2 }, 'fail')
        sendAccepted(4)

        tick(3)

        expect(component.powerColor()).toBe('yellow')
        expect(component.powerActionInProgress()).toBe(true)
      })

      it('keeps checking after the deadline while the device sleeps, and turns green on the wake', () => {
        queueReads('fail')
        sendAccepted(4)
        runPastDeadline()
        expect(component.powerColor()).toBe('yellow')
        expect(component.powerActionInProgress()).toBe(false)

        // Still asleep: the slow check reads at most once per 30 s and keeps yellow.
        devicesService.getPowerState.mockClear()
        vi.advanceTimersByTime(5 * 60_000)
        expect(devicesService.getPowerState.mock.calls.length).toBeLessThanOrEqual(10)
        expect(devicesService.getPowerState.mock.calls.length).toBeGreaterThan(0)
        expect(component.powerColor()).toBe('yellow')
        expect(snackBar.open).not.toHaveBeenCalledWith(expect.anything(), undefined, SnackbarDefaults.defaultError)

        // Woken: AMT answers again.
        queueReads({ powerstate: 2 })
        vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)
        expectEnded('green')
      })

      it('stays yellow when AMT keeps answering "on" (it cannot see the sleep), without reading, until refreshed', () => {
        queueReads({ powerstate: 2 })
        sendAccepted(4)

        runPastDeadline()
        expect(component.powerColor()).toBe('yellow')
        expect(component.powerActionInProgress()).toBe(false)
        expect(component.powerStateNote()).toBe(SLEEP_UNCONFIRMED)

        devicesService.getPowerState.mockClear()
        vi.advanceTimersByTime(10 * 60_000)
        expect(devicesService.getPowerState).not.toHaveBeenCalled()
        expect(component.powerColor()).toBe('yellow')

        component.refreshPowerState()
        expect(component.powerColor()).toBe('green')
        expect(component.powerStateNote()).toBeNull()
      })

      it('is replaced by the next power action, which also stops the wake check', () => {
        queueReads('fail')
        sendAccepted(4)
        runPastDeadline()

        queueReads({ powerstate: 2 })
        sendAccepted(10)
        expect(component.powerColor()).toBe('red')

        vi.advanceTimersByTime(RESTART_MIN)
        expectEnded('green')
      })
    })

    describe('Power Off, Soft Off and Hibernate', () => {
      it.each([
        8,
        12,
        7
      ])('action %i stays blue while AMT reports on, then turns red on "off"', (action) => {
        queueReads({ powerstate: 2 }, { powerstate: 2 }, { powerstate: 8 })
        sendAccepted(action)

        tick(2)
        expect(component.powerColor()).toBe(BLUE)
        expect(component.powerStateNote()).toBe(PENDING)

        tick()
        expect(component.powerStateNote()).toBeNull()
        expectEnded('red')
      })

      it('turns green when the device is powered on outside the UI', () => {
        queueReads({ powerstate: 8 })
        sendAccepted(8)
        tick()
        expect(component.powerColor()).toBe('red')

        queueReads({ powerstate: 2 })
        vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)

        expect(component.powerColor()).toBe('green')
      })

      it('keeps red when the down-check cannot read AMT', () => {
        queueReads({ powerstate: 8 })
        sendAccepted(8)
        tick()

        queueReads('fail')
        vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)

        expect(component.powerColor()).toBe('red')
        expect(component.powerStateNote()).toBe(UNREACHABLE)
        expect(snackBar.open).not.toHaveBeenCalledWith(expect.anything(), undefined, SnackbarDefaults.defaultError)
      })

      it('ignores a down-check answer that arrives after a power action has ended', () => {
        component.powerState.set(OFF)
        const staleRead = new Subject<PowerState>()
        devicesService.getPowerState.mockImplementation(() => staleRead)
        vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)
        expect(devicesService.getPowerState).toHaveBeenCalled()

        queueReads({ powerstate: 2 })
        sendAccepted(2)
        tick()
        expect(component.powerColor()).toBe('green')

        staleRead.next({ powerstate: 8 })
        expect(component.powerColor()).toBe('green')
      })

      it('ignores a down-check answer that arrives after a manual refresh', () => {
        component.powerState.set(OFF)
        const staleRead = new Subject<PowerState>()
        devicesService.getPowerState.mockImplementation(() => staleRead)
        vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)

        queueReads({ powerstate: 2 })
        component.refreshPowerState()
        expect(component.powerColor()).toBe('green')

        staleRead.next({ powerstate: 8 })
        expect(component.powerColor()).toBe('green')
      })

      it('does not run the down-check on a hidden tab', () => {
        queueReads({ powerstate: 8 })
        sendAccepted(8)
        tick()
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
        devicesService.getPowerState.mockClear()

        vi.advanceTimersByTime(10 * 60_000)

        expect(devicesService.getPowerState).not.toHaveBeenCalled()
      })

      it('shows the AMT colour at the deadline when the device never goes down', () => {
        queueReads({ powerstate: 2 })
        sendAccepted(7)

        vi.advanceTimersByTime(POWER_WATCH_TIMEOUT_MS - 1)
        expect(component.powerColor()).toBe(BLUE)

        runPastDeadline()
        expectEnded('green')
      })
    })

    it('turns Power Up green when AMT reports on', () => {
      queueReads({ powerstate: 8 }, { powerstate: 2 })
      component.powerState.set(OFF)
      sendAccepted(2)

      tick()
      expect(component.powerColor()).toBe(BLUE)

      tick()
      expectEnded('green')
    })

    it('reads at most once per interval, and only every 30 s after the deadline while AMT cannot be read', () => {
      queueReads('fail')
      sendAccepted(8)
      runPastDeadline()

      expect(devicesService.getPowerState.mock.calls.length).toBeLessThanOrEqual(
        POWER_WATCH_TIMEOUT_MS / POWER_WATCH_INTERVAL_MS + 1
      )

      devicesService.getPowerState.mockClear()
      const windowMs = 10 * 60_000
      vi.advanceTimersByTime(windowMs)
      expect(devicesService.getPowerState.mock.calls.length).toBeLessThanOrEqual(
        windowMs / POWER_DOWN_CHECK_INTERVAL_MS
      )

      // Once AMT answers, the reads stop (the device is on).
      queueReads({ powerstate: 2 })
      vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)
      expectEnded('green')
    })

    it('drops a read still in flight at the deadline, so the watch ends one read timeout after it', () => {
      // Every read hangs until the 45 s read timeout: reads run 5-50 s, 55-100 s and 105 s until the deadline.
      devicesService.getPowerState.mockImplementation(() => NEVER)
      sendAccepted(8)

      vi.advanceTimersByTime(POWER_WATCH_TIMEOUT_MS + POWER_READ_TIMEOUT_MS - 1)
      expect(component.powerActionInProgress()).toBe(true)

      vi.advanceTimersByTime(1)
      expect(component.powerActionInProgress()).toBe(false)
    })

    it('never shows Unknown or an error snackbar when AMT cannot be read', () => {
      queueReads('fail', 'empty', { powerstate: 0 }, { powerstate: 1 }, 'fail')
      sendAccepted(8)

      runPastDeadline()

      expect(component.powerState()).toBe(ON)
      expect(component.powerStateNote()).toBe(UNREACHABLE)
      expect(snackBar.open).not.toHaveBeenCalledWith(expect.anything(), undefined, SnackbarDefaults.defaultError)
      // Unconfirmed at the deadline: the action stays on the button (solid, not pulsing) until AMT answers.
      expect(component.powerColor()).toBe(BLUE)
      expect(component.powerPulsing()).toBe(false)

      queueReads({ powerstate: 8 })
      vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)
      expectEnded('red')
    })

    it('does not follow a power action AMT rejected', () => {
      component.isCloudMode = false
      sendPowerActionSpy.mockReturnValue(of({ ReturnValue: 2, ReturnValueStr: 'NOT_SUPPORTED' }))
      devicesService.getPowerState.mockClear()

      component.executePowerAction(10)

      expect(snackBar.open).toHaveBeenCalledWith(expect.anything(), undefined, SnackbarDefaults.defaultError)
      expectEnded('green')
    })

    it('does not follow a power action whose request failed', () => {
      component.isCloudMode = false
      sendPowerActionSpy.mockReturnValue(throwError(() => new Error('failed')))
      devicesService.getPowerState.mockClear()

      component.executePowerAction(4)

      expectEnded('green')
    })

    it.each([
      [{ Body: { ReturnValue: 0, ReturnValueStr: 'SUCCESS' } }],
      [{ Body: { RequestPowerStateChange_OUTPUT: { ReturnValue: 0, ReturnValueStr: 'SUCCESS' } } }]
    ])('follows an accepted power action in cloud mode (%j)', (response) => {
      component.isCloudMode = true
      sendPowerActionSpy.mockReturnValue(of(response))
      queueReads({ powerstate: 7 })

      component.executePowerAction(7)
      expect(component.powerColor()).toBe(BLUE)
      tick()

      expect(devicesService.getPowerState).toHaveBeenCalledWith('guid', { background: true })
      expect(snackBar.open).toHaveBeenCalledWith(expect.anything(), undefined, SnackbarDefaults.defaultSuccess)
      expectEnded('red')
    })

    it('does not follow a NOT_READY power action in cloud mode', () => {
      component.isCloudMode = true
      sendPowerActionSpy.mockReturnValue(of({ Body: { ReturnValueStr: 'NOT_READY' } }))
      devicesService.getPowerState.mockClear()

      component.executePowerAction(10)

      expect(snackBar.open).toHaveBeenCalledWith(expect.anything(), undefined, SnackbarDefaults.defaultWarn)
      expectEnded('green')
    })

    it('accepts a ReturnValue sent as a string', () => {
      component.isCloudMode = false
      sendPowerActionSpy.mockReturnValue(of({ ReturnValue: '0' }))
      queueReads({ powerstate: 8 })

      component.executePowerAction(8)
      tick()

      expectEnded('red')
    })

    it('replaces the watch of an earlier action', () => {
      queueReads({ powerstate: 2 })
      sendAccepted(7)
      sendAccepted(4)

      tick()

      expect(devicesService.getPowerState).toHaveBeenCalledOnce()
      expect(component.powerColor()).toBe('yellow')
    })

    it('ends the action on manual refresh and shows the fresh reading', () => {
      queueReads({ powerstate: 2 })
      sendAccepted(10)
      expect(component.powerColor()).toBe('red')

      component.refreshPowerState()

      expectEnded('green')
    })

    it('keeps Sleep yellow, and keeps checking for the wake, when a manual refresh cannot reach AMT', () => {
      queueReads('fail')
      sendAccepted(4)
      runPastDeadline()
      expect(component.powerColor()).toBe('yellow')

      component.refreshPowerState()
      expect(component.powerColor()).toBe('yellow')
      expect(component.powerStateNote()).toBe(UNREACHABLE)

      queueReads({ powerstate: 2 })
      vi.advanceTimersByTime(POWER_DOWN_CHECK_INTERVAL_MS)
      expectEnded('green')
    })

    it('keeps a restart red and followed when a manual refresh cannot reach AMT', () => {
      queueReads('fail')
      sendAccepted(10)

      component.refreshPowerState()
      expect(component.powerColor()).toBe('red')
      expect(component.powerActionInProgress()).toBe(true)

      queueReads({ powerstate: 2 })
      vi.advanceTimersByTime(RESTART_MIN)
      expectEnded('green')
    })

    it('keeps the colour when a manual refresh fails', () => {
      queueReads('fail')

      component.refreshPowerState()

      expect(component.powerColor()).toBe('green')
      expect(component.powerStateNote()).toBe(UNREACHABLE)
      expect(snackBar.open).toHaveBeenCalled()
    })

    it('stops reading when the toolbar is destroyed', () => {
      queueReads({ powerstate: 8 })
      sendAccepted(8)

      fixture.destroy()

      devicesService.getPowerState.mockClear()
      vi.advanceTimersByTime(10 * 60_000)
      expect(devicesService.getPowerState).not.toHaveBeenCalled()
    })
  })
})
