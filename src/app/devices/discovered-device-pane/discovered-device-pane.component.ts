/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  LOCALE_ID,
  ViewChild,
  computed,
  inject,
  input,
  output
} from '@angular/core'
import { MatButton, MatIconButton } from '@angular/material/button'
import { MatIcon } from '@angular/material/icon'
import { TranslatePipe } from '@ngx-translate/core'
import { adoptEligibility } from '../adopt-eligibility'
import { Device, DeviceInfo } from '../../../models/models'
import { DeviceInfoSectionsComponent } from '../device-info-sections/device-info-sections.component'
import {
  buildDeviceInfoSections,
  deviceTimestamp,
  PaneLabel,
  PaneSection,
  ControlMode,
  productTypeHint
} from '../device-info-sections/device-info-sections'

/**
 * Read-only details for a device rpc-go has discovered and reported to console,
 * but that is not managed by Console. Everything shown is what rpc-go reported;
 * nothing here talks to AMT, because console has no credentials for it yet.
 */
@Component({
  selector: 'app-discovered-device-pane',
  templateUrl: './discovered-device-pane.component.html',
  styleUrls: ['./discovered-device-pane.component.scss'],
  // All state is inputs and computed signals.
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatIconButton,
    MatIcon,
    DeviceInfoSectionsComponent,
    TranslatePipe
  ],
  host: {
    role: 'complementary',
    '[attr.aria-labelledby]': '"discovered-pane-title"',
    '(document:keydown.escape)': 'closed.emit()'
  }
})
export class DiscoveredDevicePaneComponent implements AfterViewInit {
  private readonly locale = inject(LOCALE_ID)

  public readonly device = input.required<Device>()
  public readonly productType = input('')
  // The devices table's control mode for this device, so both show the same label.
  public readonly controlMode = input<ControlMode | ''>('')
  // The fetch for the latest copy failed, so what is shown may be out of date or missing.
  public readonly loadError = input(false)
  public readonly closed = output<void>()
  public readonly adopt = output<void>()

  @ViewChild('title') title?: ElementRef<HTMLElement>

  public readonly info = computed<DeviceInfo | undefined>(() => this.device().deviceInfo)
  // Whether the device can be adopted, worked out once per device change.
  public readonly adoption = computed(() => adoptEligibility(this.device()))

  public readonly firstDiscovered = computed(() => deviceTimestamp(this.info()?.firstDiscovered, this.locale))
  public readonly lastSynced = computed(() => deviceTimestamp(this.info()?.lastSynced, this.locale))

  public readonly sections = computed<PaneSection[]>(() => {
    // With no usable SKU the device didn't report a type, so say so rather than drop the row,
    // and explain why when the details show it. No details at all shows Unknown too, matching the devices table.
    const productType = this.productType() || this.unknownProductType()
    return buildDeviceInfoSections(this.device(), productType, this.controlMode())
  })

  private unknownProductType(): PaneLabel {
    const hint = productTypeHint(this.device())
    return hint ? { key: 'devices.productType.unknown.value', hint } : { key: 'devices.productType.unknown.value' }
  }

  ngAfterViewInit(): void {
    // Move focus into the pane so keyboard and screen reader users land on what just opened.
    this.title?.nativeElement.focus()
  }
}
