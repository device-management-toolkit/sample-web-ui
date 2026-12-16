/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { Component, LOCALE_ID, OnDestroy, OnInit, computed, inject, signal, input } from '@angular/core'
import { DatePipe } from '@angular/common'
import { MatCardModule } from '@angular/material/card'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { MatSelectModule } from '@angular/material/select'
import { AMTFeaturesRequest, AMTFeaturesResponse, Device, HardwareInformation } from '../../../models/models'
import { getSkuFromAmtVersion, skuLabel } from '../sku'
import { DevicesService } from '../devices.service'
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms'
import { MatSnackBar } from '@angular/material/snack-bar'
import {
  catchError,
  defaultIfEmpty,
  finalize,
  forkJoin,
  of,
  Subject,
  switchMap,
  takeUntil,
  tap,
  throwError
} from 'rxjs'
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop'
import SnackbarDefaults from '../../shared/config/snackBarDefault'
import { MatProgressBar } from '@angular/material/progress-bar'
import { environment } from '../../../environments/environment'
import { MatTooltip } from '@angular/material/tooltip'
import { MatIcon } from '@angular/material/icon'
import { MatButton } from '@angular/material/button'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'
import { DeviceInfoSectionsComponent } from '../device-info-sections/device-info-sections.component'
import { buildDeviceInfoSections, deviceTimestamp } from '../device-info-sections/device-info-sections'
import { connectionTypeOf, productTypeOf } from '../../shared/device-connection'

@Component({
  selector: 'app-general',
  imports: [
    MatProgressBar,
    MatCardModule,
    MatSelectModule,
    MatCheckboxModule,
    FormsModule,
    ReactiveFormsModule,
    MatTooltip,
    TranslatePipe,
    MatIcon,
    MatButton,
    DeviceInfoSectionsComponent,
    DatePipe
  ],
  templateUrl: './general.component.html',
  styleUrl: './general.component.scss'
})
export class GeneralComponent implements OnInit, OnDestroy {
  private readonly snackBar = inject(MatSnackBar)
  private readonly devicesService = inject(DevicesService)
  private readonly locale = inject(LOCALE_ID)
  private readonly fb = inject(FormBuilder)
  private readonly translate = inject(TranslateService)

  public readonly deviceId = input('')
  public readonly isISM = input(false)

  public amtFeatures: AMTFeaturesResponse = {
    KVM: false,
    SOL: false,
    IDER: false,
    kvmAvailable: false,
    redirection: false,
    optInState: 0,
    userConsent: 'none',
    ocr: false,
    httpsBootSupported: false,
    winREBootSupported: false,
    localPBABootSupported: false,
    rpeSupported: false,
    rpe: false,
    pbaBootFilesPath: [],
    winREBootFilesPath: { instanceID: '', biosBootString: '', bootString: '' }
  }
  public hwInfo?: HardwareInformation
  public isDisabled = true
  public isKVMDisabled = false
  public amtEnabledFeatures = signal(
    this.fb.group({
      enableIDER: false,
      enableKVM: [{ value: false, disabled: this.isKVMDisabled }],
      enableSOL: false,
      userConsent: [{ value: 'none', disabled: this.isDisabled }],
      optInState: 0,
      redirection: false,
      httpsBootSupported: false,
      winREBootSupported: false,
      localPBABootSupported: false,
      ocr: false,
      rpe: false,
      rpeSupported: false
    })
  )

  public isLoading = signal(true)
  public isDataLoaded = signal(false)
  public readonly isUpdatingFeatures = computed(() => this.pendingFeatureUpdates() > 0)
  public amtDHCPDNSSuffix = signal<string | null>(null)
  public amtTrustedDNSSuffix = signal<string | null>(null)
  public amtVersion = signal<string | null>(null)
  public amtBuild = signal<string | null>(null)
  public amtSKU = signal<string | null>(null)
  public amtProvisioningMode = signal<string | null>(null)
  public cloudMode = environment.cloud
  // The device record from console/MPS, for the details rpc-go reported (deviceInfo).
  public readonly device = signal<Device | null>(null)
  public readonly deviceInfoSections = computed(() => {
    const device = this.device()
    return device ? buildDeviceInfoSections(device) : []
  })
  public readonly deviceInfoLastSynced = computed(() =>
    deviceTimestamp(this.device()?.deviceInfo?.lastSynced, this.locale)
  )
  // Stored on the device record by Console (connection type, product type).
  public readonly connectionType = computed(() => connectionTypeOf(this.device()))
  public readonly productType = computed(() => productTypeOf(this.device()))
  public userConsentValues = [
    'none',
    'kvm',
    'all'
  ]
  public generalSettings: any = {}
  public isCloudMode: boolean = environment.cloud

  private readonly destroy$ = new Subject<void>()
  private readonly pendingFeatureUpdates = signal(0)

  constructor() {
    // Loaded on its own so a failure here leaves the AMT cards working; the cards stay hidden instead.
    // Device detail reuses this component when the route moves to another device, so follow deviceId:
    // clear the old record and drop any request still running for the previous device.
    toObservable(this.deviceId)
      .pipe(
        tap(() => this.device.set(null)),
        switchMap((id) =>
          this.devicesService.getDeviceShared(id).pipe(
            catchError(() => of(null)),
            // The error interceptor completes a 504 without emitting.
            defaultIfEmpty(null)
          )
        ),
        takeUntilDestroyed()
      )
      .subscribe((device) => {
        this.device.set(device)
      })
  }

