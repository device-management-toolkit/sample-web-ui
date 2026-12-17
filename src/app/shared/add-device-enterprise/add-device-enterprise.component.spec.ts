/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { createSpyObj } from '../../../test-helpers'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { AddDeviceEnterpriseComponent } from './add-device-enterprise.component'
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import { DevicesService } from '../../devices/devices.service'
import { of, Subject, throwError } from 'rxjs'
import { MatInputModule } from '@angular/material/input'
import { MatFormFieldModule } from '@angular/material/form-field'
import { FormsModule, ReactiveFormsModule } from '@angular/forms'
import { MatChipsModule } from '@angular/material/chips'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { MatSnackBar } from '@angular/material/snack-bar'
import { provideTranslateService } from '@ngx-translate/core'

describe('AddDeviceEnterpriseComponent', () => {
  let component: AddDeviceEnterpriseComponent
  let fixture: ComponentFixture<AddDeviceEnterpriseComponent>
  let addDeviceSpy: MockInstance
  let dialogCloseSpy: MockInstance
  beforeEach(() => {
    const deviceService = createSpyObj('DevicesService', ['addDevice'])
    addDeviceSpy = deviceService.addDevice.mockReturnValue(of({}))

    TestBed.configureTestingModule({
      imports: [
        MatDialogModule,
        MatCheckboxModule,
        MatInputModule,
        MatFormFieldModule,
        FormsModule,
        ReactiveFormsModule,
        MatChipsModule,
        AddDeviceEnterpriseComponent
      ],
      providers: [
        provideTranslateService(),
        { provide: DevicesService, useValue: deviceService },
        { provide: MAT_DIALOG_DATA, useValue: { tags: [''] } },
        // eslint-disable-next-line @typescript-eslint/no-empty-function
        { provide: MatDialogRef, useValue: { close: () => {} } }
      ]
    })
    fixture = TestBed.createComponent(AddDeviceEnterpriseComponent)
    component = fixture.componentInstance
    dialogCloseSpy = vi.spyOn(component.dialog, 'close').mockImplementation(() => undefined)
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should treat a device without a guid as a new direct-connect device', () => {
    expect(component.isEdit).toBe(false)
    expect(component.isCIRA).toBe(false)
    expect(component.form.enabled).toBe(true)
  })

  it('should default useTLS and allowSelfSigned to true', () => {
    expect(component.form.get('useTLS')?.value).toBe(true)
    expect(component.form.get('allowSelfSigned')?.value).toBe(true)
  })

  it('should submit form when valid', () => {
    component.form.setValue({
      hostname: 'example.com',
      friendlyName: 'Test Device',
      username: 'testuser',
      password: 'password',
      tenantId: '',
      useTLS: true,
      allowSelfSigned: true
    })
    component.submitForm()

    expect(addDeviceSpy).toHaveBeenCalledWith(
      {
        hostname: 'example.com',
        friendlyName: 'Test Device',
        username: 'testuser',
        password: 'password',
        tenantId: '',
        useTLS: true,
        allowSelfSigned: true,
        tags: ['']
      },
      true
    )
    expect(dialogCloseSpy).toHaveBeenCalledWith({ submitted: true })
  })

  it('should not submit form when invalid', () => {
    component.form.setValue({
      hostname: '',
      friendlyName: '',
      username: '',
      password: '',
      tenantId: '',
      useTLS: true,
      allowSelfSigned: true
    })
    component.submitForm()

    expect(addDeviceSpy).not.toHaveBeenCalled()
    expect(dialogCloseSpy).not.toHaveBeenCalled()
  })
})

