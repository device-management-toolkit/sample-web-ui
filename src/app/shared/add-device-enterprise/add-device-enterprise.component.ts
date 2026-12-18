/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { COMMA, ENTER } from '@angular/cdk/keycodes'
import { afterRenderEffect, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms'
import { MatChipInputEvent, MatChipsModule } from '@angular/material/chips'
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogTitle, MatDialogContent } from '@angular/material/dialog'
import { DevicesService } from '../../devices/devices.service'
import { Device } from '../../../models/models'
import { MatButton } from '@angular/material/button'
import { MatCheckbox } from '@angular/material/checkbox'
import { MatInput } from '@angular/material/input'
import { MatFormField, MatLabel, MatHint, MatError, MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field'
import { CdkScrollable } from '@angular/cdk/scrolling'
import { MatIcon } from '@angular/material/icon'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'
import { MatSnackBar } from '@angular/material/snack-bar'
import { MatProgressBar } from '@angular/material/progress-bar'
import { finalize } from 'rxjs'
import SnackbarDefaults from '../config/snackBarDefault'
import { isCIRADevice } from '../device-connection'

@Component({
  selector: 'app-add-device-enterprise',
  templateUrl: './add-device-enterprise.component.html',
  styleUrl: './add-device-enterprise.component.scss',
  imports: [
    MatDialogTitle,
    CdkScrollable,
    MatDialogContent,
    ReactiveFormsModule,
    MatFormField,
    MatLabel,
    MatIcon,
    MatInput,
    MatChipsModule,
    MatHint,
    MatError,
    MatCheckbox,
    MatButton,
    MatProgressBar,
    TranslatePipe
  ],
  providers: [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { subscriptSizing: 'dynamic' } }]
})
export class AddDeviceEnterpriseComponent {
  // Dependency Injection
  private readonly fb = inject(FormBuilder)
  private readonly deviceService = inject(DevicesService)
  private readonly snackBar = inject(MatSnackBar)
  private readonly translate = inject(TranslateService)
  private readonly device = inject<Device>(MAT_DIALOG_DATA)
  public readonly dialog = inject<MatDialogRef<AddDeviceEnterpriseComponent>>(MatDialogRef)

  private deviceOrig: Device