  ngOnInit(): void {
    forkJoin({
      // Reuses the toolbar's in-flight / cached features fetch so device-detail
      // entry costs one /features round-trip total, not two.
      amtFeatures: this.devicesService.getAMTFeaturesCached(this.deviceId()).pipe(
        catchError((err) => {
          const msg: string = this.translate.instant('general.errorAMTFeatures.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
          return throwError(err)
        })
      ),
      generalSettings: this.devicesService.getGeneralSettings(this.deviceId()).pipe(
        catchError((err) => {
          const msg: string = this.translate.instant('general.errorGeneralSettings.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
          return throwError(err)
        })
      ),
      amtVersion: this.devicesService.getAMTVersion(this.deviceId()).pipe(
        catchError((err) => {
          const msg: string = this.translate.instant('general.errorAMTVersion.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
          return throwError(err)
        })
      )
    })
      .pipe(
        finalize(() => {
          this.isLoading.set(false)
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((results) => {
        this.amtDHCPDNSSuffix.set(results.amtVersion?.AMT_SetupAndConfigurationService?.response.DhcpDNSSuffix ?? '')
        this.amtTrustedDNSSuffix.set(
          results.amtVersion?.AMT_SetupAndConfigurationService?.response.TrustedDNSSuffix ?? ''
        )
        this.amtVersion.set(results.amtVersion?.CIM_SoftwareIdentity?.responses[10].VersionString ?? '')
        this.amtBuild.set(results.amtVersion?.CIM_SoftwareIdentity?.responses[6].VersionString ?? '')
        this.amtSKU.set(skuLabel(getSkuFromAmtVersion(results.amtVersion?.CIM_SoftwareIdentity?.responses ?? [])))
        this.amtProvisioningMode.set(
          this.parseProvisioningMode(
            results.amtVersion?.AMT_SetupAndConfigurationService?.response?.ProvisioningMode ?? 0
          )
        )
        this.generalSettings = results.generalSettings
        // Keep the loaded features so setAmtFeatures() can send fields the form
        // doesn't surface (e.g. remoteErase) with their real values.
        this.amtFeatures = results.amtFeatures
        this.isKVMDisabled = !(results.amtFeatures.kvmAvailable ?? true)
        this.isDisabled = results.amtVersion?.AMT_SetupAndConfigurationService?.response?.ProvisioningMode !== 1
        this.amtEnabledFeatures.set(
          this.fb.group({
            enableIDER: results.amtFeatures.IDER,
            enableKVM: [{ value: results.amtFeatures.KVM, disabled: this.isKVMDisabled }],
            enableSOL: results.amtFeatures.SOL,
            userConsent: [{ value: results.amtFeatures.userConsent, disabled: this.isDisabled }],
            optInState: results.amtFeatures.optInState,
            redirection: results.amtFeatures.redirection,
            ocr: [
              {
                value: results.amtFeatures.ocr,
                disabled:
                  !results.amtFeatures.httpsBootSupported &&
                  !results.amtFeatures.winREBootSupported &&
                  !results.amtFeatures.localPBABootSupported
              }
            ],

            httpsBootSupported: [{ value: results.amtFeatures.httpsBootSupported, disabled: true }],
            winREBootSupported: [{ value: results.amtFeatures.winREBootSupported, disabled: true }],
            localPBABootSupported: [{ value: results.amtFeatures.localPBABootSupported, disabled: true }],
            rpe: [
              { value: results.amtFeatures.rpe, disabled: !(results.amtFeatures.rpeSupported ?? false) }
            ],
            rpeSupported: [{ value: results.amtFeatures.rpeSupported ?? false, disabled: true }]
          })
        )
        this.isDataLoaded.set(true)
      })
  }

  ngOnDestroy(): void {
    this.destroy$.next()
    this.destroy$.complete()
  }

  get isRedirectionRequired(): boolean {
    const enableKVM = this.amtEnabledFeatures().get('enableKVM')?.value
    const enableSOL = this.amtEnabledFeatures().get('enableSOL')?.value
    const enableIDER = this.amtEnabledFeatures().get('enableIDER')?.value
    // coerce nullable form values to boolean
    return !!(enableKVM || enableSOL || enableIDER)
  }

  setAmtFeatures(): void {
    this.pendingFeatureUpdates.update((count) => count + 1)
    this.devicesService
      .setAmtFeatures(this.deviceId(), this.amtEnabledFeatures().getRawValue() as AMTFeaturesRequest)
      .pipe(
        finalize(() => {
          this.pendingFeatureUpdates.update((count) => count - 1)
        })
      )
      .subscribe({
        next: (results) => {
          if (results.redirection != null) {
            this.amtEnabledFeatures().patchValue({
              redirection: results.redirection
            })
          }
          if (this.cloudMode) {
            this.snackBar.open($localize`${(results as any).status}`, undefined, SnackbarDefaults.defaultSuccess)
          } else {
            const msg: string = this.translate.instant('general.AMTFeatures.value')
            this.snackBar.open(msg, undefined, SnackbarDefaults.defaultSuccess)
          }
        },
        error: (err) => {
          const msg: string = this.translate.instant('general.failAMTFeatures.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
          return throwError(err)
        }
      })
  }

  parseProvisioningMode(mode: number): string {
    switch (mode) {
      case 1:
        return 'profileDetail.activationModeAdmin.value'
      case 4:
        return 'profileDetail.activationModeClient.value'
      default:
        return 'common.unknown.value'
    }
  }
}
