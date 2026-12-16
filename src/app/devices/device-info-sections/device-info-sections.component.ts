/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { MatDivider } from '@angular/material/divider'
import { MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle } from '@angular/material/expansion'
import { TranslatePipe } from '@ngx-translate/core'
import { PaneLabel, PaneSection, PaneValue } from './device-info-sections'

/**
 * Renders the device details rpc-go reported (see buildDeviceInfoSections), so the
 * discovered device pane and the managed device's General page show them the same way.
 */
@Component({
  selector: 'app-device-info-sections',
  templateUrl: './device-info-sections.component.html',
  styles: '.text-end { text-align: end; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle,
    MatDivider,
    TranslatePipe
  ]
})
export class DeviceInfoSectionsComponent {
  public readonly sections = input.required<PaneSection[]>()
  // Prefix for heading ids, so two lists on one page keep unique aria-labelledby targets.
  public readonly idPrefix = input('device-info-section')

  isFlag(value: PaneValue): value is boolean {
    return typeof value === 'boolean'
  }

  isLabel(value: PaneValue): value is PaneLabel {
    return typeof value === 'object'
  }
}