  public form: FormGroup = this.fb.group({
    hostname: ['', [Validators.required]],
    friendlyName: ['', [Validators.required, Validators.maxLength(50)]],
    username: ['', [
        Validators.required,
        Validators.minLength(5),
        Validators.maxLength(16)
      ]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    tenantId: [''],
    useTLS: [true],
    allowSelfSigned: [true]
  })
  public readonly separatorKeysCodes: number[] = [ENTER, COMMA]
  public tags = signal<string[]>([])
  // Console's reason for rejecting an add because it could not read the AMT UUID.
  // While set, the dialog shows it and the submit button adds the device anyway.
  // Changing any field clears it, so the next submit checks the device again.
  public readonly addFailure = signal<string | null>(null)
  // GUID of the Discovered record Console found for the device being added.
  // While set, the dialog asks whether to move that record to Managed instead.
  public readonly discoveredGuid = signal<string | null>(null)
  // True while Console is reading the AMT UUID from the device being added. The
  // lookup can take several seconds, so the dialog says what it is waiting for.
  public readonly testingConnection = signal(false)
  // True while a discovered record is moving to Managed or an Add anyway is in flight.
  // Neither is a connection test, so the dialog does not show one.
  public readonly saving = signal(false)
  // A request is in flight, so the submit button must not send another one.
  public readonly busy = computed(() => this.testingConnection() || this.saving())
  // The dialog's scrolling area. A reason, notice or status appears at the end of the form
  // and can fall below the visible part together with the submit button.
  private readonly content = viewChild(MatDialogContent, { read: ElementRef<HTMLElement> })
  // True when the dialog was opened with an existing device.
  public readonly isEdit: boolean
  // CIRA devices are registered by the activation flow, so only their friendly
  // name and tags can be edited here; every other detail is read-only.
  public readonly isCIRA: boolean
  // True when the dialog was opened to adopt a discovered device.
  public readonly isAdopt: boolean

  constructor() {
    const device = this.device

    this.deviceOrig = device
    this.isEdit = device?.guid != null && device.guid !== ''
    // A discovered device is not managed yet: adopting it means saving its AMT
    // credentials, so it gets the full form even when rpc-go reported it as CIRA.
    this.isAdopt = this.isEdit && device?.deviceInfo?.discovered === true
    this.isCIRA = this.isEdit && isCIRADevice(device) && !this.isAdopt
    if (device != null) {
      this.tags.set(device.tags || [])
      this.form.patchValue(device)
    }
    if (this.isCIRA) {
      this.form.disable()
      // The friendly name is a label Console keeps for the user, not a registered
      // detail. Activation may leave it empty, so it is optional here.
      const friendlyName = this.form.controls['friendlyName']
      friendlyName.setValidators([Validators.maxLength(50)])
      friendlyName.enable()
    }
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.addFailure.set(null)
      this.discoveredGuid.set(null)
    })
    // Runs after the reason, notice or status is rendered. Scrolling to the end, not to the button,
    // keeps the dialog's padding below the button; nothing moves when the form fits.
    afterRenderEffect(() => {
      if (this.addFailure() !== null || this.discoveredGuid() !== null || this.testingConnection()) {
        const content = this.content()?.nativeElement
        content?.scrollTo({ top: content.scrollHeight })
      }
    })
  }

  add(event: MatChipInputEvent): void {
    const value = (event.value || '').trim()
    if (value !== '' && !this.tags().includes(value)) {
      this.tags.update((tags) => [...tags, value].sort())
    }
    event.chipInput?.clear()
  }

  remove(tag: string): void {
    this.tags.update((tags) => tags.filter((t) => t !== tag))
  }

  submitForm(): void {
    if (this.isCIRA) {
      const friendlyName = this.form.controls['friendlyName']
      if (friendlyName.invalid) return
      // PATCH only the editable fields so the server keeps the registered details.
      const editable = {
        guid: this.deviceOrig.guid,
        friendlyName: friendlyName.value ?? '',
        tags: this.tags()
      } as Device
      this.deviceService.editDevice(editable).subscribe({
        next: () => this.dialog.close({ submitted: true }),
        error: (err) => this.showError(err)
      })
      return
    }
    if (this.form.valid) {
      const device: Device = { ...this.form.getRawValue() }
      device.tags = this.tags()
      if (this.isAdopt) {
        device.guid = this.deviceOrig.guid
        this.adopt(device)
      } else if (this.isEdit) {
        device.guid = this.deviceOrig.guid
        this.deviceService.editDevice(device).subscribe({
          next: () => this.dialog.close({ submitted: true }),
          error: (err) => this.showError(err)
        })
      } else if (this.discoveredGuid() !== null) {
        // The question is already on screen, so a second submit is the user's answer.
        // Saving the AMT credentials on the Discovered record moves it to Managed.
        if (this.busy()) return
        device.guid = this.discoveredGuid() as string
        this.saving.set(true)
        this.deviceService
          .editDevice(device)
          .pipe(finalize(() => this.saving.set(false)))
          .subscribe({
            next: () => this.dialog.close({ submitted: true }),
            error: (err) => {
              this.discoveredGuid.set(null)
              this.showError(err)
            }
          })
      } else if (this.addFailure() !== null) {
        // The reason is already on screen, so a second submit is the user's confirmation.
        this.addAnyway()
      } else {
        if (this.busy()) return
        this.testingConnection.set(true)
        this.deviceService
          .addDevice(device, true)
          .pipe(finalize(() => this.testingConnection.set(false)))
          .subscribe({
            next: () => this.dialog.close({ submitted: true }),
            error: (err) => {
              // 400 is how Console reports that it could not read the AMT UUID from the device.
              // Keep the reason on screen; the submit button now adds the device anyway.
              if (err?.status === 409 && err?.error?.discovered === true && err?.error?.guid) {
                this.discoveredGuid.set(err.error.guid)
              } else if (err?.status === 400) {
                this.addFailure.set(err?.error?.message || this.translate.instant('error.deviceNotResponding.value'))
              } else {
                this.showError(err)
              }
            }
          })
      }
    }
  }

  // Saving the AMT credentials moves a discovered device to Managed. The connection is tested
  // first; once the reason for a failed test is on screen, the next submit saves without one.
  private adopt(device: Device): void {
    if (this.busy()) return
    const test = this.addFailure() === null
    const state = test ? this.testingConnection : this.saving
    state.set(true)
    this.deviceService
      .editDevice(device, test)
      .pipe(finalize(() => state.set(false)))
      .subscribe({
        next: () => this.dialog.close({ submitted: true }),
        error: (err) => {
          if (test && err?.status === 400) {
            this.addFailure.set(err?.error?.message || this.translate.instant('error.deviceNotResponding.value'))
          } else {
            this.addFailure.set(null)
            this.showError(err)
          }
        }
      })
  }

  // Saves the device without a connection test. Console keeps it under a placeholder
  // GUID and reads the AMT UUID when the device is opened.
  addAnyway(): void {
    if (!this.form.valid || this.busy()) return
    const device: Device = { ...this.form.getRawValue() }
    device.tags = this.tags()
    // The user has already seen the test fail and chosen to go on, so this is not shown as another test.
    this.saving.set(true)
    this.deviceService
      .addDevice(device)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => this.dialog.close({ submitted: true }),
        error: (err) => {
          this.addFailure.set(null)
          this.showError(err)
        }
      })
  }

  // Console explains why an add or edit was rejected (for example, it could not
  // reach the device to read its AMT UUID); surface that instead of failing silently.
  private showError(err: { error?: { message?: string } }): void {
    const message = err?.error?.message || this.translate.instant('error.deviceNotResponding.value')
    this.snackBar.open(message, this.translate.instant('common.dismiss.value'), SnackbarDefaults.defaultError)
  }
}
