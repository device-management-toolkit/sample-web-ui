/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { createSpyObj } from '../../test-helpers'
import { ApplicationRef } from '@angular/core'
import { Dir, Directionality } from '@angular/cdk/bidi'
import { OverlayContainer, OverlayRef } from '@angular/cdk/overlay'
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { MatPaginatorHarness } from '@angular/material/paginator/testing'
import { MatSnackBar } from '@angular/material/snack-bar'
import { RouterTestingModule } from '@angular/router/testing'
import { EMPTY, of, Subject, throwError } from 'rxjs'

import { DevicesComponent } from './devices.component'
import { HIGHLIGHT_API, HighlightApi } from '../shared/highlight/highlight.directive'
import { DevicesService } from './devices.service'
import { Device } from '../../models/models'
import { AddDeviceEnterpriseComponent } from '../shared/add-device-enterprise/add-device-enterprise.component'
import { MatSelectChange } from '@angular/material/select'
import { MatSort } from '@angular/material/sort'
import { By } from '@angular/platform-browser'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideTranslateService, TranslateService } from '@ngx-translate/core'
import { TRANSLATE_HTTP_LOADER_CONFIG } from '@ngx-translate/http-loader'
import english from '../../assets/i18n/en.json'

describe('DevicesComponent', () => {
  let device01: Device
  let device02: Device
  let component: DevicesComponent
  let fixture: ComponentFixture<DevicesComponent>
  let getDevicesSpy: MockInstance
  let getDeviceSpy: MockInstance
  let updateDeviceSpy: MockInstance
  let getTagsSpy: MockInstance
  let sendPowerActionSpy: MockInstance
  let sendDeactivateSpy: MockInstance
  let resolveSpy: MockInstance
  let translate: TranslateService
  let directionality: Dir
  // Read when the table's highlight directive is created; the search highlight tests set a fake.
  let highlightApi: HighlightApi | null

  beforeEach(async () => {
    highlightApi = null
    directionality = new Dir()
    directionality.ngAfterContentInit()
    device01 = {
      hostname: 'device01',
      friendlyName: '',
      icon: 1,
      connectionStatus: true,
      guid: '12324-4243-ewdsd',
      tags: ['tagA', 'tagCommon01'],
      mpsInstance: '',
      mpsusername: '',
      tenantId: '',
      dnsSuffix: 'vprodemo.com'
    }
    device02 = {
      hostname: 'device02',
      friendlyName: '',
      icon: 1,
      connectionStatus: true,
      guid: '12324-4243-ewdse',
      tags: ['tagB', 'tagCommon01'],
      mpsInstance: '',
      mpsusername: '',
      tenantId: '',
      dnsSuffix: 'vprodemo.com'
    }
    const devicesService = createSpyObj('DevicesService', [
      'getDevices',
      'getDevice',
      'updateDevice',
      'getTags',
      'getPowerState',
      'PowerStates',
      'sendPowerAction',
      'bulkPowerAction',
      'sendDeactivate',
      'sendBulkDeactivate',
      'resolveDeviceGUID',
      'getStats'
    ])
    devicesService.PowerStates.mockReturnValue({
      2: 'On',
      3: 'Sleep',
      4: 'Sleep',
      6: 'Off',
      7: 'Hibernate',
      8: 'Off',
      9: 'Power Cycle',
      13: 'Off'
    })
    getDevicesSpy = devicesService.getDevices.mockReturnValue(of({ data: [device01, device02], totalCount: 1 }))
    getDeviceSpy = devicesService.getDevice.mockImplementation((guid: string) =>
      of([device01, device02].find((d) => d.guid === guid))
    )
    updateDeviceSpy = devicesService.updateDevice.mockImplementation((device: any) => {
      return of(device)
    })
    getTagsSpy = devicesService.getTags.mockReturnValue(of([]))
    devicesService.getPowerState.mockReturnValue(of({ powerstate: 2 }))
    devicesService.getStats.mockReturnValue(
      of({ totalCount: 42, connectedCount: 10, disconnectedCount: 5, activatedCount: 7, discoveredCount: 3 })
    )
    sendPowerActionSpy = devicesService.sendPowerAction.mockReturnValue(of({ Body: { ReturnValueStr: 'SUCCESS' } }))
    sendDeactivateSpy = devicesService.sendDeactivate.mockReturnValue(of({ status: 'SUCCESS' }))
    resolveSpy = devicesService.resolveDeviceGUID.mockReturnValue(of(device01))
    TestBed.configureTestingModule({
      imports: [
        RouterTestingModule.withRoutes([{ path: 'devices', component: DevicesComponent }]),
        DevicesComponent
      ],
      providers: [
        provideTranslateService(),
        { provide: Directionality, useValue: directionality },
        { provide: DevicesService, useValue: devicesService },
        { provide: HIGHLIGHT_API, useFactory: () => highlightApi },
        { provide: TRANSLATE_HTTP_LOADER_CONFIG, useValue: { prefix: '/assets/i18n/', suffix: '.json' } },
        TranslateService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    })
  })

  beforeEach(() => {
    fixture = TestBed.createComponent(DevicesComponent)
    component = fixture.componentInstance
    translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
    component.ngOnInit()
  })

  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it('should create', () => {
    component.isCloudMode = true
    expect(component).toBeTruthy()
    expect(getDevicesSpy.mock.calls.length > 0, 'getDevices called').toBe(true)
    expect(getTagsSpy.mock.calls.length > 0, 'getTags called').toBe(true)
  })

  it('should determine if all selected (false)', () => {
    const result = component.isAllSelected()
    expect(result).toBe(false)
  })
  it('should determine if all selected (true)', () => {
    component.devices.data.forEach((d) => component.selectedDevices.select(d))
    const result = component.isAllSelected()
    expect(result).toBe(true)
  })
  it('should translate connection status - true', () => {
    translate.setTranslation('en', english, true)
    const result = component.translateConnectionStatus(true)
    expect(result).toBe('Connected')
  })
  it('should translate connection status - false', () => {
    translate.setTranslation('en', english, true)
    const result = component.translateConnectionStatus(false)
    expect(result).toBe('Disconnected')
  })
  it('should translate connection status - null', () => {
    translate.setTranslation('en', english, true)
    const result = component.translateConnectionStatus()
    expect(result).toBe('Unknown')
  })
  it('should navigate to', async () => {
    const routerSpy = vi.spyOn(component.router, 'navigate').mockImplementation((() => undefined) as any)
    await component.navigateTo('guid')
    expect(routerSpy).toHaveBeenCalledWith(['/devices/guid'])
  })
  it('should open the add device dialog', () => {
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(false), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

    component.addDevice()
    expect(dialogSpy).toHaveBeenCalled()
  })
  it.skip('should change the page', () => {
    component.pageChanged({ pageSize: 25, pageIndex: 2, length: 50 })
    expect(getDevicesSpy.mock.calls.length > 0, 'getDevices called').toBe(true)
    expect(component.paginator.length).toBe(1)
    expect(component.paginator.pageSize).toBe(25)
    expect(component.paginator.pageIndex).toBe(0)
    expect(component.paginator.showFirstLastButtons).toBe(true)
  })
  it('should reset response', () => {
    vi.useFakeTimers()
    expect(component.devices.data.length).toBeGreaterThan(0)
    component.statusMessageByGuid.set({ [device01.guid]: 'SUCCESS' })
    component.resetResponse()
    vi.advanceTimersByTime(5001)
    vi.useRealTimers()
    expect(component.statusMessageByGuid()[device01.guid]).toEqual('')
  })
  it('should reset the response of every device after a bulk power action', () => {
    vi.useFakeTimers()
    component.devices.data.forEach((d) => component.selectedDevices.select(d))
    component.bulkPowerAction(8)
    vi.advanceTimersByTime(5001)
    vi.useRealTimers()
    expect(component.statusMessageByGuid()).toEqual({ [device01.guid]: '', [device02.guid]: '' })
  })
  it('should fire bulk power action', () => {
    const resetResponseSpy = vi.spyOn(component, 'resetResponse').mockImplementation(() => undefined)
    component.selectedDevices.select(component.devices.data[0])
    component.resetResponse()
    fixture.detectChanges()
    component.bulkPowerAction(8)
    expect(resetResponseSpy).toHaveBeenCalled()
  })
  it('should fire send power action', () => {
    const resetSpy = vi.spyOn(component, 'resetResponse').mockImplementation(() => undefined)
    component.sendPowerAction(device01.guid, 2)
    expect(sendPowerActionSpy).toHaveBeenCalled()
    expect(resetSpy).toHaveBeenCalled()
  })

  it('should select all rows on change the master toggle', () => {
    component.masterToggle()
    expect(component.selectedDevices.selected).toEqual(component.devices.data)
  })

  it('should clear the selection when unselect the master toggle', () => {
    component.devices.data.forEach((d) => component.selectedDevices.select(d))
    component.masterToggle()
    expect(component.selectedDevices.selected).toEqual([])
  })

  it('should fire deactivate action', () => {
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(true), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
    component.sendDeactivate(device01.guid)
    fixture.detectChanges()
    expect(dialogSpy).toHaveBeenCalled()
    expect(dialogRefSpyObj.afterClosed).toHaveBeenCalled()
    expect(sendDeactivateSpy).toHaveBeenCalled()
  })
  it('should fire bulk deactivate action', () => {
    expect(component.devices.data.length).toBeGreaterThan(0)
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(true), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
    component.selectedDevices.select(component.devices.data[0])
    component.bulkDeactivate()
    fixture.detectChanges()
    expect(dialogSpy).toHaveBeenCalled()
    expect(dialogRefSpyObj.afterClosed).toHaveBeenCalled()
    expect(sendDeactivateSpy).toHaveBeenCalledTimes(1)
  })
  it('should fire bulk edit tags', () => {
    expect(component.devices.data.length).toBeGreaterThan(0)
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(true), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
    component.devices.data.forEach((d) => component.selectedDevices.select(d))
    component.bulkEditTags()
    fixture.detectChanges()
    expect(dialogSpy).toHaveBeenCalled()
    expect(dialogRefSpyObj.afterClosed).toHaveBeenCalled()
    expect(updateDeviceSpy).toHaveBeenCalledTimes(2)
  })
  it('should fire device edit tags', () => {
    const dialogRefSpyObj = createSpyObj({ afterClosed: of(true), close: null })
    const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
    component.devices.data.forEach((d) => component.selectedDevices.select(d))
    component.editTagsForDevice(device01.guid)
    fixture.detectChanges()
    expect(dialogSpy).toHaveBeenCalled()
    expect(dialogRefSpyObj.afterClosed).toHaveBeenCalled()
    expect(updateDeviceSpy).toHaveBeenCalledTimes(1)
  })
  it('should call tagFilterChange', () => {
    const mockMatSelect = createSpyObj('MatSelect', ['value'])
    const mockValue = 'mockTag'
    const matSelectChange: MatSelectChange = {
      source: mockMatSelect,
      value: mockValue
    }

    component.tagFilterChange(matSelectChange)
    expect(component.filteredTags()).toBe(mockValue)
  })
  it('should render the search and tag filters inside a card', () => {
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('mat-card [data-cy="filterSearch"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('mat-card [data-cy="filterTags"]')).not.toBeNull()
  })

  describe('search filter', () => {
    const search = (text: string): void => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('[data-cy="filterSearch"] input')
      input.value = text
      input.dispatchEvent(new KeyboardEvent('keyup'))
    }
    const shown = (): string[] => component.devices.filteredData.map((d) => d.hostname)

    beforeEach(() => {
      translate.setTranslation('en', english, true)
      device02.deviceInfo = {
        fwVersion: '18.1.18',
        fwBuild: '2724',
        fwSku: '16392',
        currentMode: 'admin control mode',
        features: 'AMT Pro Corporate',
        ipAddress: '192.168.10.86',
        osDistro: 'Windows 11 Enterprise',
        meNetwork: { wired: { macAddress: '88:ae:dd:66:5a:00' } },
        osNetwork: { wired: [{ name: 'Ethernet', ipAddress: '10.0.0.40' }] },
        platformAdapters: { wireless: ['Intel Wi-Fi 6E AX211'] }
      }
      fixture.detectChanges()
    })

    it('describes the input as search rather than a current-page filter', () => {
      const field: HTMLElement = fixture.nativeElement.querySelector('[data-cy="filterSearch"]')
      expect(field.querySelector('input')!.placeholder).toBe('Search devices...')
      expect(field.querySelector('mat-hint')!.textContent).toContain('Enter text to search devices')
    })

    it('matches what the device reported in deviceInfo, including nested values', () => {
      search('WINDOWS')
      expect(shown()).toEqual(['device02'])
      search('88:ae:dd')
      expect(shown()).toEqual(['device02'])
      search('ax211')
      expect(shown()).toEqual(['device02'])
    })

    it('still matches top-level fields and tags', () => {
      search('device01')
      expect(shown()).toEqual(['device01'])
      search('tagcommon01')
      expect(shown()).toEqual(['device01', 'device02'])
    })

    it('on the managed tab, puts the matched values that have no column in a tooltip', () => {
      search('windows')
      component.searchTerm.set('windows')
      fixture.detectChanges()
      const tooltip = `${translate.instant('devices.discoveredPane.os.value')}: Windows 11 Enterprise`
      expect(component.searchMatchTooltips()).toEqual({ [device02.guid]: tooltip })
      const icons = fixture.nativeElement.querySelectorAll('[data-cy="searchMatchIcon"]')
      expect(icons.length).toBe(1)
      expect(icons[0].getAttribute('aria-hidden')).toBe('false')
      expect(icons[0].getAttribute('tabindex')).toBe('0')
      expect(icons[0].getAttribute('aria-label')).toContain(tooltip)
    })

    it('uses the details pane labels for LMS and nested DHCP matches', () => {
      device02.deviceInfo!.lmsVersion = 'LMS-test-version'
      device02.deviceInfo!.meNetwork!.wired!.dhcpEnabled = true
      component.getDevices()
      component.searchTerm.set('lms-test')
      expect(component.searchMatchTooltips()[device02.guid]).toBe(
        `${translate.instant('devices.discoveredPane.lms.value')}: LMS-test-version`
      )
      component.searchTerm.set('true')
      expect(component.searchMatchTooltips()[device02.guid]).toContain(
        `${translate.instant('devices.discoveredPane.dhcpEnabled.value')}: true`
      )
      expect(component.searchMatchTooltips()[device02.guid]).not.toContain('deviceInfo.')
    })

    it('shows no match tooltip for matches already visible in the row', () => {
      component.searchTerm.set('device01')
      fixture.detectChanges()
      expect(component.searchMatchTooltips()).toEqual({})
      expect(fixture.nativeElement.querySelector('[data-cy="searchMatchIcon"]')).toBeNull()
    })

    it('lists at most eight matches and counts the rest', () => {
      device02.deviceInfo!.certHashes = Array.from({ length: 10 }, (_, i) => `ff${i}`)
      component.getDevices()
      component.searchTerm.set('ff')
      const lines = component.searchMatchTooltips()[device02.guid].split('; ')
      expect(lines.length).toBe(9)
      expect(lines[0]).toBe(`${translate.instant('devices.discoveredPane.certHashes.value')}: ff0`)
      expect(lines[8]).toBe('+2')
    })

    it('shows no match tooltip on the discovered tab', () => {
      component.isCloudMode = false
      component.activeTab.set(1)
      component.searchTerm.set('windows')
      expect(component.searchMatchTooltips()).toEqual({})
    })

    it('matches the product type and control mode labels the table shows', () => {
      component.isCloudMode = false
      // The table's own copy of device01, so the new details are what the filter sees.
      const row01 = component.devices.data.find((d) => d.guid === device01.guid)!
      row01.deviceInfo = { ...device02.deviceInfo!, fwSku: '16384', currentMode: 'client control mode' }
      search('non-')
      expect(shown()).toEqual(['device01'])
      search('NON-VPRO')
      expect(shown()).toEqual(['device01'])
      search('vpro')
      expect(shown()).toEqual(['device01', 'device02'])
      search('acm')
      expect(shown()).toEqual(['device02'])
    })

    it('matches the connection type and state the table shows', () => {
      component.isCloudMode = false
      const [row01, row02] = component.devices.data
      // row01 has no stored connection type; its MPS username makes it CIRA.
      Object.assign(row01, { connectionType: undefined, mpsusername: 'admin', connectionStatus: false })
      Object.assign(row02, { connectionType: 'Direct', mpsusername: '', connectionStatus: true })
      search('disconnected')
      expect(shown()).toEqual([row01.hostname])
      search('cira · disc')
      expect(shown()).toEqual([row01.hostname])
      search('direct')
      expect(shown()).toEqual([row02.hostname])
      // A Direct device shows no state, so its connectionStatus is not searched as one.
      search('connected')
      expect(shown()).toEqual([row01.hostname])
    })

    it('does not match labels of columns that are hidden', () => {
      component.isCloudMode = false
      component.devices.data.forEach(
        (d) => (d.deviceInfo = { ...device02.deviceInfo!, currentMode: 'admin control mode' })
      )
      // Control mode has no column on the Discovered tab, so its ACM label is not searched there.
      component.activeTab.set(1)
      search('acm')
      expect(shown()).toEqual([])
      component.activeTab.set(0)
      search('acm')
      expect(shown()).toEqual(['device01', 'device02'])
    })

    it('lists a GUID match in the tooltip when the GUID column is hidden', () => {
      component.isCloudMode = false
      component.searchTerm.set('ewdse')
      expect(component.searchMatchTooltips()).toEqual({ [device02.guid]: `GUID: ${device02.guid}` })
      component.isCloudMode = true
      component.searchTerm.set('ewdsd')
      expect(component.searchMatchTooltips()).toEqual({})
    })

    it('does not match object placeholders', () => {
      search('object')
      expect(shown()).toEqual([])
    })
  })

  describe('filling the page from later pages', () => {
    const later = (i: number, hostname = `later-${i}`): Device => ({
      ...device01,
      hostname,
      guid: `later-guid-${i}`,
      tags: [`tag-${i}`]
    })
    // Pages after the first: batches of 100, served from this list by $skip and $top.
    let laterDevices: Device[]
    const searchFor = (term: string): void => {
      component.setSearch(term)
      component.fillPageWithMatches()
    }
    const fillCalls = (): { pageSize: number; startsFrom: number; status?: string }[] =>
      getDevicesSpy.mock.calls.map(([options]) => options).filter((o) => o.startsFrom > 0)

    beforeEach(() => {
      component.isCloudMode = false
      laterDevices = []
      getDevicesSpy.mockImplementation((options: { startsFrom: number; pageSize: number }) =>
        options.startsFrom === 0
          ? of({ data: [device01, device02], totalCount: 2 + laterDevices.length })
          : of({
              data: laterDevices.slice(options.startsFrom - 25, options.startsFrom - 25 + options.pageSize),
              totalCount: 2 + laterDevices.length
            })
      )
      // The first change detection runs ngOnInit, which loads the page; do it now so it can't cancel a test's search.
      fixture.detectChanges()
      getDevicesSpy.mockClear()
    })

    it('adds matches from later pages after the page, for the same tab', () => {
      laterDevices = [
        later(1, 'device01-twin'),
        later(2, 'other'),
        later(3, 'device01-copy')
      ]
      searchFor('device01')
      expect(fillCalls()).toEqual([expect.objectContaining({ pageSize: 100, startsFrom: 25, status: 'activated' })])
      expect(component.devices.filteredData.map((d) => d.hostname)).toEqual([
        'device01',
        'device01-twin',
        'device01-copy'
      ])
      // Their tags are shown like the page's own.
      expect(component.tagsByGuid()['later-guid-1']).toEqual(['tag-1'])
    })

    it('uses the selected server order when searching later pages', () => {
      laterDevices = [later(1, 'device01-twin')]
      component.sortChanged({ active: 'hostname', direction: 'desc' })
      getDevicesSpy.mockClear()

      searchFor('device01')

      expect(fillCalls()).toEqual([
        expect.objectContaining({ pageSize: 100, startsFrom: 25, status: 'activated', orderBy: 'hostname desc' })
      ])
      expect(component.devices.filteredData.map((device) => device.hostname)).toEqual(['device01', 'device01-twin'])
    })

    it('enriches connected cloud matches before publishing them', () => {
      component.isCloudMode = true
      component.powerStates = { 8: 'Off' }
      laterDevices = [later(1, 'match-connected'), { ...later(2, 'match-disconnected'), connectionStatus: false }]
      const response = new Subject<{ powerstate: number }>()
      const powerSpy = vi.mocked(TestBed.inject(DevicesService).getPowerState)
      powerSpy.mockClear()
      powerSpy.mockReturnValue(response)

      searchFor('match')

      expect(powerSpy).toHaveBeenCalledTimes(1)
      expect(powerSpy).toHaveBeenCalledWith('later-guid-1')
      expect(component.devices.data.some((device) => device.guid === 'later-guid-1')).toBe(false)
      expect(component.isSearchingMore()).toBe(true)
      response.next({ powerstate: 8 })
      response.complete()
      fixture.detectChanges()
      expect(component.powerStateByGuid()['later-guid-1']).toBe(8)
      expect(component.devices.filteredData.map((device) => device.hostname)).toEqual([
        'match-connected',
        'match-disconnected'
      ])
      expect(fixture.nativeElement.textContent).toContain('Power: Off')
      expect(component.isSearchingMore()).toBe(false)
    })

    it('keeps a cloud match when power-state enrichment fails', () => {
      component.isCloudMode = true
      laterDevices = [later(1, 'match-connected')]
      const error = new Error('power unavailable')
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      vi.mocked(TestBed.inject(DevicesService).getPowerState).mockReturnValue(throwError(() => error))

      searchFor('match')

      expect(component.devices.filteredData.map((device) => device.guid)).toEqual(['later-guid-1'])
      expect(errorSpy).toHaveBeenCalledWith('Failed to get power state for device later-guid-1:', error)
      expect(component.isSearchingMore()).toBe(false)
    })

    it('publishes matches and continues scanning when a power-state request completes empty', () => {
      component.isCloudMode = true
      const firstBatch = Array.from({ length: 100 }, (_, index) =>
        later(index, index < 2 ? `match-${index}` : `other-${index}`)
      )
      const nextBatch = new Subject<{ data: Device[]; totalCount: number }>()
      getDevicesSpy.mockImplementation((options: { startsFrom: number }) =>
        options.startsFrom === 25 ? of({ data: firstBatch, totalCount: 126 }) : nextBatch
      )
      const powerSpy = vi.mocked(TestBed.inject(DevicesService).getPowerState)
      powerSpy.mockClear()
      powerSpy.mockImplementation((guid) => (guid === 'later-guid-0' ? EMPTY : of({ powerstate: 8 })))

      searchFor('match-')

      expect(component.devices.filteredData.map((device) => device.guid)).toEqual(['later-guid-0', 'later-guid-1'])
      expect(component.powerStateByGuid()['later-guid-0']).toBeUndefined()
      expect(component.powerStateByGuid()['later-guid-1']).toBe(8)
      expect(nextBatch.observed).toBe(true)
      expect(component.isSearchingMore()).toBe(true)

      nextBatch.next({ data: [later(100, 'match-100')], totalCount: 126 })
      nextBatch.complete()

      expect(component.devices.filteredData.map((device) => device.guid)).toEqual([
        'later-guid-0',
        'later-guid-1',
        'later-guid-100'
      ])
      expect(powerSpy.mock.calls.map(([guid]) => guid)).toEqual([
        'later-guid-0',
        'later-guid-1',
        'later-guid-100'
      ])
      expect(component.isSearchingMore()).toBe(false)
    })

    it('keeps a normal cloud page when all power-state requests complete empty', () => {
      component.isCloudMode = true
      const device = later(1, 'new-page-device')
      getDevicesSpy.mockReturnValue(of({ data: [device], totalCount: 1 }))
      vi.mocked(TestBed.inject(DevicesService).getPowerState).mockReturnValue(EMPTY)

      component.getDevices()

      expect(component.devices.data).toEqual([device])
      expect(component.isLoading()).toBe(false)
    })

    it('does not request power states for Console matches', () => {
      component.isCloudMode = false
      laterDevices = [later(1, 'match-connected')]
      const powerSpy = vi.mocked(TestBed.inject(DevicesService).getPowerState)
      powerSpy.mockClear()

      searchFor('match')

      expect(powerSpy).not.toHaveBeenCalled()
      expect(component.devices.filteredData.map((device) => device.guid)).toEqual(['later-guid-1'])
    })

    it('does not refetch power states for matches accepted in earlier batches', () => {
      component.isCloudMode = true
      const firstBatch = Array.from({ length: 100 }, (_, index) =>
        later(index, index === 0 ? 'match-first' : `other-${index}`)
      )
      getDevicesSpy.mockImplementation((options: { startsFrom: number }) =>
        of({ data: options.startsFrom === 25 ? firstBatch : [later(100, 'match-second')], totalCount: 126 })
      )
      const powerSpy = vi.mocked(TestBed.inject(DevicesService).getPowerState)
      powerSpy.mockClear()

      searchFor('match-')

      expect(powerSpy.mock.calls.map(([guid]) => guid)).toEqual(['later-guid-0', 'later-guid-100'])
      expect(component.devices.filteredData.map((device) => device.hostname)).toEqual(['match-first', 'match-second'])
    })

    it('preserves a fresh power state when subsequent batches publish earlier matches again', () => {
      component.isCloudMode = true
      component.powerStates = { 2: 'On', 8: 'Off' }
      const firstBatch = Array.from({ length: 100 }, (_, index) =>
        later(index, index === 0 ? 'match-first' : `other-${index}`)
      )
      const nextBatch = new Subject<{ data: Device[]; totalCount: number }>()
      getDevicesSpy.mockImplementation((options: { startsFrom: number }) =>
        options.startsFrom === 25 ? of({ data: firstBatch, totalCount: 126 }) : nextBatch
      )
      vi.mocked(TestBed.inject(DevicesService).getPowerState).mockReturnValue(of({ powerstate: 2 }))

      searchFor('match-')
      expect(component.powerStateByGuid()['later-guid-0']).toBe(2)
      expect(component.isSearchingMore()).toBe(true)
      component.powerStateByGuid.update((states) => ({ ...states, 'later-guid-0': 8 }))

      nextBatch.next({ data: [later(100, 'match-second')], totalCount: 126 })
      nextBatch.complete()
      fixture.detectChanges()

      expect(component.powerStateByGuid()['later-guid-0']).toBe(8)
      expect(component.powerStateByGuid()['later-guid-100']).toBe(2)
      expect(component.devices.filteredData.map((device) => device.hostname)).toEqual(['match-first', 'match-second'])
      expect(fixture.nativeElement.textContent).toContain('Power: Off')
      expect(component.isSearchingMore()).toBe(false)
    })

    it('uses newly fetched power states when a replacement scan finds the same match', () => {
      component.isCloudMode = true
      component.powerStates = { 2: 'On', 8: 'Off' }
      laterDevices = [later(1, 'match-connected')]
      const powerSpy = vi.mocked(TestBed.inject(DevicesService).getPowerState)
      powerSpy.mockReturnValue(of({ powerstate: 2 }))
      searchFor('match')
      expect(component.powerStateByGuid()['later-guid-1']).toBe(2)

      powerSpy.mockClear()
      powerSpy.mockReturnValue(of({ powerstate: 8 }))
      searchFor('connected')
      fixture.detectChanges()

      expect(powerSpy).toHaveBeenCalledTimes(1)
      expect(powerSpy).toHaveBeenCalledWith('later-guid-1')
      expect(component.powerStateByGuid()['later-guid-1']).toBe(8)
      expect(fixture.nativeElement.textContent).toContain('Power: Off')
      expect(component.isSearchingMore()).toBe(false)
    })

    it('keeps fetching batches until the page is full, then stops', () => {
      laterDevices = Array.from({ length: 300 }, (_, i) => later(i, i % 10 === 0 ? `match-${i}` : `other-${i}`))
      searchFor('match')
      // 25 matches need 250 devices at one match in ten: three batches, not the fourth.
      expect(fillCalls().map((c) => c.startsFrom)).toEqual([
        25,
        125,
        225
      ])
      expect(component.devices.filteredData.length).toBe(25)
    })

    it.each([true, false])(
      'does not repeat late matches when advancing through filtered pages (cloud=%s)',
      async (cloudMode) => {
        component.isCloudMode = cloudMode
        vi.mocked(TestBed.inject(DevicesService).getStats).mockReturnValue(
          of({ totalCount: 100, activatedCount: 100, discoveredCount: 0, connectedCount: 100, disconnectedCount: 0 })
        )
        const devices = Array.from({ length: 100 }, (_, index) =>
          later(index, index >= 75 ? `match-${index}` : `other-${index}`)
        )
        getDevicesSpy.mockImplementation((options: { startsFrom: number; pageSize: number }) =>
          of({ data: devices.slice(options.startsFrom, options.startsFrom + options.pageSize), totalCount: 100 })
        )
        component.getDevices()
        searchFor('match')
        expect(component.devices.filteredData.map((device) => device.guid)).toEqual(
          devices.slice(75).map((device) => device.guid)
        )
        fixture.detectChanges()
        const paginator = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatPaginatorHarness)

        for (const pageIndex of [
          1,
          2,
          3
        ]) {
          await paginator.goToNextPage()
          expect(component.pageEvent.startsFrom).toBe(pageIndex * 25)
          expect(component.devices.filteredData).toEqual([])
        }
      }
    )

    it.each([true, false])(
      'shows distinct filtered pages and supports returning to an earlier page (cloud=%s)',
      (cloudMode) => {
        component.isCloudMode = cloudMode
        const devices = Array.from({ length: 100 }, (_, index) =>
          later(index, index >= 50 ? `match-${index}` : `other-${index}`)
        )
        getDevicesSpy.mockImplementation((options: { startsFrom: number; pageSize: number }) =>
          of({ data: devices.slice(options.startsFrom, options.startsFrom + options.pageSize), totalCount: 100 })
        )
        component.getDevices()
        searchFor('match')
        expect(component.devices.filteredData.map((device) => device.guid)).toEqual(
          devices.slice(50, 75).map((device) => device.guid)
        )

        component.pageChanged({ pageSize: 25, pageIndex: 1, length: 100 })
        expect(component.devices.filteredData.map((device) => device.guid)).toEqual(
          devices.slice(75).map((device) => device.guid)
        )
        component.pageChanged({ pageSize: 25, pageIndex: 0, length: 100 })
        expect(component.devices.filteredData.map((device) => device.guid)).toEqual(
          devices.slice(50, 75).map((device) => device.guid)
        )
      }
    )

    it('stops when there are no more devices', () => {
      laterDevices = Array.from({ length: 150 }, (_, i) => later(i, `other-${i}`))
      searchFor('nothing-matches')
      expect(fillCalls().map((c) => c.startsFrom)).toEqual([25, 125])
      expect(component.devices.filteredData).toEqual([])
      expect(component.isSearchingMore()).toBe(false)
    })

    it('fetches nothing without a search, or when the page already has enough matches', () => {
      searchFor('')
      expect(fillCalls()).toEqual([])
      component.pageEvent.pageSize = 2
      searchFor('device')
      expect(fillCalls()).toEqual([])
    })

    it('shows a loading indicator while later pages are searched', () => {
      const response = new Subject<{ data: Device[]; totalCount: number }>()
      getDevicesSpy.mockReturnValue(response)
      searchFor('device01')
      fixture.detectChanges()
      expect(component.isSearchingMore()).toBe(true)
      expect(fixture.nativeElement.querySelector('[data-cy="searchingMoreProgress"]')).not.toBeNull()
      expect(fixture.nativeElement.querySelector('[data-cy="searchingMore"]')).not.toBeNull()
      response.next({ data: [], totalCount: 2 })
      response.complete()
      fixture.detectChanges()
      expect(component.isSearchingMore()).toBe(false)
      expect(fixture.nativeElement.querySelector('[data-cy="searchingMoreProgress"]')).toBeNull()
    })

    it('keeps the matches found so far when a later batch fails', () => {
      laterDevices = Array.from({ length: 100 }, (_, i) => later(i, i === 5 ? 'device01-twin' : `other-${i}`))
      getDevicesSpy.mockImplementation((options: { startsFrom: number }) =>
        options.startsFrom === 25 ? of({ data: laterDevices, totalCount: 300 }) : throwError(() => new Error('boom'))
      )
      searchFor('device01')
      expect(component.devices.filteredData.map((d) => d.hostname)).toEqual(['device01', 'device01-twin'])
      expect(component.isSearchingMore()).toBe(false)
    })

    it('drops later matches when the search is cleared', () => {
      laterDevices = [later(1, 'device01-twin')]
      searchFor('device01')
      expect(component.devices.data.length).toBe(3)
      searchFor('')
      expect(component.devices.data.map((d) => d.guid)).toEqual([device01.guid, device02.guid])
    })

    it.each([true, false])(
      'restores the loaded later page after clearing a search with no matches (cloud=%s)',
      (cloudMode) => {
        component.isCloudMode = cloudMode
        const devices = Array.from({ length: 100 }, (_, index) => later(index, `other-${index}`))
        getDevicesSpy.mockImplementation((options: { startsFrom: number; pageSize: number }) =>
          of({ data: devices.slice(options.startsFrom, options.startsFrom + options.pageSize), totalCount: 100 })
        )
        component.pageEvent.startsFrom = 25
        component.getDevices()
        expect(component.devices.data.map((device) => device.guid)).toEqual(
          devices.slice(25, 50).map((device) => device.guid)
        )

        searchFor('no-matching-device')
        expect(component.devices.data).toEqual([])
        getDevicesSpy.mockClear()

        searchFor('')

        expect(component.devices.data.map((device) => device.guid)).toEqual(
          devices.slice(25, 50).map((device) => device.guid)
        )
        expect(component.devices.filteredData.map((device) => device.guid)).toEqual(
          devices.slice(25, 50).map((device) => device.guid)
        )
        expect(getDevicesSpy).not.toHaveBeenCalled()
        expect(component.isSearchingMore()).toBe(false)
      }
    )

    it('removes a selected later match when clearing the search', () => {
      laterDevices = [later(1, 'device01-twin')]
      searchFor('device01')
      const match = component.devices.data.find((device) => device.guid === 'later-guid-1')!
      component.selectedDevices.select(device01, match)

      searchFor('')

      expect(component.selectedDevices.selected).toEqual([device01])
      expect(component.selectedDevices.isSelected(match)).toBe(false)
    })

    it('replaces a selected later match with its refreshed row object', () => {
      laterDevices = [later(1, 'device01-twin')]
      searchFor('device01')
      const match = component.devices.data.find((device) => device.guid === 'later-guid-1')!
      component.selectedDevices.select(match)
      const refreshed = { ...match, friendlyName: 'updated match' }
      laterDevices = [refreshed]

      component.fillPageWithMatches()

      expect(component.selectedDevices.selected).toEqual([refreshed])
      expect(component.selectedDevices.selected[0]).toBe(refreshed)
      expect(component.selectedDevices.isSelected(refreshed)).toBe(true)
      expect(component.selectedDevices.isSelected(match)).toBe(false)
    })

    it('cancels a search in progress when the page reloads', () => {
      const response = new Subject<{ data: Device[]; totalCount: number }>()
      getDevicesSpy.mockReturnValueOnce(response)
      searchFor('device01')
      expect(response.observed).toBe(true)
      getDevicesSpy.mockReturnValue(of({ data: [device01, device02], totalCount: 2 }))
      component.devices.filter = ''
      component.getDevices()
      expect(response.observed).toBe(false)
      expect(component.isSearchingMore()).toBe(false)
    })

    it('searches later pages once typing pauses', () => {
      vi.useFakeTimers()
      try {
        laterDevices = [later(1, 'device01-twin')]
        fixture.detectChanges()
        const input: HTMLInputElement = fixture.nativeElement.querySelector('[data-cy="filterSearch"] input')
        input.value = 'device01'
        input.dispatchEvent(new KeyboardEvent('keyup'))
        expect(fillCalls()).toEqual([])
        vi.advanceTimersByTime(300)
        expect(fillCalls().length).toBe(1)
      } finally {
        vi.useRealTimers()
      }
    })

    it.each([
      { cloud: true, before: '', after: 'unique' },
      { cloud: false, before: '', after: 'unique' },
      { cloud: true, before: 'device', after: 'unique' },
      { cloud: false, before: 'device', after: 'unique' },
      { cloud: true, before: 'unique', after: '' },
      { cloud: false, before: 'unique', after: '' }
    ])('resets a later page when changing $before to $after (cloud=$cloud)', ({ cloud, before, after }) => {
      component.isCloudMode = cloud
      const devices = Array.from({ length: 100 }, (_, index) =>
        later(index, index === 30 ? 'unique' : `device-${index}`)
      )
      getDevicesSpy.mockImplementation((options: { startsFrom: number; pageSize: number }) =>
        of({ data: devices.slice(options.startsFrom, options.startsFrom + options.pageSize), totalCount: 100 })
      )
      component.setSearch(before)
      component.pageEvent.startsFrom = 25
      component.paginator.pageIndex = 1
      component.getDevices()
      getDevicesSpy.mockClear()

      vi.useFakeTimers()
      try {
        const input: HTMLInputElement = fixture.nativeElement.querySelector('[data-cy="filterSearch"] input')
        input.value = after
        input.dispatchEvent(new KeyboardEvent('keyup'))
        expect(component.pageEvent.startsFrom).toBe(0)
        expect(component.paginator.pageIndex).toBe(0)
        expect(getDevicesSpy).not.toHaveBeenCalled()
        vi.advanceTimersByTime(299)
        expect(getDevicesSpy).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(getDevicesSpy.mock.calls[0][0]).toEqual(expect.objectContaining({ startsFrom: 0, pageSize: 25 }))
        expect(component.devices.filteredData.map((device) => device.guid)).toEqual(
          after ? [devices[30].guid] : devices.slice(0, 25).map((device) => device.guid)
        )
      } finally {
        vi.useRealTimers()
      }
    })

    it('does not reset a later page for an equivalent normalized search', () => {
      component.setSearch('device')
      component.pageEvent.startsFrom = 25
      component.paginator.pageIndex = 1
      const input: HTMLInputElement = fixture.nativeElement.querySelector('[data-cy="filterSearch"] input')
      input.value = ' DEVICE '
      input.dispatchEvent(new KeyboardEvent('keyup'))
      expect(component.pageEvent.startsFrom).toBe(25)
      expect(component.paginator.pageIndex).toBe(1)
    })

    it.each(['device02', ''])('immediately cancels an obsolete scan when typing %j', (term) => {
      vi.useFakeTimers()
      try {
        const response = new Subject<{ data: Device[]; totalCount: number }>()
        getDevicesSpy.mockReturnValueOnce(response)
        searchFor('device01')
        expect(response.observed).toBe(true)
        getDevicesSpy.mockClear()
        getDevicesSpy.mockReturnValue(of({ data: [], totalCount: 2 }))

        const input: HTMLInputElement = fixture.nativeElement.querySelector('[data-cy="filterSearch"] input')
        input.value = term
        input.dispatchEvent(new KeyboardEvent('keyup'))

        expect(response.observed).toBe(false)
        expect(component.isSearchingMore()).toBe(false)
        response.next({ data: Array.from({ length: 100 }, (_, index) => later(index)), totalCount: 300 })
        expect(getDevicesSpy).not.toHaveBeenCalled()
        vi.advanceTimersByTime(299)
        expect(getDevicesSpy).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(getDevicesSpy).toHaveBeenCalledTimes(term ? 1 : 0)
      } finally {
        vi.useRealTimers()
      }
    })
  })

  describe('search highlight', () => {
    // jsdom has no CSS Custom Highlight API, so a fake records what would be painted.
    let highlights: Map<string, { ranges: Range[] }>
    beforeEach(() => {
      highlights = new Map()
      const api: HighlightApi = { registry: highlights, create: (ranges) => ({ ranges }) }
      highlightApi = api
    })

    const type = (text: string): void => {
      const input: HTMLInputElement = fixture.nativeElement.querySelector('[data-cy="filterSearch"] input')
      input.value = text
      input.dispatchEvent(new KeyboardEvent('keyup'))
      fixture.detectChanges()
      TestBed.tick()
    }

    it('highlights what the search box matches in the table cells', () => {
      fixture.detectChanges()
      type('  Device02 ')
      expect(component.searchTerm()).toBe('Device02')
      expect(component.devices.filter).toBe('device02')
      const painted = highlights.get('devices-filter')?.ranges.map((r) => r.toString()) ?? []
      expect(painted).toEqual(['device02'])
    })

    it('highlights matches in tags and GUIDs too', () => {
      component.isCloudMode = true
      fixture.detectChanges()
      type('common01')
      expect(highlights.get('devices-filter')?.ranges.map((r) => r.toString())).toEqual(['Common01', 'Common01'])
      type('4243-ewdse')
      expect(highlights.get('devices-filter')?.ranges.map((r) => r.toString())).toEqual(['4243-ewdse'])
    })

    it('clears the highlight when the search box is emptied', () => {
      fixture.detectChanges()
      type('device')
      expect(highlights.has('devices-filter')).toBe(true)
      type('')
      expect(highlights.has('devices-filter')).toBe(false)
    })
  })

  it('should show a product type chip only for a device that has one', () => {
    component.isCloudMode = false
    const rows = [
      { ...device01, guid: 'with-type', productType: 'vPro' },
      { ...device01, guid: 'without-type', productType: undefined, deviceInfo: undefined }
    ] as Device[]
    getDevicesSpy.mockReturnValue(of({ data: rows, totalCount: rows.length }))
    component.getDevices()
    fixture.detectChanges()

    const chips: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.product-type-chip'))

    expect(chips.map((chip) => chip.textContent!.trim())).toEqual(['vPro'])
  })

  describe('getProductType', () => {
    it('should prefer the productType stored on the device record', () => {
      const device = { ...device01, productType: 'ISM', deviceInfo: { fwSku: '8' } } as Device
      expect(component.getProductType(device)).toBe('ISM')
    })

    it('should return ISM when bit 4 (0x10) is set', () => {
      const device = { ...device01, deviceInfo: { fwSku: '16' } } as Device // 0x10 = 16
      expect(component.getProductType(device)).toBe('ISM')
    })

    it('should return vPro when bit 3 (0x08) is set and bit 4 is not', () => {
      const device = { ...device01, deviceInfo: { fwSku: '8' } } as Device // 0x08 = 8
      expect(component.getProductType(device)).toBe('vPro')
    })

    it('should return ISM when both bit 4 and bit 3 are set (ISM takes priority)', () => {
      const device = { ...device01, deviceInfo: { fwSku: '24' } } as Device // 0x18 = 24
      expect(component.getProductType(device)).toBe('ISM')
    })

    it('should return non-vPro when neither bit is set', () => {
      const device = { ...device01, deviceInfo: { fwSku: '4' } } as Device // 0x04 = 4
      expect(component.getProductType(device)).toBe('non-vPro')
    })

    it('should return an empty value when fwSku is undefined', () => {
      const device = { ...device01, deviceInfo: undefined } as Device
      expect(component.getProductType(device)).toBe('')
    })

    it('should return an empty value when fwSku is not a number', () => {
      const device = { ...device01, deviceInfo: { fwSku: 'notanumber' } } as Device
      expect(component.getProductType(device)).toBe('')
    })
  })

  describe('getConnectionType', () => {
    it('should use the connectionType recorded by Console', () => {
      expect(component.getConnectionType({ ...device01, connectionType: 'CIRA' } as Device)).toBe('CIRA')
      expect(
        component.getConnectionType({ ...device01, connectionType: 'Direct', mpsusername: 'admin' } as Device)
      ).toBe('Direct')
    })

    it('should fall back to the MPS username for legacy rows', () => {
      expect(component.getConnectionType({ ...device01, mpsusername: 'admin' } as Device)).toBe('CIRA')
      expect(component.getConnectionType(device01)).toBe('Direct')
    })

    it('should show the connectionType column in enterprise mode', () => {
      component.isCloudMode = false
      expect(component.displayedColumns).toContain('connectionType')
      component.isCloudMode = true
      expect(component.displayedColumns).not.toContain('connectionType')
    })
  })

  describe('getConnectionState', () => {
    it('should report whether a CIRA device is connected', () => {
      const cira = { ...device01, connectionType: 'CIRA' } as Device
      expect(component.getConnectionState({ ...cira, connectionStatus: true })).toBe('connected')
      expect(component.getConnectionState({ ...cira, connectionStatus: false })).toBe('disconnected')
    })

    it('should report no state for a Direct device', () => {
      const direct = { ...device01, connectionType: 'Direct', connectionStatus: true } as Device
      expect(component.getConnectionState(direct)).toBe('')
    })

    it('should render the icon and state for CIRA rows and only the type for a Direct row', () => {
      translate.setTranslation('en', english, true)
      component.isCloudMode = false
      const rows = [
        { ...device01, guid: 'cira-up', connectionType: 'CIRA', connectionStatus: true },
        { ...device01, guid: 'cira-down', connectionType: 'CIRA', connectionStatus: false },
        { ...device01, guid: 'direct', connectionType: 'Direct', connectionStatus: true }
      ] as Device[]
      getDevicesSpy.mockReturnValue(of({ data: rows, totalCount: rows.length }))
      component.getDevices()
      fixture.detectChanges()

      const cells: HTMLElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('mat-cell[data-cy="connectionType"]')
      )
      const text = cells.map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim())
      const icons = cells.map((cell) => cell.querySelector<HTMLElement>('[data-cy="connectionState"]'))

      expect(cells.length).toBe(3)
      expect(icons[0]!.textContent!.trim()).toBe('link')
      expect(icons[0]!.classList).toContain('mat-text-primary')
      expect(text[0]).toContain('CIRA · Connected')
      expect(icons[1]!.textContent!.trim()).toBe('link_off')
      expect(icons[1]!.classList).not.toContain('mat-text-primary')
      expect(text[1]).toContain('CIRA · Disconnected')
      expect(icons[2]).toBeNull()
      expect(text[2]).toBe('Direct')
    })
  })

  describe('getControlMode', () => {
    it('should return acm for admin control mode', () => {
      const device = { ...device01, deviceInfo: { currentMode: 'admin control mode' } } as Device
      expect(component.getControlMode(device)).toBe('acm')
    })

    it('should return acm when currentMode is just "admin"', () => {
      const device = { ...device01, deviceInfo: { currentMode: 'admin' } } as Device
      expect(component.getControlMode(device)).toBe('acm')
    })

    it('should return ccm for client control mode', () => {
      const device = { ...device01, deviceInfo: { currentMode: 'client control mode' } } as Device
      expect(component.getControlMode(device)).toBe('ccm')
    })

    it('should return ccm when currentMode is just "client"', () => {
      const device = { ...device01, deviceInfo: { currentMode: 'client' } } as Device
      expect(component.getControlMode(device)).toBe('ccm')
    })

    it('should return unknown when currentMode is empty', () => {
      const device = { ...device01, deviceInfo: { currentMode: '' } } as Device
      expect(component.getControlMode(device)).toBe('unknown')
    })

    it('should return notActivated for the literal "not activated" value', () => {
      const device = { ...device01, deviceInfo: { currentMode: 'not activated' } } as Device
      expect(component.getControlMode(device)).toBe('notActivated')
    })

    it('should return unknown when deviceInfo is missing', () => {
      const device = { ...device01, deviceInfo: undefined } as Device
      expect(component.getControlMode(device)).toBe('unknown')
    })

    it('should return unknown for an unrecognized control mode', () => {
      const device = { ...device01, deviceInfo: { currentMode: 'some other mode' } } as Device
      expect(component.getControlMode(device)).toBe('unknown')
    })
  })

  describe('server-side sort', () => {
    beforeEach(() => {
      getDevicesSpy.mockClear()
    })

    it.each([
      [
        'hostname',
        'desc',
        'hostname desc'
      ],
      [
        'guid',
        'asc',
        'guid asc'
      ],
      [
        'status',
        'desc',
        'connectionStatus desc'
      ]
    ] as const)('should request %s %s from the server', (active, direction, orderBy) => {
      component.sortChanged({ active, direction })
      expect(component.pageEvent.orderBy).toBe(orderBy)
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ orderBy }))
    })

    it('should return to the server default order when the sort is cleared', () => {
      component.sortChanged({ active: 'hostname', direction: 'asc' })
      component.sortChanged({ active: 'hostname', direction: '' })
      expect(component.pageEvent.orderBy).toBeUndefined()
      expect(getDevicesSpy).toHaveBeenLastCalledWith(expect.objectContaining({ orderBy: undefined }))
    })

    it('should ignore a column the server cannot sort', () => {
      component.sortChanged({ active: 'tags', direction: 'asc' })
      expect(component.pageEvent.orderBy).toBeUndefined()
    })

    it('should go back to the first page when the order changes', () => {
      component.pageEvent.startsFrom = 50
      component.sortChanged({ active: 'hostname', direction: 'asc' })
      expect(component.pageEvent.startsFrom).toBe(0)
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ startsFrom: 0 }))
    })

    it('should keep the order when switching tabs', () => {
      component.sortChanged({ active: 'hostname', direction: 'desc' })
      component.onTabChange(1)
      expect(getDevicesSpy).toHaveBeenLastCalledWith(expect.objectContaining({ orderBy: 'hostname desc' }))
    })

    it('should not reorder the loaded page in the browser', () => {
      fixture.detectChanges()
      expect(component.devices.sort).toBeFalsy()
    })

    const header = (column: string): HTMLElement | null =>
      fixture.nativeElement.querySelector(`mat-header-cell.mat-column-${column}`)
    const sortable = (column: string): boolean => header(column)?.classList.contains('mat-sort-header') ?? false

    it('should render sort headers on host name, GUID and status but not tags (cloud mode)', () => {
      component.isCloudMode = true
      fixture.detectChanges()
      expect(sortable('hostname')).toBe(true)
      expect(sortable('guid')).toBe(true)
      expect(sortable('status')).toBe(true)
      expect(header('tags')).not.toBeNull()
      expect(sortable('tags')).toBe(false)
    })

    it('should render a sort header on host name (console mode)', () => {
      component.isCloudMode = false
      fixture.detectChanges()
      expect(sortable('hostname')).toBe(true)
      expect(header('tags')).not.toBeNull()
      expect(sortable('tags')).toBe(false)
    })

    it('should keep only the latest list response when sorts overlap', () => {
      const first = new Subject<{ data: Device[]; totalCount: number }>()
      const second = new Subject<{ data: Device[]; totalCount: number }>()
      getDevicesSpy.mockReturnValueOnce(first).mockReturnValueOnce(second)

      component.sortChanged({ active: 'hostname', direction: 'asc' })
      component.sortChanged({ active: 'hostname', direction: 'desc' })
      expect(component.isLoading()).toBe(true)
      second.next({ data: [device02, device01], totalCount: 2 })
      second.complete()
      first.next({ data: [device01, device02], totalCount: 2 })
      first.complete()

      expect(first.observed).toBe(false)
      expect(component.devices.data.map((d) => d.guid)).toEqual([device02.guid, device01.guid])
      expect(component.isLoading()).toBe(false)
    })

    it('should stop a pending list request when destroyed', () => {
      const pending = new Subject<{ data: Device[]; totalCount: number }>()
      getDevicesSpy.mockReturnValueOnce(pending)
      component.getDevices()
      component.ngOnDestroy()
      expect(pending.observed).toBe(false)
    })

    it('should restore the sort arrow when the table is rebuilt', () => {
      component.isCloudMode = true
      fixture.detectChanges()
      component.sortChanged({ active: 'hostname', direction: 'desc' })

      fixture.detectChanges()
      expect(fixture.debugElement.query(By.directive(MatSort))).not.toBeNull()

      // An empty result replaces the table with the empty state; data brings it back.
      getDevicesSpy.mockReturnValueOnce(of({ data: [], totalCount: 0 }))
      component.getDevices()
      fixture.detectChanges()
      expect(fixture.debugElement.query(By.directive(MatSort))).toBeNull()
      component.getDevices()
      fixture.detectChanges()

      const sort = fixture.debugElement.query(By.directive(MatSort)).injector.get(MatSort)
      expect(sort.active).toBe('hostname')
      expect(sort.direction).toBe('desc')
      expect(header('hostname')?.getAttribute('aria-sort')).toBe('descending')
    })

    it('should request the server order when a header is clicked', () => {
      component.isCloudMode = true
      fixture.detectChanges()
      getDevicesSpy.mockClear()
      header('hostname')!.click()
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ orderBy: 'hostname asc', startsFrom: 0 }))
    })
  })

  describe('onTabChange / server-side counts (cloud mode)', () => {
    beforeEach(() => {
      component.isCloudMode = true
      getDevicesSpy.mockClear()
    })

    it('should never filter by status regardless of tab, since cloud has no discovered/managed tabs', () => {
      component.onTabChange(0)
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ status: undefined }))
      component.onTabChange(1)
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ status: undefined }))
    })

    it('should reset paging to the first page when switching tabs', () => {
      component.pageEvent.startsFrom = 50
      component.onTabChange(1)
      expect(component.pageEvent.startsFrom).toBe(0)
    })

    it('should derive counts from the paginated device response instead of the stats endpoint', () => {
      const getStatsSpy = TestBed.inject(DevicesService).getStats as unknown as MockInstance
      getStatsSpy.mockClear()
      component.onTabChange(0)
      expect(getStatsSpy).not.toHaveBeenCalled()
      expect(component.allCount).toBe(1)
    })

    it('should use the total count regardless of active tab', () => {
      component.onTabChange(0)
      expect(component.currentTabCount).toBe(1)
      component.onTabChange(1)
      expect(component.currentTabCount).toBe(1)
    })

    it('should never treat any tab as the discovered tab', () => {
      component.onTabChange(0)
      expect(component.isDiscoveredTab).toBe(false)
    })

    it('should not show the control mode column', () => {
      expect(component.displayedColumns).not.toContain('controlMode')
    })
  })

  describe('onTabChange / server-side counts (console mode)', () => {
    beforeEach(() => {
      component.isCloudMode = false
      getDevicesSpy.mockClear()
    })

    it('should default to the Managed tab', () => {
      expect(component.activeTab()).toBe(0)
    })

    it('should request activated (managed) devices from the server on tab 0', () => {
      component.onTabChange(0)
      expect(component.activeTab()).toBe(0)
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 'activated' }))
    })

    it('should request discovered devices from the server on tab 1', () => {
      component.onTabChange(1)
      expect(component.activeTab()).toBe(1)
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 'discovered' }))
    })

    it('should set currentTabCount from the active tab', () => {
      component.onTabChange(0)
      expect(component.currentTabCount).toBe(7)
      component.onTabChange(1)
      expect(component.currentTabCount).toBe(3)
    })

    it('should treat tab 0 as managed and tab 1 as the discovered tab', () => {
      component.onTabChange(0)
      expect(component.isDiscoveredTab).toBe(false)
      component.onTabChange(1)
      expect(component.isDiscoveredTab).toBe(true)
    })

    it('should show the control mode column only on the managed tab', () => {
      component.onTabChange(0)
      expect(component.displayedColumns).toContain('controlMode')

      component.onTabChange(1)
      expect(component.displayedColumns).not.toContain('controlMode')
    })
  })

  describe('actions column', () => {
    const table = (): HTMLElement => (fixture.nativeElement as HTMLElement).querySelector('mat-table')!
    const renderedButtons = (): number =>
      table().querySelector('mat-row')!.querySelectorAll('.mat-column-actions button').length

    const render = async (): Promise<void> => {
      fixture.autoDetectChanges()
      await fixture.whenStable()
    }

    it('should be the last column in cloud mode', () => {
      component.isCloudMode = true
      expect(component.displayedColumns.at(-1)).toBe('actions')
    })

    it('should be the last column in console mode', () => {
      component.isCloudMode = false
      expect(component.displayedColumns.at(-1)).toBe('actions')
    })

    it('should be sized to the buttons of a cloud row', async () => {
      component.isCloudMode = true
      await render()
      expect(renderedButtons()).toBe(4)
      expect(table().style.getPropertyValue('--action-count')).toBe('4')
    })

    it('should be sized to the buttons of a managed row', async () => {
      component.isCloudMode = false
      await render()
      expect(renderedButtons()).toBe(5)
      expect(table().style.getPropertyValue('--action-count')).toBe('5')
    })

    it('should be sized to the buttons of a discovered row', async () => {
      component.isCloudMode = false
      component.onTabChange(1)
      await render()
      expect(renderedButtons()).toBe(2)
      expect(table().style.getPropertyValue('--action-count')).toBe('2')
    })

    // Adopt opens the edit dialog with the eligibility check, so Edit would be a way around it.
    it('should offer Adopt instead of Edit on a discovered row', async () => {
      component.isCloudMode = false
      component.onTabChange(1)
      await render()
      const icons = Array.from(table().querySelector('mat-row')!.querySelectorAll('.mat-column-actions mat-icon')).map(
        (icon) => icon.textContent?.trim()
      )
      expect(icons).toContain('how_to_reg')
      expect(icons).not.toContain('edit')
    })

    describe('status icon', () => {
      const actionsCell = (): HTMLElement => table().querySelector('mat-row')!.querySelector('.mat-column-actions')!

      beforeEach(async () => {
        await render()
        vi.useFakeTimers()
      })

      afterEach(() => {
        vi.useRealTimers()
      })

      it('should sit before the buttons of a row that sent a power action', async () => {
        component.sendPowerAction(device01.guid, 2)
        await vi.advanceTimersByTimeAsync(100)

        expect(actionsCell().firstElementChild?.textContent?.trim()).toBe('check_circle')
        expect(actionsCell().lastElementChild?.querySelectorAll('button').length).toBe(component.actionCount)
      })

      it('should be the only content of a selected row after a bulk power action', async () => {
        component.devices.data.forEach((d) => component.selectedDevices.select(d))
        component.bulkPowerAction(2)
        await vi.advanceTimersByTimeAsync(100)

        expect(actionsCell().children.length).toBe(1)
        expect(actionsCell().textContent?.trim()).toBe('check_circle')
      })
    })
  })

  describe('isNoData', () => {
    it('should return false when the table has entries regardless of totalCount', () => {
      component.devices.data = [device01]
      component.isLoading.set(false)
      component.totalCount.set(0) // filtered tab has 0 — should not trigger no-data
      expect(component.isNoData()).toBe(false)
    })

    it('should return true only when the table is empty and not loading', () => {
      component.devices.data = []
      component.isLoading.set(false)
      expect(component.isNoData()).toBe(true)
    })

    it('should return false when loading even if the table is empty', () => {
      component.devices.data = []
      component.isLoading.set(true)
      expect(component.isNoData()).toBe(false)
    })
  })

  describe('empty state', () => {
    const emptyState = (): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector('app-empty-state')
    const render = async (): Promise<void> => {
      fixture.autoDetectChanges()
      await fixture.whenStable()
    }
    const loadNothing = async (): Promise<void> => {
      getDevicesSpy.mockReturnValue(of({ data: [], totalCount: 0 }))
      component.getDevices()
      await render()
    }

    it('should not show when there are devices', async () => {
      await render()
      expect(emptyState()).toBeNull()
    })

    it('should explain how devices get listed in cloud mode', async () => {
      component.isCloudMode = true
      await loadNothing()
      expect(emptyState()?.querySelector('h3')?.textContent).toContain('devices.noData.value')
      expect(emptyState()?.querySelector('p')?.textContent).toContain('devices.noDataDescriptionCloud.value')
    })

    it('should explain how to add a device in console mode', async () => {
      component.isCloudMode = false
      await loadNothing()
      expect(emptyState()?.querySelector('h3')?.textContent).toContain('devices.noData.value')
      expect(emptyState()?.querySelector('p')?.textContent).toContain('devices.noDataDescriptionConsole.value')
    })

    it('should open the add device dialog from its button', async () => {
      const dialogRefSpyObj = createSpyObj({ afterClosed: of({}), close: null })
      const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
      await loadNothing()
      emptyState()!.querySelector('button')!.click()
      expect(dialogSpy).toHaveBeenCalledTimes(1)
    })

    it('should only say nothing matched when tags are filtered', async () => {
      getTagsSpy.mockReturnValue(of(['tagA']))
      component.filteredTags.set(['tagA'])
      await loadNothing()
      expect(emptyState()?.querySelector('h3')?.textContent).toContain('devices.noDataFilter.value')
      expect(emptyState()?.querySelector('p')).toBeNull()
      expect(emptyState()?.querySelector('button')).toBeNull()
    })

    it('should not offer to add a device on the discovered tab', async () => {
      component.isCloudMode = false
      getDevicesSpy.mockReturnValue(of({ data: [], totalCount: 0 }))
      component.onTabChange(1)
      await render()
      expect(emptyState()?.querySelector('h3')?.textContent).toContain('devices.noData.value')
      expect(emptyState()?.querySelector('p')).toBeNull()
      expect(emptyState()?.querySelector('button')).toBeNull()
    })
  })

  describe('rendering changes that arrive without user interaction', () => {
    const renderedText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? ''

    afterEach(() => {
      vi.useRealTimers()
    })

    it('should show the power state fetched after a power action', async () => {
      component.isCloudMode = true
      component.powerStates = { 2: 'On', 8: 'Off' }
      fixture.autoDetectChanges()
      await fixture.whenStable()
      expect(renderedText()).toContain('Power: On')

      vi.useFakeTimers()
      const getPowerStateSpy = TestBed.inject(DevicesService).getPowerState as unknown as MockInstance
      getPowerStateSpy.mockReturnValue(of({ powerstate: 8 }))
      component.sendPowerAction(device01.guid, 8)
      await vi.advanceTimersByTimeAsync(2100)

      expect(renderedText()).toContain('Power: Off')
    })

    it('should remove the success icon when the power action response is reset', async () => {
      fixture.autoDetectChanges()
      await fixture.whenStable()

      vi.useFakeTimers()
      component.sendPowerAction(device01.guid, 2)
      await vi.advanceTimersByTimeAsync(100)
      expect(renderedText()).toContain('check_circle')

      await vi.advanceTimersByTimeAsync(5000)
      expect(renderedText()).not.toContain('check_circle')
    })

    it('should update the tab counts when stats arrive after the device list', async () => {
      const getStatsSpy = TestBed.inject(DevicesService).getStats as unknown as MockInstance
      getStatsSpy.mockReturnValue(of({ totalCount: 1, activatedCount: 1, discoveredCount: 0 }))
      component.isCloudMode = false
      fixture.autoDetectChanges()
      await fixture.whenStable()
      expect(renderedText()).toContain('devices.tabs.discovered.value (0)')

      const lateStats = new Subject<{ totalCount: number; activatedCount: number; discoveredCount: number }>()
      getStatsSpy.mockReturnValue(lateStats)
      component.getDevices()
      await fixture.whenStable()
      lateStats.next({ totalCount: 4, activatedCount: 1, discoveredCount: 3 })
      await fixture.whenStable()

      expect(renderedText()).toContain('devices.tabs.discovered.value (3)')
    })

    describe('editing tags', () => {
      let warnSpy: MockInstance

      beforeEach(async () => {
        fixture.autoDetectChanges()
        // Material re-renders once after the first pass; wait it out so only the edit can refresh the view.
        do {
          await fixture.whenStable()
          await new Promise((resolve) => setTimeout(resolve))
        } while (!fixture.isStable())
        expect(renderedText()).toContain('tagA')

        // The save stays pending so the reload cannot be what updates the row.
        updateDeviceSpy.mockReturnValue(new Subject<Device>())
        warnSpy = vi.spyOn(console, 'warn')
        vi.spyOn(TestBed.inject(MatDialog), 'open').mockImplementation(((_component: unknown, config: any) => {
          config.data.splice(0, config.data.length, 'tagEdited')
          return createSpyObj({ afterClosed: of(true), close: null })
        }) as any)
      })

      it('should show the edited tags when the tags dialog closes', async () => {
        component.editTagsForDevice(device01.guid)
        await fixture.whenStable()

        expect(renderedText()).toContain('tagEdited')
        expect(renderedText()).not.toContain('tagA')
        expect(() => TestBed.inject(ApplicationRef).tick()).not.toThrow()
        expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining('NG0956'))
      })

      it('should show the bulk-edited tags when the tags dialog closes', async () => {
        component.devices.data.forEach((d) => component.selectedDevices.select(d))
        component.bulkEditTags()
        await fixture.whenStable()

        expect(renderedText()).toContain('tagEdited')
        expect(renderedText()).not.toContain('tagCommon01')
        expect(() => TestBed.inject(ApplicationRef).tick()).not.toThrow()
      })
    })
  })

  describe('discovered device pane (console mode)', () => {
    let navigateSpy: MockInstance

    beforeEach(() => {
      component.isCloudMode = false
      navigateSpy = vi.spyOn(component.router, 'navigate').mockImplementation((() => Promise.resolve(true)) as any)
    })

    it('opens the device page for a managed device', async () => {
      component.onTabChange(0)
      await component.openDevice(device01)
      expect(navigateSpy).toHaveBeenCalledWith(['/devices/12324-4243-ewdsd'])
      expect(component.paneDevice()).toBeNull()
      expect(resolveSpy).not.toHaveBeenCalled()
    })

    describe('a device added while Console could not reach it', () => {
      let unresolved: Device

      beforeEach(() => {
        unresolved = { ...device01, deviceInfo: { ...device01.deviceInfo, guidUnresolved: true } } as Device
        component.onTabChange(0)
      })

      it('asks Console for the real GUID and opens the device under it', async () => {
        resolveSpy.mockReturnValue(of({ ...device01, guid: 'amt-uuid' }))
        await component.openDevice(unresolved)
        expect(resolveSpy).toHaveBeenCalledWith(device01.guid)
        expect(navigateSpy).toHaveBeenCalledWith(['/devices/amt-uuid'])
      })

      it('opens the device as it is when it is still a placeholder', async () => {
        resolveSpy.mockReturnValue(of(unresolved))
        await component.openDevice(unresolved)
        expect(navigateSpy).toHaveBeenCalledWith([`/devices/${device01.guid}`])
      })

      it('shows why the check failed and stays on the list', async () => {
        const message = '10.0.0.5 could not be reached. Check the hostname and the network.'
        resolveSpy.mockReturnValue(throwError(() => ({ status: 400, error: { message } })))
        const snackSpy = vi.spyOn(TestBed.inject(MatSnackBar), 'open')

        await component.openDevice(unresolved)

        expect(snackSpy).toHaveBeenCalledWith(message, undefined, expect.anything())
        expect(navigateSpy).not.toHaveBeenCalled()
      })

      it('opens the device as it is when the check itself fails', async () => {
        resolveSpy.mockReturnValue(throwError(() => ({ status: 500 })))
        await component.openDevice(unresolved)
        expect(navigateSpy).toHaveBeenCalledWith([`/devices/${device01.guid}`])
      })

      it('offers to delete the entry when the device is already registered', async () => {
        resolveSpy.mockReturnValue(throwError(() => ({ status: 409 })))
        const dialogRefSpyObj = createSpyObj({ afterClosed: of(true), close: null })
        const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
        sendDeactivateSpy.mockClear()

        await component.openDevice(unresolved)

        expect(dialogSpy).toHaveBeenCalled()
        expect(sendDeactivateSpy).toHaveBeenCalledWith(device01.guid)
        expect(navigateSpy).not.toHaveBeenCalled()
      })

      it('names both records when Console says which one the device already has', async () => {
        const existing = { ...device01, guid: 'b002e188-57fb-6c79-f3b6-48210b8764b2', friendlyName: 'amt-21' }
        component.devices.data = [existing]
        resolveSpy.mockReturnValue(
          throwError(() => ({
            status: 409,
            error: { message: 'this device is already registered as B002E188-57FB-6C79-F3B6-48210B8764B2' }
          }))
        )
        const dialogRefSpyObj = createSpyObj({ afterClosed: of(false), close: null })
        const dialogSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)

        await component.openDevice({ ...unresolved, friendlyName: 'lab-pc', hostname: '10.0.0.5' })

        expect(dialogSpy).toHaveBeenCalledWith(expect.anything(), {
          data: {
            message: 'devices.unresolved.duplicateOf',
            params: { duplicate: 'lab-pc (10.0.0.5)', existing: `amt-21 (${existing.hostname})` }
          }
        })
      })

      it('keeps the entry when the user declines', async () => {
        resolveSpy.mockReturnValue(throwError(() => ({ status: 409 })))
        const dialogRefSpyObj = createSpyObj({ afterClosed: of(false), close: null })
        vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(dialogRefSpyObj)
        sendDeactivateSpy.mockClear()

        await component.openDevice(unresolved)

        expect(sendDeactivateSpy).not.toHaveBeenCalled()
      })
    })

    it('opens the pane instead of the device page for a discovered device', async () => {
      component.onTabChange(1)
      await component.openDevice(device01)
      expect(navigateSpy).not.toHaveBeenCalled()
      expect(component.paneDevice()).toBe(device01)
    })

    it('shows the latest copy of a discovered device rather than the cached row', async () => {
      const latest = {
        ...device01,
        deviceInfo: { ...device01.deviceInfo, lastSynced: new Date('2026-10-29T10:13:32Z') }
      } as Device
      const response = new Subject<Device>()
      getDeviceSpy.mockReturnValue(response)
      component.onTabChange(1)
      await component.openDevice(device01)
      expect(getDeviceSpy).toHaveBeenCalledWith(device01.guid)
      expect(component.paneDevice()).toBe(device01)
      response.next(latest)
      expect(component.paneDevice()).toBe(latest)
    })

    it('keeps the cached device when fetching the latest copy fails', async () => {
      getDeviceSpy.mockReturnValue(throwError(() => new Error('offline')))
      component.onTabChange(1)
      await component.openDevice(device01)
      expect(component.paneDevice()).toBe(device01)
      expect(component.paneLoadError()).toBe(true)
    })

    it('flags a load error when the fetch completes without a value (gateway timeout)', async () => {
      getDeviceSpy.mockReturnValue(EMPTY)
      component.onTabChange(1)
      await component.openDevice(device01)
      expect(component.paneDevice()).toBe(device01)
      expect(component.paneLoadError()).toBe(true)
    })

    it('clears the load error when the pane is closed or the fetch succeeds', async () => {
      getDeviceSpy.mockReturnValue(throwError(() => new Error('offline')))
      component.onTabChange(1)
      await component.openDevice(device01)
      expect(component.paneLoadError()).toBe(true)
      component.closePane()
      expect(component.paneLoadError()).toBe(false)
      getDeviceSpy.mockReturnValue(of(device01))
      await component.openDevice(device01)
      expect(component.paneLoadError()).toBe(false)
    })

    it('ignores a late response after the pane has closed', async () => {
      const response = new Subject<Device>()
      getDeviceSpy.mockReturnValue(response)
      component.onTabChange(1)
      await component.openDevice(device01)
      component.closePane()
      response.next(device01)
      expect(component.paneDevice()).toBeNull()
    })

    it('uses the current direction when creating the overlay', () => {
      directionality.dir = 'rtl'
      fixture.detectChanges()
      expect(TestBed.inject(OverlayContainer).getContainerElement().querySelector('[dir="rtl"]')).not.toBeNull()
    })

    it('updates direction while the pane is open and unsubscribes on destroy', async () => {
      fixture.detectChanges()
      component.onTabChange(1)
      await component.openDevice(device01)
      fixture.detectChanges()
      const container = TestBed.inject(OverlayContainer).getContainerElement()
      const setDirection = vi.spyOn(OverlayRef.prototype, 'setDirection')

      for (const dir of ['rtl', 'ltr'] as const) {
        directionality.dir = dir
        expect(container.querySelector(`[dir="${dir}"] app-discovered-device-pane`)).not.toBeNull()
        expect(component.paneDevice()).toBe(device01)
      }

      fixture.destroy()
      setDirection.mockClear()
      directionality.change.emit('rtl')
      expect(setDirection).not.toHaveBeenCalled()
    })

    it('ignores Enter pressed on a control inside the row', async () => {
      component.onTabChange(1)
      const row = document.createElement('div')
      const button = document.createElement('button')
      row.appendChild(button)
      row.addEventListener('keydown', (e) => void component.openDevice(device01, e))
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      expect(component.paneDevice()).toBeNull()
    })

    it('returns focus to the row that opened the pane when it closes', async () => {
      component.onTabChange(1)
      const row = document.createElement('div')
      row.tabIndex = 0
      document.body.appendChild(row)
      row.addEventListener('click', (e) => void component.openDevice(device01, e))
      row.click()
      expect(component.paneDevice()).toBe(device01)
      component.closePane()
      expect(component.paneDevice()).toBeNull()
      expect(document.activeElement).toBe(row)
      row.remove()
    })

    it('closes the pane when switching tabs', async () => {
      component.onTabChange(1)
      await component.openDevice(device01)
      component.onTabChange(0)
      expect(component.paneDevice()).toBeNull()
    })

    it('preserves the row and restores focus after refreshed devices are reordered', () => {
      component.onTabChange(1)
      fixture.detectChanges()
      const host: HTMLElement = fixture.nativeElement
      const row = host.querySelector<HTMLElement>('mat-row')!
      row.click()
      fixture.detectChanges()
      const refreshed = { ...component.devices.data[0], hostname: 'device01-renamed' }
      getDevicesSpy.mockReturnValue(of({ data: [{ ...device02 }, refreshed], totalCount: 2 }))

      component.getDevices()
      fixture.detectChanges()

      expect(host.querySelector('mat-row.pane-open')).toBe(row)
      expect(row.textContent).toContain('device01-renamed')
      expect(component.paneDevice()?.hostname).toBe('device01-renamed')
      component.closePane()
      expect(document.activeElement).toBe(row)
    })

    it('clears the load error when a list refresh replaces the open device', async () => {
      getDeviceSpy.mockReturnValue(throwError(() => new Error('offline')))
      component.onTabChange(1)
      await component.openDevice(device01)
      expect(component.paneLoadError()).toBe(true)

      getDevicesSpy.mockReturnValue(of({ data: [{ ...device01 }, device02], totalCount: 2 }))
      component.getDevices()

      expect(component.paneDevice()?.guid).toBe(device01.guid)
      expect(component.paneLoadError()).toBe(false)
    })

    it('keeps the pane on the refreshed device after a reload, and closes it if the device is gone', async () => {
      component.onTabChange(1)
      await component.openDevice(device01)
      const refreshed = { ...device01, hostname: 'device01-renamed' }
      getDevicesSpy.mockReturnValue(of({ data: [refreshed, device02], totalCount: 2 }))
      component.getDevices()
      expect(component.paneDevice()?.hostname).toBe('device01-renamed')

      getDevicesSpy.mockReturnValue(of({ data: [device02], totalCount: 1 }))
      component.getDevices()
      expect(component.paneDevice()).toBeNull()
    })
  })

  describe('adopt a discovered device', () => {
    // FW SKU bit 0x08 marks vPro; admin control mode is ACM.
    const eligible = (): Device => ({ ...device01, management: { eligible: true } })
    let openSpy: MockInstance
    let closed: Subject<{ submitted: boolean } | undefined>

    beforeEach(() => {
      component.isCloudMode = false
      closed = new Subject<{ submitted: boolean } | undefined>()
      openSpy = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({ afterClosed: () => closed } as any)
    })

    it('does not open the dialog for an unsupported device', () => {
      component.adoptDevice({ ...device01, management: { eligible: false, reason: 'unsupported' } })
      expect(openSpy).not.toHaveBeenCalled()
    })

    it('opens the edit device dialog, then moves to the Managed tab and reloads the lists once after saving', async () => {
      component.onTabChange(1)
      fixture.detectChanges()
      await fixture.whenStable()
      getDevicesSpy.mockClear()
      const device = eligible()
      component.adoptDevice(device)
      // Adopt reuses the edit device dialog, which saves with PATCH /api/v1/devices.
      expect(openSpy).toHaveBeenCalledWith(AddDeviceEnterpriseComponent, expect.objectContaining({ data: device }))
      closed.next({ submitted: true })
      fixture.detectChanges()
      await fixture.whenStable()
      expect(component.activeTab()).toBe(0)
      expect(getDevicesSpy).toHaveBeenCalledTimes(1)
      expect(getDevicesSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 'activated' }))
    })

    it('stays on the Discovered tab when the dialog is cancelled', async () => {
      component.onTabChange(1)
      fixture.detectChanges()
      await fixture.whenStable()
      getDevicesSpy.mockClear()
      component.adoptDevice(eligible())
      closed.next(undefined)
      fixture.detectChanges()
      await fixture.whenStable()
      expect(component.activeTab()).toBe(1)
      expect(getDevicesSpy).not.toHaveBeenCalled()
    })

    const renderDiscoveredRows = async (): Promise<HTMLButtonElement[]> => {
      component.onTabChange(1)
      getDevicesSpy.mockReturnValue(
        of({
          data: [eligible(), { ...device01, guid: 'other', management: { eligible: false, reason: 'unsupported' } }],
          totalCount: 2
        })
      )
      component.getDevices()
      fixture.detectChanges()
      await fixture.whenStable()
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[data-cy="adoptDevice"]')
      )
    }

    it('offers Adopt on a discovered row, disabled when the device is not eligible', async () => {
      const buttons = await renderDiscoveredRows()
      expect(buttons.map((b) => b.getAttribute('aria-disabled') === 'true')).toEqual([false, true])
    })

    // The ineligible button stays focusable so its tooltip reason reaches keyboard and screen-reader users.
    it('keeps an ineligible Adopt focusable, but clicking it opens neither the dialog nor the pane', async () => {
      const [, ineligible] = await renderDiscoveredRows()
      expect(ineligible.disabled).toBe(false)
      ineligible.focus()
      expect(document.activeElement).toBe(ineligible)
      ineligible.click()
      expect(openSpy).not.toHaveBeenCalled()
      expect(component.paneDevice()).toBeNull()
    })

    it('does not offer Adopt on the Managed tab', async () => {
      component.onTabChange(0)
      fixture.detectChanges()
      await fixture.whenStable()
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-cy="adoptDevice"]')).toBeNull()
    })
  })
})
