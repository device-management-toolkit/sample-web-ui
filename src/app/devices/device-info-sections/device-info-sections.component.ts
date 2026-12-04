/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { MatDivider } from '@angular/material/divider'
import { MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle } from '@angular/material/expansion'
import { MatCard, MatCardContent, MatCardHeader, MatCardSubtitle, MatCardTitle } from '@angular/material/card'
import { TranslatePipe } from '@ngx-translate/core'
import { PaneLabel, PaneSection, PaneValue } from './device-info-sections'
import { normalizeSearchTerm } from '../device-search'

/**
 * Renders the device details rpc-go reported (see buildDeviceInfoSections), so the
 * discovered device pane and the managed device's General page show them the same way.
 */
@Component({
  selector: 'app-device-info-sections',
  templateUrl: './device-info-sections.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle,
    MatDivider,
    MatCard,
    MatCardHeader,
    MatCardTitle,
    MatCardSubtitle,
    MatCardContent,
    TranslatePipe
  ]
})
export class DeviceInfoSectionsComponent {
  public readonly sections = input.required<PaneSection[]>()
  // Prefix for heading ids, so two lists on one page keep unique aria-labelledby targets.
  public readonly idPrefix = input('device-info-section')
  // Show each section as its own card, two to a row, like the other cards on the General tab.
  public readonly cards = input(false)
  // Card layout only: a subtitle under the first card's title (e.g. when the device last synced).
  public readonly subtitle = input('')
  public readonly sectionPairs = computed(() => {
    const sections = this.sections()
    const pairs: PaneSection[][] = []
    for (let i = 0; i < sections.length; i += 2) pairs.push(sections.slice(i, i + 2))
    return pairs
  })
  // The page's search term, so a matching certificate hash opens its panel. The highlight
  // itself is painted by an appHighlight ancestor over the appHighlightTarget values here.
  public readonly searchTerm = input('')

  // Titles of sections whose certificate hashes match the search, so their panel opens. Same rule as
  // the highlight (trimmed, case-insensitive substring), so an opened panel always shows a highlight.
  public readonly matchingHashSections = computed(() => {
    const needle = normalizeSearchTerm(this.searchTerm())
    if (!needle) return new Set<string>()
    return new Set(
      this.sections()
        .filter((section) => section.certHashes?.some((hash) => hash.toLowerCase().includes(needle)))
        .map((section) => section.title)
    )
  })

  isFlag(value: PaneValue): value is boolean {
    return typeof value === 'boolean'
  }

  isLabel(value: PaneValue): value is PaneLabel {
    return typeof value === 'object'
  }
}
