/*********************************************************************
 * Copyright (c) Intel Corporation 2022
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { Component, OnInit, inject, signal, input, computed, DestroyRef, DOCUMENT } from '@angular/core'
import {
  catchError,
  defaultIfEmpty,
  exhaustMap,
  filter,
  finalize,
  map,
  switchMap,
  takeUntil,
  timeout
} from 'rxjs/operators'
import { MatSnackBar } from '@angular/material/snack-bar'
import { Router } from '@angular/router'
import { Observable, of, forkJoin, Subject, Subscription, concat, defer, timer } from 'rxjs'
import { DevicesService } from '../devices.service'
import SnackbarDefaults from '../../shared/config/snackBarDefault'
import { AMTFeaturesResponse, BootDetails, Device, PowerState, UserConsentResponse } from '../../../models/models'
import { MatDialog } from '@angular/material/dialog'
import { AreYouSureDialogComponent } from '../../shared/are-you-sure/are-you-sure.component'
import { environment } from '../../../environments/environment'
import { AddDeviceEnterpriseComponent } from '../../shared/add-device-enterprise/add-device-enterprise.component'
import { MatProgressBar } from '@angular/material/progress-bar'
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu'
import { MatDivider } from '@angular/material/divider'
import { MatIcon } from '@angular/material/icon'
import { MatTooltip } from '@angular/material/tooltip'
import { MatIconButton } from '@angular/material/button'
import { MatChipSet, MatChip } from '@angular/material/chips'
import { MatToolbar } from '@angular/material/toolbar'
import { DeviceCertDialogComponent } from '../device-cert-dialog/device-cert-dialog.component'
import { UserConsentService } from '../user-consent.service'
import { HTTPBootDialogComponent } from './http-boot-dialog/http-boot-dialog.component'
import { PBABootDialogComponent } from './pba-boot-dialog/pba-boot-dialog.component'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'

const PROVISIONING_MODE_CCM = 4

const POWER_STATE_ON = 'deviceToolbar.power.on.value'
const POWER_STATE_SLEEP = 'deviceToolbar.power.sleep.value'
const POWER_STATE_OFF = 'deviceToolbar.power.off.value'
const POWER_STATE_UNKNOWN = 'Unknown'
// Shown while a restart is in progress; AMT itself reports "on" through a reboot.
const POWER_STATE_RESTARTING = 'deviceToolbar.power.restarting.value'
// Tooltip notes (translation keys).
const POWER_NOTE_PENDING = 'deviceToolbar.power.pending.value'
const POWER_NOTE_UNREACHABLE = 'deviceToolbar.power.unreachable.value'
const POWER_NOTE_SLEEP_UNCONFIRMED = 'deviceToolbar.power.sleepUnconfirmed.value'

// CIM_AssociatedPowerManagementService.PowerState values.
const CIM_POWER_ON = 2
const CIM_SLEEP_LIGHT = 3
const CIM_SLEEP_DEEP = 4
// IPS_PowerManagementService.OSPowerSavingState: the OS is in a power-saving state (Modern Standby) while CIM says "on".
const OS_POWER_SAVING = 3

// Power button colours. While no power action is in progress the button shows what AMT last reported. From the moment
// AMT accepts an action until it has taken effect, the button shows the action instead (only blue pulses):
//   Reset / Power Cycle (and reset to BIOS/PXE/...)  red, until the device is back up, then green
//   Soft Reset                                       blue (pulsing) until the device goes down, red, then green
//   Sleep                                            yellow, until the device is awake, then green
//   Power Off / Soft Off / Hibernate / Power Up      blue (pulsing), until AMT reports the result (red / green)
export const POWER_COLOR_ON = 'green'
export const POWER_COLOR_SLEEP = 'yellow'
export const POWER_COLOR_OFF = 'red'
export const POWER_COLOR_UNKNOWN = 'gray'
export const POWER_COLOR_IN_PROGRESS = '#1e88e5'

// After an accepted power action AMT is read at this interval until the action has taken effect.
export const POWER_WATCH_INTERVAL_MS = 5_000
// An action is followed for at most this long; then the button shows what AMT reports at that time. If AMT cannot be
// read then, the button keeps the action until AMT answers (checked every POWER_DOWN_CHECK_INTERVAL_MS).
export const POWER_WATCH_TIMEOUT_MS = 120_000
// Only a guard against a request that never ends. Console allows a slow device up to 30 s (wsman client) and its
// HTTP server 40 s, so a shorter limit would turn slow-but-valid reads into failures.
export const POWER_READ_TIMEOUT_MS = 45_000
// AMT reports "on" through a whole reboot, so it cannot say when the device is back up. A restart is shown for at least
// this long and ends at the first "on" reading after it (if AMT stops answering during the reboot, when it answers
// again). Measured on a real device: up 29 s after Reset and 36 s after Power Cycle.
export const POWER_RESTART_MIN_MS = 40_000
// A soft reset lets the OS shut down first. Measured on a real device: the OS went down 64 s and was up 95 s after it,
// while AMT reported "on" throughout. It is shown as down (red) when AMT reports it down or stops answering, or at the
// latest after POWER_SOFT_RESTART_DOWN_MS; it ends at the first "on" after POWER_SOFT_RESTART_MIN_MS.
export const POWER_SOFT_RESTART_DOWN_MS = 60_000
export const POWER_SOFT_RESTART_MIN_MS = 100_000
// While AMT reports the device asleep or off and no action is in progress, AMT is read this often so the button turns
// green when the device is woken or powered on outside the UI. Nothing is read while the device is on: polling an idle
// device is what made it show "Unknown" in v4.7.1 (#3735), and a failed read never changes the colour.
export const POWER_DOWN_CHECK_INTERVAL_MS = 30_000

// What an action leads to.
type PowerTransitionKind = 'on' | 'sleep' | 'off' | 'restart' | 'softRestart' | 'other'

// Action codes sent to the backend: CIM power states below 100, boot actions from 100.
const POWER_ON_ACTIONS = [
  2,
  100,
  106,
  108,
  110,
  401
] // power up, power up to BIOS/HTTPS boot/PBA/WinRE/PXE
const POWER_SLEEP_ACTIONS = [4]
const POWER_OFF_ACTIONS = [
  7,
  8,
  12
] // hibernate, power off, soft off
const POWER_SOFT_RESTART_ACTIONS = [14] // soft reset
const POWER_RESTART_ACTIONS = [
  5,
  10,
  101,
  105,
  107,
  109,
  202,
  400
] // power cycle, reset, reset to BIOS/HTTPS boot/PBA/WinRE/IDER/PXE

interface PowerOptions {
  label: string
  action: number
}
@Component({
  selector: 'app-device-toolbar',
  templateUrl: './device-toolbar.component.html',
  styleUrls: ['./device-toolbar.component.scss'],
  imports: [
    MatToolbar,
    MatChipSet,
    MatChip,
    MatIconButton,
    MatTooltip,
    MatIcon,
    MatDivider,
    MatMenuTrigger,
    MatMenu,
    MatMenuItem,
    MatProgressBar,
    TranslatePipe
  ]
})
export class DeviceToolbarComponent implements OnInit {
  private readonly snackBar = inject(MatSnackBar)
  private readonly devicesService = inject(DevicesService)
  private readonly userConsentService = inject(UserConsentService)
  private readonly matDialog = inject(MatDialog)
  private readonly dialog = inject(MatDialog)
  private readonly destroyRef = inject(DestroyRef)
  public readonly router = inject(Router)
  private readonly translate = inject(TranslateService)
  private readonly document = inject(DOCUMENT)

  public readonly isLoading = input(signal(false))

  public readonly deviceId = input('')
  public readonly isPinned = signal(false)

  public amtFeatures = signal<AMTFeaturesResponse | null>(null)
  public isCloudMode = environment.cloud
  public device = signal<Device | null>(null)
  // What AMT last reported.
  public powerState = signal(POWER_STATE_UNKNOWN)
  // Translation key added to the tooltip, e.g. why the button may not show a fresh reading. Null when there is none.
  public powerStateNote = signal<string | null>(null)
  // True while a power action is being followed (the button pulses).
  public readonly powerActionInProgress = signal(false)
  // What the button shows for the action in progress instead of AMT's state; null when it shows AMT's state.
  private readonly powerAction = signal<{ color: string; label: string } | null>(null)
  public readonly powerLabel = computed(() => this.powerAction()?.label ?? this.powerState())
  // Only "waiting" (blue) pulses; red and yellow are shown solid.
  public readonly powerPulsing = computed(
    () => this.powerActionInProgress() && this.powerColor() === POWER_COLOR_IN_PROGRESS
  )
  public readonly powerColor = computed(() => {
    const action = this.powerAction()
    if (action != null) return action.color
    switch (this.powerState()) {
      case POWER_STATE_ON:
        return POWER_COLOR_ON
      case POWER_STATE_SLEEP:
        return POWER_COLOR_SLEEP
      case POWER_STATE_OFF:
        return POWER_COLOR_OFF
      default:
        return POWER_COLOR_UNKNOWN
    }
  })
  private powerWatch: Subscription | null = null
  // After a watch that ended without a result (a Sleep still asleep, or AMT unreadable at the deadline): keep checking
  // every POWER_DOWN_CHECK_INTERVAL_MS until AMT answers, then show its state.
  private awaitingWake = false
  // Cancels a pending power-state read when a newer one (refresh or power action) takes over.
  private readonly powerFetchCancelled = new Subject<void>()
  public basePowerOptions: PowerOptions[] = [
    {
      label: 'powerOptions.hibernate.value',
      action: 7
    },
    {
      label: 'powerOptions.sleep.value',
      action: 4
    },
    {
      label: 'powerOptions.powerCycle.value',
      action: 5
    },
    {
      label: 'powerOptions.reset.value',
      action: 10
    },
    {
      label: 'powerOptions.softOff.value',
      action: 12
    },
    {
      label: 'powerOptions.softReset.value',
      action: 14
    },
    {
      label: 'powerOptions.resetToIDER.value',
      action: 202
    },
    {
      label: 'powerOptions.resetToBIOS.value',
      action: 101
    },
    {
      label: 'powerOptions.powerUpToBIOS.value',
      action: 100
    },
    {
      label: 'powerOptions.resetToPXE.value',
      action: 400
    },
    {
      label: 'powerOptions.powerUpToPXE.value',
      action: 401
    }
  ]
  public powerOptions = signal<PowerOptions[]>([])

  // Conditional power options based on AMT features
  private readonly conditionalPowerOptions = {
    localPBABootSupported: [
      {
        label: 'powerOptions.resetToPBA.value',
        action: 107
      },
      {
        label: 'powerOptions.powerUpToPBA.value',
        action: 108
      }
    ],
    winREBootSupported: [
      {
        label: 'powerOptions.resetToWinRe.value',
        action: 109
      },
      {
        label: 'powerOptions.powerUpToWinRe.value',
        action: 110
      }
    ],
    httpsBootSupported: [
      {
        label: 'powerOptions.resetToHTTPSBoot.value',
        action: 105
      },
      {
        label: 'powerOptions.powerUpToHTTPSBoot.value',
        action: 106
      }
    ]
  }

  ngOnInit(): void {
    this.devicesService
      .getDevice(this.deviceId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        this.device.set(data)
        this.devicesService.device.next(data)
        this.isPinned.set(data.certHash != null && data.certHash !== '')
        this.loadPowerState()
        this.loadAMTFeatures()
        // react to AMT feature updates emitted by service
        this.devicesService
          .featuresChanges(this.deviceId())
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((features) => {
            if (features) {
              this.amtFeatures.set(features)
              this.buildPowerOptions()
            }
          })
      })
    this.followWakeWhileDown()
  }

  // While AMT reports the device asleep or off, re-reads it every POWER_DOWN_CHECK_INTERVAL_MS so a wake or power-on
  // from outside the UI (keyboard, power button, wake timer) turns the button green. Only on a visible tab, never
  // during an action, and a failed read never changes the colour.
  private followWakeWhileDown(): void {
    timer(POWER_DOWN_CHECK_INTERVAL_MS, POWER_DOWN_CHECK_INTERVAL_MS)
      .pipe(
        filter(
          () =>
            (this.awaitingWake ||
              (this.powerAction() == null &&
                (this.powerState() === POWER_STATE_SLEEP || this.powerState() === POWER_STATE_OFF))) &&
            this.powerWatch == null &&
            !this.isLoading()() &&
            this.document.visibilityState === 'visible'
        ),
        // A refresh or a new action supersedes this read, so a stale answer cannot overwrite a newer state.
        exhaustMap(() => this.readPowerState().pipe(takeUntil(this.powerFetchCancelled))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((state) => {
        // An action may have started while the read was in flight; it owns the button.
        if (this.powerWatch != null) return
        if (this.awaitingWake) {
          const label = this.applyReading(state)
          // Awake ("on") or asleep as AMT reports it: from now on the button shows AMT's state.
          if (label != null) this.endPowerAction()
        } else if (this.powerAction() == null) {
          this.applyReading(state)
        }
      })
  }

  private loadAMTFeatures(): void {
    // Use cached features if fresher than 30s — avoids a duplicate AMT round-trip
    // when the KVM/SOL component already loaded features moments before the toolbar.
    this.devicesService
      .getAMTFeaturesCached(this.deviceId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((features) => {
        this.amtFeatures.set(features)
        this.buildPowerOptions()
      })
  }

  private buildPowerOptions(): void {
    let options: PowerOptions[] = [...this.basePowerOptions]

    const f = this.amtFeatures()
    if (f?.ocr) {
      // Add HTTPS Boot options if httpsBootSupported is true
      if (f.httpsBootSupported) {
        options = options.concat(this.conditionalPowerOptions.httpsBootSupported)
      }

      // Add PBA options if localPBABootSupported is true
      if (f.localPBABootSupported) {
        options = options.concat(this.conditionalPowerOptions.localPBABootSupported)
      }

      if (f.winREBootSupported) {
        options = options.concat(this.conditionalPowerOptions.winREBootSupported)
      }
    }

    // Sort options by action number for consistent ordering
    options.sort((a, b) => a.action - b.action)

    this.powerOptions.set(options)
  }

  private static powerTransitionKind(action: number): PowerTransitionKind {
    if (POWER_ON_ACTIONS.includes(action)) return 'on'
    if (POWER_SLEEP_ACTIONS.includes(action)) return 'sleep'
    if (POWER_OFF_ACTIONS.includes(action)) return 'off'
    if (POWER_RESTART_ACTIONS.includes(action)) return 'restart'
    if (POWER_SOFT_RESTART_ACTIONS.includes(action)) return 'softRestart'
    return 'other'
  }

  // Maps an AMT reading to a button label, or null when the reading says nothing about power
  // (failed read, empty response, CIM Unknown (0) or Other (1)).
  static powerStateLabel(state: PowerState | null | undefined): string | null {
    // Number(): a backend that sends the value as text must not turn "on" into "off".
    const powerstate = state?.powerstate == null ? null : Number(state.powerstate)
    if (powerstate == null || Number.isNaN(powerstate) || powerstate === 0 || powerstate === 1) return null
    if (powerstate === CIM_POWER_ON) {
      const osPowerSavingState = state?.osPowerSavingState ?? state?.OSPowerSavingState
      return osPowerSavingState != null && Number(osPowerSavingState) === OS_POWER_SAVING
        ? POWER_STATE_SLEEP
        : POWER_STATE_ON
    }
    if (powerstate === CIM_SLEEP_LIGHT || powerstate === CIM_SLEEP_DEEP) return POWER_STATE_SLEEP
    return POWER_STATE_OFF
  }

  // One power-state read that never errors: a failure, timeout or empty response (the error interceptor completes a
  // 504 without a value) all come back as null. Background reads don't show the "device not responding" snackbar.
  private readPowerState(): Observable<PowerState | null> {
    return this.devicesService.getPowerState(this.deviceId(), { background: true }).pipe(
      timeout({ first: POWER_READ_TIMEOUT_MS }),
      map((state) => state ?? null),
      catchError(() => of(null)),
      defaultIfEmpty(null)
    )
  }

  // Shows what AMT reported and returns the label, or null if the reading says nothing about power. Such a reading
  // never changes the colour (that is what showed "Unknown" on an idle device in #3735); the tooltip says AMT could
  // not be reached.
  private applyReading(state: PowerState | null): string | null {
    const label = DeviceToolbarComponent.powerStateLabel(state)
    if (label == null) {
      this.powerStateNote.set(POWER_NOTE_UNREACHABLE)
    } else {
      this.powerState.set(label)
      this.powerStateNote.set(null)
    }
    return label
  }

  // Follows an accepted power action: shows the action on the button (see the colours above) until it has taken effect,
  // then AMT's state again. Reads every POWER_WATCH_INTERVAL_MS for at most POWER_WATCH_TIMEOUT_MS, then stops.
  private watchPowerTransition(action: number): void {
    this.endPowerAction()
    // An earlier read still in flight must not overwrite what this watch shows.
    this.powerFetchCancelled.next()
    const kind = DeviceToolbarComponent.powerTransitionKind(action)
    const startedAt = Date.now()
    // AMT reported the device down, or could not be read, since the action.
    let wentDown = false

    const showRestarting = (): void => this.powerAction.set({ color: POWER_COLOR_OFF, label: POWER_STATE_RESTARTING })
    if (kind === 'restart') {
      showRestarting()
    } else if (kind === 'sleep') {
      this.powerAction.set({ color: POWER_COLOR_SLEEP, label: POWER_STATE_SLEEP })
    } else {
      this.powerAction.set({ color: POWER_COLOR_IN_PROGRESS, label: this.powerState() })
    }

    const reads = timer(POWER_WATCH_INTERVAL_MS, POWER_WATCH_INTERVAL_MS).pipe(
      // Don't compete with a request the toolbar is already making to the device.
      filter(() => !this.isLoading()()),
      exhaustMap(() => this.readPowerState()),
      // After exhaustMap, so a read still in flight at the deadline is dropped and the final read starts on time.
      takeUntil(timer(POWER_WATCH_TIMEOUT_MS)),
      map((state) => ({ state, last: false }))
    )
    // One last read at the deadline, so the button ends on what AMT reports at that time.
    const finalRead = defer(() => this.readPowerState()).pipe(map((state) => ({ state, last: true })))

    this.powerActionInProgress.set(true)
    this.powerStateNote.set(POWER_NOTE_PENDING)
    this.powerWatch = concat(reads, finalRead)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ state, last }) => {
        const label = this.applyReading(state)
        const elapsed = Date.now() - startedAt
        if (label !== POWER_STATE_ON) wentDown = true
        if (
          kind === 'softRestart' &&
          this.powerAction()?.color === POWER_COLOR_IN_PROGRESS &&
          (wentDown || elapsed >= POWER_SOFT_RESTART_DOWN_MS)
        ) {
          showRestarting()
        }

        let done: boolean
        switch (kind) {
          case 'on':
            done = label === POWER_STATE_ON
            break
          case 'sleep':
            // AMT reports the sleep, or it stopped answering (the device slept) and now reports it awake again.
            done = label === POWER_STATE_SLEEP || (label === POWER_STATE_ON && wentDown)
            break
          case 'off':
            done = label === POWER_STATE_OFF
            break
          case 'restart':
            done = label === POWER_STATE_ON && elapsed >= POWER_RESTART_MIN_MS
            break
          case 'softRestart':
            done = label === POWER_STATE_ON && elapsed >= POWER_SOFT_RESTART_MIN_MS
            break
          default:
            done = true
        }

        if (done) {
          this.endPowerAction()
        } else if (last && kind === 'sleep') {
          // Still asleep at the deadline: keep the button yellow.
          this.stopPowerWatch()
          if (wentDown) {
            // AMT stops answering while the device sleeps; the slow check turns the button green once it answers "on".
            this.awaitingWake = true
          } else {
            // AMT reported "on" throughout (e.g. s2idle with AMT still reachable), so it cannot report the wake either.
            this.powerStateNote.set(POWER_NOTE_SLEEP_UNCONFIRMED)
          }
        } else if (last && label == null) {
          // AMT could not be read at the deadline: keep the action on the button rather than fall back to the state
          // from before it (e.g. a Reset turning green unconfirmed). The slow check ends it once AMT answers.
          this.stopPowerWatch()
          this.awaitingWake = true
        } else if (last) {
          this.endPowerAction()
        } else if (label != null) {
          this.powerStateNote.set(POWER_NOTE_PENDING)
        }
      })
    if (kind === 'softRestart') {
      // Turn red at POWER_SOFT_RESTART_DOWN_MS even if a slow read spans that moment. Part of the watch, so it is
      // cancelled when the action ends or is replaced.
      this.powerWatch.add(
        timer(POWER_SOFT_RESTART_DOWN_MS).subscribe(() => {
          if (this.powerAction()?.color === POWER_COLOR_IN_PROGRESS) showRestarting()
        })
      )
    }
  }

  private stopPowerWatch(): void {
    this.powerWatch?.unsubscribe()
    this.powerWatch = null
    this.powerActionInProgress.set(false)
  }

  // Ends any power action shown on the button: from now on it shows AMT's state.
  private endPowerAction(): void {
    this.stopPowerWatch()
    this.awaitingWake = false
    this.powerAction.set(null)
  }

  private loadPowerState(): void {
    // Use cached to dedupe simultaneous requests (KVM deep-link + toolbar both loading).
    this.fetchPowerState(this.devicesService.getPowerStateCached(this.deviceId()))
  }

  refreshPowerState(): void {
    // Bypass the cache so manual refresh always fetches the latest state from the device.
    this.fetchPowerState(
      this.devicesService.getPowerState(this.deviceId()),
      () => {
        const msg: string = this.translate.instant('kvm.errorRetrievePower.value')
        this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
      },
      // AMT answered: show what it reports now instead of a pending power action. If it did not answer (e.g. the device
      // is asleep), the action stays on the button and is still followed.
      () => this.endPowerAction()
    )
  }

  private fetchPowerState(source: Observable<PowerState>, onError?: () => void, onAnswered?: () => void): void {
    this.powerFetchCancelled.next()
    this.isLoading().set(true)

    source
      .pipe(
        map((state): PowerState | null => state ?? null),
        catchError((err) => {
          if (onError) {
            console.error(err)
            onError()
          }
          return of(null)
        }),
        defaultIfEmpty(null),
        finalize(() => {
          this.isLoading().set(false)
        }),
        takeUntil(this.powerFetchCancelled),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((state) => {
        if (this.applyReading(state) != null) onAnswered?.()
      })
  }

  getDeviceCert(): void {
    this.devicesService
      .getDeviceCertificate(this.deviceId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        this.matDialog
          .open(DeviceCertDialogComponent, { data: { certData: data, isPinned: this.isPinned() } })
          .afterClosed()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((pinned) => {
            if (pinned != null) {
              this.device.update((device) => (device ? { ...device, certHash: pinned ? 'yup' : '' } : device))
              this.isPinned.set(!!pinned)
            }
          })
      })
  }

  editDevice(): void {
    if (!environment.cloud) {
      const sub = this.matDialog.open(AddDeviceEnterpriseComponent, {
        height: '500px',
        width: '600px',
        data: this.device()
      })
      sub
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          window.location.reload()
          this.snackBar.open('Device updated successfully', undefined, SnackbarDefaults.defaultSuccess)
        })
    }
  }

  sendPowerAction(action: number): void {
    if (action >= 100) {
      this.preprocessingForAuthorizedPowerAction(action)
    } else {
      this.executePowerAction(action)
    }
  }

  performHTTPBoot(action: number): void {
    this.devicesService
      .getAMTVersion(this.deviceId())
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((amtVersion) => {
        const isCCM = amtVersion?.AMT_SetupAndConfigurationService?.response?.ProvisioningMode === PROVISIONING_MODE_CCM
        const dialogRef = this.dialog.open(HTTPBootDialogComponent, {
          width: '400px',
          disableClose: false,
          data: { isCCM }
        })

        dialogRef
          .afterClosed()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((bootDetails: BootDetails) => {
            if (!bootDetails) {
              return
            }
            this.executeAuthorizedPowerAction(action, false, bootDetails)
          })
      })
  }

  // Add this new method for PBA boot
  performPBABoot(action: number): void {
    forkJoin({
      amtVersion: this.devicesService.getAMTVersion(this.deviceId()).pipe(catchError(() => of(null))),
      sources: this.devicesService.getBootSources(this.deviceId())
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ amtVersion, sources }) => {
        const isCCM = amtVersion?.AMT_SetupAndConfigurationService?.response?.ProvisioningMode === PROVISIONING_MODE_CCM
        const pbaSources = sources.filter((s) => s.biosBootString?.toLowerCase().includes('pba'))
        const dialogRef = this.dialog.open(PBABootDialogComponent, {
          width: '400px',
          disableClose: false,
          data: {
            pbaBootFilesPath: pbaSources,
            action: action,
            isCCM
          }
        })
        dialogRef
          .afterClosed()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((bootDetails: BootDetails) => {
            if (!bootDetails) {
              return
            }
            this.executeAuthorizedPowerAction(action, false, bootDetails)
          })
      })
  }

  performWinREBoot(action: number): void {
    const bootDetails: BootDetails = {
      enforceSecureBoot: true
    }
    this.executeAuthorizedPowerAction(action, false, bootDetails)
  }

  preprocessingForAuthorizedPowerAction(action?: number): void {
    // Handle specific action pre-processing
    switch (action) {
      case 105:
      case 106: // HTTP Boot action
        this.performHTTPBoot(action)
        break
      case 107:
      case 108: // PBA Boot action
        this.performPBABoot(action)
        break
      case 109:
      case 110: // WinRE Boot action
        this.performWinREBoot(action)
        break
      case 101: {
        // Reset to BIOS
        const useSOL = this.router.url.toString().includes('sol')
        this.executeAuthorizedPowerAction(action, useSOL)
        break
      }
      default:
        this.executeAuthorizedPowerAction(action)
        break
    }
  }

  executeAuthorizedPowerAction(action?: number, useSOL = false, bootDetails: BootDetails = {} as BootDetails): void {
    this.isLoading().set(true)
    this.devicesService
      .getAMTFeatures(this.deviceId())
      .pipe(
        switchMap((results: AMTFeaturesResponse) => this.handleAMTFeaturesResponse(results)),
        switchMap((result: boolean) => {
          if (result) {
            return of(null)
          } else {
            return this.checkUserConsent()
          }
        }),
        switchMap((result: any) =>
          this.userConsentService.handleUserConsentDecision(result, this.deviceId(), this.amtFeatures() ?? undefined)
        ),
        switchMap((result: any | UserConsentResponse) =>
          this.userConsentService.handleUserConsentResponse(this.deviceId(), result, 'PowerAction')
        )
      )
      .subscribe({
        next: () => {
          if (action !== undefined) {
            this.executePowerAction(action, useSOL, bootDetails)
          }
        },
        error: () => {
          const msg: string = this.translate.instant('devices.errorInitializing.value')

          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
        },
        complete: () => {
          this.isLoading().set(false)
        }
      })
  }

  executePowerAction(action: number, useSOL = false, bootDetails: BootDetails = {} as BootDetails): void {
    this.isLoading().set(true)
    this.devicesService
      .sendPowerAction(this.deviceId(), action, useSOL, bootDetails)
      .pipe(
        catchError((err) => {
          console.error(err)
          const msg: string = this.translate.instant('devices.errorPowerAction.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
          return of(null)
        }),
        finalize(() => {
          this.isLoading().set(false)
        })
      )
      .subscribe((data) => {
        if (data == null) {
          return // request failed; the error is already shown
        }
        // MPS (cloud) wraps the AMT result in Body; Console returns it at the top level.
        const result = this.isCloudMode ? (data.Body?.RequestPowerStateChange_OUTPUT ?? data.Body) : data
        if (this.isCloudMode && result?.ReturnValueStr === 'NOT_READY') {
          const msg: string = this.translate.instant('devices.powerActionNotReady.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultWarn)
        } else if (result?.ReturnValue != null && Number(result.ReturnValue) === 0) {
          const msg: string = this.translate.instant('devices.powerActionSent.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultSuccess)
          // Only a power action AMT accepted is followed; a rejected one leaves the button as it was.
          this.watchPowerTransition(action)
        } else {
          console.log('Power action failed:', data)
          const msg: string = this.translate.instant('devices.failPowerAction.value')
          this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
        }
      })
  }

  async navigateTo(path: string): Promise<void> {
    const deviceId = this.deviceId()
    if (this.router.url === `/devices/${deviceId}` && path === 'devices') {
      await this.router.navigate(['/devices'])
    } else {
      await this.router.navigate([`/devices/${deviceId}/${path}`])
    }
  }

  sendDeactivate(): void {
    const dialogRef = this.matDialog.open(AreYouSureDialogComponent)
    dialogRef
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result === true) {
          this.isLoading().set(true)
          this.devicesService
            .sendDeactivate(this.deviceId())
            .pipe(
              takeUntilDestroyed(this.destroyRef),
              finalize(() => {
                this.isLoading().set(false)
              })
            )
            .subscribe({
              next: () => {
                const msg: string = this.translate.instant('devices.deactivation.value')
                this.snackBar.open(msg, undefined, SnackbarDefaults.defaultSuccess)
                void this.navigateTo('devices')
              },
              error: (err) => {
                console.error(err)
                const msg: string = this.translate.instant('devices.errorDeactivation.value')
                this.snackBar.open(msg, undefined, SnackbarDefaults.defaultError)
              }
            })
        }
      })
  }

  handleAMTFeaturesResponse(results: AMTFeaturesResponse): Observable<any> {
    this.amtFeatures.set(results)
    if (this.amtFeatures()?.userConsent === 'None') {
      return of(true) // User consent is not required
    }
    return of(false)
  }

  checkUserConsent(): Observable<any> {
    if (
      this.amtFeatures()?.userConsent === 'none' ||
      this.amtFeatures()?.optInState === 3 ||
      this.amtFeatures()?.optInState === 4
    ) {
      return of(true)
    }
    return of(false)
  }

  public get deactivateRemoveAction(): string {
    return this.isCloudMode
      ? this.translate.instant('devices.actions.deactivateCloud.value')
      : this.translate.instant('devices.actions.remove.value')
  }
}
