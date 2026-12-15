/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { createSpyObj } from '../../test-helpers'
import { ApplicationRef } from '@angular/core'
import { Dir, Directionality } from '@angular/cdk/bidi'
import { OverlayContainer, OverlayRef } from '@angular/cdk/overlay'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { RouterTestingModule } from '@angular/router/testing'
import { EMPTY, of, Subject, throwError } from 'rxjs'

import { DevicesComponent } from './devices.component'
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
  let translate: TranslateService
  let directionality: Dir

  beforeEach(async () => {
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
    TestBed.configureTestingModule({
      imports: [
        RouterTestingModule.withRoutes([{ path: 'devices', component: DevicesComponent }]),
        DevicesComponent
      ],
      providers: [
        provideTranslateService(),
        { provide: Directionality, useValue: directionality },
        { provide: DevicesService, useValue: devicesService },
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
    const result = component.translateConnectionStatus(true)
    expect(result).toBe('Connected')
  })
  it('should translate connection status - false', () => {
    const result = component.translateConnectionStatus(false)
    expect(result).toBe('Disconnected')
  })
  it('should translate connection status - null', () => {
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

  describe('getProductType', () => {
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

    it('should return notActivated when currentMode is empty', () => {
      const device = { ...device01, deviceInfo: { currentMode: '' } } as Device
      expect(component.getControlMode(device)).toBe('notActivated')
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