describe('AddDeviceEnterpriseComponent with existing device', () => {
  let component: AddDeviceEnterpriseComponent
  let fixture: ComponentFixture<AddDeviceEnterpriseComponent>

  beforeEach(() => {
    const deviceService = createSpyObj('DevicesService', ['addDevice', 'editDevice'])
    deviceService.addDevice.mockReturnValue(of({}))
    deviceService.editDevice.mockReturnValue(of({}))

    TestBed.configureTestingModule({
      imports: [
        MatDialogModule,
        MatCheckboxModule,
        MatInputModule,
        MatFormFieldModule,
        FormsModule,
        ReactiveFormsModule,
        MatChipsModule,
        AddDeviceEnterpriseComponent
      ],
      providers: [
        provideTranslateService(),
        { provide: DevicesService, useValue: deviceService },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            hostname: 'test-device.local',
            friendlyName: 'Existing Device',
            username: 'admin',
            password: 'testpass',
            useTLS: false,
            allowSelfSigned: false,
            guid: 'test-guid-456',
            connectionType: 'Direct',
            tags: ['existing']
          }
        },
        {
          provide: MatDialogRef,
          useValue: {
            close: () => {
              /* empty */
            }
          }
        }
      ]
    })
    fixture = TestBed.createComponent(AddDeviceEnterpriseComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should preserve loaded TLS values instead of applying the defaults', () => {
    expect(component.form.get('useTLS')?.value).toBe(false)
    expect(component.form.get('allowSelfSigned')?.value).toBe(false)
  })

  it('should save an edit of a managed device without a connection test', () => {
    const editDeviceSpy = TestBed.inject(DevicesService).editDevice as unknown as MockInstance

    component.submitForm()

    expect(editDeviceSpy).toHaveBeenCalledTimes(1)
    expect(editDeviceSpy.mock.calls[0]).toHaveLength(1)
  })

  it('should keep every field editable for a direct-connect device', () => {
    expect(component.isEdit).toBe(true)
    expect(component.isCIRA).toBe(false)
    expect(component.form.enabled).toBe(true)
  })
})

describe('AddDeviceEnterpriseComponent with CIRA device', () => {
  let component: AddDeviceEnterpriseComponent
  let fixture: ComponentFixture<AddDeviceEnterpriseComponent>
  let editDeviceSpy: MockInstance
  let dialogCloseSpy: MockInstance

  const configure = (data: Record<string, unknown>): void => {
    const deviceService = createSpyObj('DevicesService', ['addDevice', 'editDevice'])
    deviceService.addDevice.mockReturnValue(of({}))
    editDeviceSpy = deviceService.editDevice.mockReturnValue(of({}))

    TestBed.configureTestingModule({
      imports: [
        MatDialogModule,
        MatCheckboxModule,
        MatInputModule,
        MatFormFieldModule,
        FormsModule,
        ReactiveFormsModule,
        MatChipsModule,
        AddDeviceEnterpriseComponent
      ],
      providers: [
        provideTranslateService(),
        { provide: DevicesService, useValue: deviceService },
        { provide: MAT_DIALOG_DATA, useValue: data },
        // eslint-disable-next-line @typescript-eslint/no-empty-function
        { provide: MatDialogRef, useValue: { close: () => {} } }
      ]
    })
    fixture = TestBed.createComponent(AddDeviceEnterpriseComponent)
    component = fixture.componentInstance
    dialogCloseSpy = vi.spyOn(component.dialog, 'close').mockImplementation(() => undefined)
    fixture.detectChanges()
  }

  beforeEach(() => {
    configure({
      hostname: '10.0.0.5',
      friendlyName: 'CIRA Device',
      username: 'admin',
      mpsusername: 'admin',
      connectionType: 'CIRA',
      guid: 'cira-guid-789',
      tags: ['existing']
    })
  })

  it('should make the registered details read-only and keep the friendly name editable', () => {
    expect(component.isEdit).toBe(true)
    expect(component.isCIRA).toBe(true)
    expect(component.form.get('friendlyName')?.enabled).toBe(true)
    for (const name of [
      'hostname',
      'username',
      'password',
      'tenantId',
      'useTLS',
      'allowSelfSigned'
    ]) {
      expect(component.form.get(name)?.disabled).toBe(true)
    }
    expect(fixture.nativeElement.querySelector('[data-cy="ciraReadOnly"]')).not.toBeNull()
    expect(fixture.nativeElement.querySelector('input[title="password"]')).toBeNull()
  })

  it('should only send the guid, friendly name and tags on submit', () => {
    component.form.get('friendlyName')?.setValue('Lab Laptop')
    component.tags.set(['existing', 'floor-2'])
    component.submitForm()

    expect(editDeviceSpy).toHaveBeenCalledWith({
      guid: 'cira-guid-789',
      friendlyName: 'Lab Laptop',
      tags: ['existing', 'floor-2']
    })
    expect(dialogCloseSpy).toHaveBeenCalledWith({ submitted: true })
  })

  it('should accept an empty friendly name', () => {
    component.form.get('friendlyName')?.setValue('')
    component.submitForm()

    expect(editDeviceSpy).toHaveBeenCalledWith({ guid: 'cira-guid-789', friendlyName: '', tags: ['existing'] })
  })

  it('should not submit a friendly name that is too long', () => {
    component.form.get('friendlyName')?.setValue('x'.repeat(51))
    component.submitForm()

    expect(editDeviceSpy).not.toHaveBeenCalled()
    expect(dialogCloseSpy).not.toHaveBeenCalled()
  })

  it('should give a discovered device the full form even when it is marked CIRA', () => {
    TestBed.resetTestingModule()
    configure({
      hostname: '10.0.0.7',
      friendlyName: 'Discovered',
      guid: 'discovered-guid',
      connectionType: 'CIRA',
      deviceInfo: { discovered: true },
      tags: []
    })

    expect(component.isCIRA).toBe(false)
    expect(component.form.get('hostname')?.enabled).toBe(true)
    expect(fixture.nativeElement.querySelector('[data-cy="ciraReadOnly"]')).toBeNull()
    expect(fixture.nativeElement.querySelector('input[title="password"]')).not.toBeNull()

    component.form.patchValue({ username: 'admin', password: 'P@ssw0rd' })
    component.submitForm()

    expect(editDeviceSpy).toHaveBeenCalledWith(
      expect.objectContaining({ guid: 'discovered-guid', username: 'admin', password: 'P@ssw0rd' }),
      true
    )
  })

  describe('adopting a discovered device', () => {
    beforeEach(() => {
      TestBed.resetTestingModule()
      configure({
        hostname: '10.0.0.7',
        friendlyName: 'Discovered',
        guid: 'discovered-guid',
        deviceInfo: { discovered: true },
        tags: []
      })
      component.form.patchValue({ username: 'admin', password: 'P@ssw0rd' })
    })

    it('tests the connection and moves the device to Managed when it works', () => {
      component.submitForm()

      expect(editDeviceSpy).toHaveBeenCalledWith(expect.objectContaining({ guid: 'discovered-guid' }), true)
      expect(dialogCloseSpy).toHaveBeenCalledWith({ submitted: true })
    })

    it('shows the reason when the test fails and offers Adopt anyway', () => {
      editDeviceSpy.mockReturnValue(
        throwError(() => ({ status: 400, error: { message: '10.0.0.7 could not be reached.' } }))
      )

      component.submitForm()
      fixture.detectChanges()

      expect(dialogCloseSpy).not.toHaveBeenCalled()
      expect(fixture.nativeElement.querySelector('[data-cy="addFailureReason"]').textContent).toContain(
        '10.0.0.7 could not be reached.'
      )
      expect(fixture.nativeElement.querySelector('[data-cy="addFailureWarning"]').textContent).toContain(
        'addDevice.adoptAnywayWarning.value'
      )
      expect(fixture.nativeElement.querySelector('[data-cy="adoptAnyway"]').textContent).toContain(
        'addDevice.adoptAnyway.value'
      )
      expect(fixture.nativeElement.querySelector('[data-cy="addAnyway"]')).toBeNull()
    })

    it('moves the device to Managed without a test on Adopt anyway', () => {
      editDeviceSpy.mockReturnValue(throwError(() => ({ status: 400, error: { message: 'no answer' } })))
      component.submitForm()
      const pending = new Subject<object>()
      editDeviceSpy.mockReturnValue(pending)

      component.submitForm()
      fixture.detectChanges()

      expect(editDeviceSpy).toHaveBeenLastCalledWith(expect.objectContaining({ guid: 'discovered-guid' }), false)
      expect(component.saving()).toBe(true)
      expect(fixture.nativeElement.querySelector('[data-cy="testingConnection"]')).toBeNull()

      component.submitForm()
      expect(editDeviceSpy).toHaveBeenCalledTimes(2)

      pending.next({})
      expect(dialogCloseSpy).toHaveBeenCalledWith({ submitted: true })
    })

    it('shows the connection test while Console checks the device', () => {
      editDeviceSpy.mockReturnValue(new Subject<never>())

      component.submitForm()
      fixture.detectChanges()

      expect(fixture.nativeElement.querySelector('[data-cy="testingConnection"]')).not.toBeNull()
    })

    it('tests again when a field changes after a failed test', () => {
      editDeviceSpy.mockReturnValue(throwError(() => ({ status: 400, error: { message: 'no answer' } })))
      component.submitForm()

      component.form.patchValue({ password: 'An0therP@ss' })
      component.submitForm()

      expect(editDeviceSpy).toHaveBeenLastCalledWith(expect.objectContaining({ password: 'An0therP@ss' }), true)
    })
  })

  it('should treat a legacy row with an MPS username but no connectionType as CIRA', () => {
    TestBed.resetTestingModule()
    configure({ guid: 'legacy-guid', mpsusername: 'admin', tags: [] })

    expect(component.isCIRA).toBe(true)
    expect(component.form.get('hostname')?.disabled).toBe(true)
    expect(component.form.get('friendlyName')?.enabled).toBe(true)
  })
})

describe('AddDeviceEnterpriseComponent when Console rejects the device', () => {
  let component: AddDeviceEnterpriseComponent
  let fixture: ComponentFixture<AddDeviceEnterpriseComponent>
  let dialogCloseSpy: MockInstance
  let snackBarOpenSpy: MockInstance
  let addDeviceSpy: MockInstance
  const unreachable = {
    hostname: '10.0.0.5',
    friendlyName: 'Unreachable',
    username: 'admin',
    password: 'P@ssw0rd',
    tenantId: '',
    useTLS: true,
    allowSelfSigned: true
  }

  beforeEach(() => {
    const deviceService = createSpyObj('DevicesService', ['addDevice'])
    addDeviceSpy = deviceService.addDevice
    deviceService.addDevice.mockReturnValue(
      throwError(() => ({ status: 400, error: { message: 'could not connect to 10.0.0.5 to read the AMT UUID' } }))
    )
    const snackBar = createSpyObj('MatSnackBar', ['open'])
    snackBarOpenSpy = snackBar.open

    TestBed.configureTestingModule({
      imports: [AddDeviceEnterpriseComponent],
      providers: [
        provideTranslateService(),
        { provide: DevicesService, useValue: deviceService },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: MAT_DIALOG_DATA, useValue: { tags: [] } },
        // eslint-disable-next-line @typescript-eslint/no-empty-function
        { provide: MatDialogRef, useValue: { close: () => {} } }
      ]
    })
    fixture = TestBed.createComponent(AddDeviceEnterpriseComponent)
    component = fixture.componentInstance
    dialogCloseSpy = vi.spyOn(component.dialog, 'close').mockImplementation(() => undefined)
    fixture.detectChanges()
  })

  it('shows the server message in the dialog and keeps it open', () => {
    component.form.setValue(unreachable)
    component.submitForm()

    expect(component.addFailure()).toBe('could not connect to 10.0.0.5 to read the AMT UUID')
    expect(snackBarOpenSpy).not.toHaveBeenCalled()
    expect(dialogCloseSpy).not.toHaveBeenCalled()
  })

  it('adds the device anyway when asked, without a connection test', () => {
    component.form.setValue(unreachable)
    component.submitForm()
    addDeviceSpy.mockReturnValue(of({ guid: 'placeholder' }))

    component.addAnyway()

    expect(addDeviceSpy).toHaveBeenLastCalledWith(expect.objectContaining({ hostname: '10.0.0.5' }))
    expect(dialogCloseSpy).toHaveBeenCalledWith({ submitted: true })
  })

  it('adds the device anyway on a second submit of the same details', () => {
    component.form.setValue(unreachable)
    component.submitForm()
    addDeviceSpy.mockReturnValue(of({ guid: 'placeholder' }))

    component.submitForm()

    expect(addDeviceSpy).toHaveBeenLastCalledWith(expect.objectContaining({ hostname: '10.0.0.5' }))
    expect(dialogCloseSpy).toHaveBeenCalledWith({ submitted: true })
  })

  it('says it is testing the connection while Console looks the device up', () => {
    const lookup = new Subject<never>()
    addDeviceSpy.mockReturnValue(lookup)
    component.form.setValue(unreachable)

    component.submitForm()

    expect(component.testingConnection()).toBe(true)
    component.submitForm()
    expect(addDeviceSpy).toHaveBeenCalledTimes(1)

    lookup.error({ status: 400, error: { message: 'no answer' } })

    expect(component.testingConnection()).toBe(false)
    expect(component.addFailure()).toBe('no answer')
  })

  it('does not send Add anyway twice while the first request is in flight', () => {
    component.form.setValue(unreachable)
    component.submitForm()
    const pending = new Subject<never>()
    addDeviceSpy.mockReturnValue(pending)
    addDeviceSpy.mockClear()

    component.submitForm()
    component.submitForm()

    expect(component.busy()).toBe(true)
    expect(addDeviceSpy).toHaveBeenCalledTimes(1)

    pending.complete()

    expect(component.busy()).toBe(false)
  })

  // The connection-test status the dialog shows, or null when it shows none.
  const testing = (): HTMLElement | null => fixture.nativeElement.querySelector('[data-cy="testingConnection"]')

  it('scrolls to the end of the form when the result appears, and not when a field is edited', () => {
    const content: HTMLElement = fixture.nativeElement.querySelector('[mat-dialog-content]')
    const scroll = vi.fn()
    content.scrollTo = scroll
    component.form.setValue(unreachable)
    fixture.detectChanges()

    expect(scroll).not.toHaveBeenCalled()

    component.submitForm()
    fixture.detectChanges()

    expect(scroll).toHaveBeenCalledWith({ top: content.scrollHeight })

    scroll.mockClear()
    component.form.patchValue({ friendlyName: 'Renamed' })
    fixture.detectChanges()

    expect(scroll).not.toHaveBeenCalled()
  })

  it('shows the connection test while Console looks the device up', () => {
    addDeviceSpy.mockReturnValue(new Subject<never>())
    component.form.setValue(unreachable)

    component.submitForm()
    fixture.detectChanges()

    expect(testing()!.textContent).toContain('addDevice.testingConnection.value')
    expect(testing()!.querySelector('mat-progress-bar')).not.toBeNull()
  })

  it('does not show the connection test again for Add anyway', () => {
    component.form.setValue(unreachable)
    component.submitForm()
    addDeviceSpy.mockReturnValue(new Subject<never>())

    component.submitForm()
    fixture.detectChanges()

    expect(component.busy()).toBe(true)
    expect(testing()).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('addDevice.testingConnection.value')
    expect(fixture.nativeElement.querySelector('mat-progress-bar')).toBeNull()
  })

  it('checks the device again when a field changes after a failed lookup', () => {
    component.form.setValue(unreachable)
    component.submitForm()

    component.form.patchValue({ useTLS: !unreachable.useTLS })

    expect(component.addFailure()).toBeNull()
    component.submitForm()
    expect(addDeviceSpy).toHaveBeenLastCalledWith(expect.objectContaining({ hostname: '10.0.0.5' }), true)
  })

  it('reports a failed add anyway and clears the offer', () => {
    component.form.setValue(unreachable)
    component.submitForm()
    addDeviceSpy.mockReturnValue(throwError(() => ({ status: 500, error: { message: 'general error' } })))

    component.addAnyway()

    expect(component.addFailure()).toBeNull()
    expect(snackBarOpenSpy).toHaveBeenCalledWith('general error', expect.any(String), expect.anything())
    expect(dialogCloseSpy).not.toHaveBeenCalled()
  })

  it('offers to move a device that is already in Discovered, and does it on the next submit', () => {
    addDeviceSpy.mockReturnValue(
      throwError(() => ({ status: 409, error: { message: 'exists', guid: 'real-guid', discovered: true } }))
    )
    const editDeviceSpy = vi.fn().mockReturnValue(of({}))
    ;(TestBed.inject(DevicesService) as unknown as { editDevice: unknown }).editDevice = editDeviceSpy
    component.form.setValue(unreachable)
    component.submitForm()

    expect(component.discoveredGuid()).toBe('real-guid')
    expect(snackBarOpenSpy).not.toHaveBeenCalled()

    component.submitForm()

    expect(editDeviceSpy).toHaveBeenCalledWith(expect.objectContaining({ guid: 'real-guid', password: 'P@ssw0rd' }))
    expect(dialogCloseSpy).toHaveBeenCalledWith({ submitted: true })
  })

  it('does not send Move to Managed twice while the first request is in flight', () => {
    addDeviceSpy.mockReturnValue(
      throwError(() => ({ status: 409, error: { message: 'exists', guid: 'real-guid', discovered: true } }))
    )
    const pending = new Subject<never>()
    const editDeviceSpy = vi.fn().mockReturnValue(pending)
    ;(TestBed.inject(DevicesService) as unknown as { editDevice: unknown }).editDevice = editDeviceSpy
    component.form.setValue(unreachable)
    component.submitForm()

    component.submitForm()
    component.submitForm()

    expect(component.busy()).toBe(true)
    expect(editDeviceSpy).toHaveBeenCalledTimes(1)
    expect(addDeviceSpy).toHaveBeenCalledTimes(1)

    pending.complete()

    expect(component.busy()).toBe(false)
  })

  it('does not offer add anyway for an error that is not a failed lookup', () => {
    addDeviceSpy.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'resource already exists' } })))
    component.form.setValue(unreachable)
    component.submitForm()

    expect(component.addFailure()).toBeNull()
    expect(snackBarOpenSpy).toHaveBeenCalledWith('resource already exists', expect.any(String), expect.anything())
  })
})
