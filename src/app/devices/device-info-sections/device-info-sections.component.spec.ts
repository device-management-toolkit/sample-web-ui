/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { beforeEach, describe, expect, it } from 'vitest'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideTranslateService } from '@ngx-translate/core'
import { DeviceInfoSectionsComponent } from './device-info-sections.component'
import { PaneSection } from './device-info-sections'

describe('DeviceInfoSectionsComponent', () => {
  let fixture: ComponentFixture<DeviceInfoSectionsComponent>

  const render = (sections: PaneSection[], idPrefix?: string): HTMLElement => {
    fixture.componentRef.setInput('sections', sections)
    if (idPrefix) fixture.componentRef.setInput('idPrefix', idPrefix)
    fixture.detectChanges()
    return fixture.nativeElement as HTMLElement
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DeviceInfoSectionsComponent],
      providers: [provideTranslateService()]
    }).compileComponents()
    fixture = TestBed.createComponent(DeviceInfoSectionsComponent)
  })

  it('renders nothing for no sections', () => {
    expect(render([]).querySelector('section')).toBeNull()
  })

  it('labels each section by its heading, using the given id prefix', () => {
    const el = render([{ title: 'A', rows: [{ label: 'x', value: 'y' }] }], 'general-device-info')
    const section = el.querySelector('section')
    expect(section?.getAttribute('aria-labelledby')).toBe('general-device-info-0')
    expect(el.querySelector('#general-device-info-0')?.textContent).toContain('A')
  })

  it('shows text as is, flags as yes/no and labels as their translation key', () => {
    const el = render([
      {
        title: 'S',
        rows: [
          { label: 'text', value: 'Intel(R) Core(TM) Ultra 5 135H' },
          { label: 'flagOn', value: true },
          { label: 'flagOff', value: false },
          { label: 'label', value: { key: 'devices.discoveredPane.linkStatusUp.value' } },
          { label: 'mac', value: '88:ae:dd:66:5a:00', mono: true }
        ]
      }
    ])
    const values = Array.from(el.querySelectorAll('[data-cy="deviceInfoValue"]')).map((value) =>
      value.textContent?.trim()
    )
    expect(values).toEqual([
      'Intel(R) Core(TM) Ultra 5 135H',
      'common.yes.value',
      'common.no.value',
      'devices.discoveredPane.linkStatusUp.value',
      '88:ae:dd:66:5a:00'
    ])
    expect(el.querySelectorAll('[data-cy="deviceInfoValue"]')[4].querySelector('code')).not.toBeNull()
  })

  it('shows the hint for a label under its value', () => {
    const el = render([
      {
        title: 'S',
        rows: [
          {
            label: 'productType',
            value: { key: 'devices.productType.unknown.value', hint: 'devices.productType.hintNoIntelMe.value' }
          },
          { label: 'plain', value: { key: 'devices.discoveredPane.linkStatusUp.value' } }
        ]
      }
    ])
    const [withHint, plain] = Array.from(el.querySelectorAll('[data-cy="deviceInfoValue"]'))
    expect(withHint.textContent).toContain('devices.productType.unknown.value')
    expect(withHint.querySelector('[data-cy="deviceInfoHint"]')?.textContent?.trim()).toBe(
      'devices.productType.hintNoIntelMe.value'
    )
    expect(plain.querySelector('[data-cy="deviceInfoHint"]')).toBeNull()
  })

  it('keeps each label with its value for screen readers and lets long values wrap', () => {
    const el = render([{ title: 'S', rows: [{ label: 'devices.discoveredPane.cpuModel.value', value: 'Intel' }] }])
    const group = el.querySelector('[role="group"]')
    expect(group?.getAttribute('aria-label')).toBe('devices.discoveredPane.cpuModel.value')
    expect(group?.querySelector('[role="term"]')?.textContent).toContain('devices.discoveredPane.cpuModel.value')
    const value = group?.querySelector('[role="definition"]')
    expect(value?.textContent?.trim()).toBe('Intel')
    expect(value?.classList).toContain('break-anywhere')
  })

  it('nests subsections one heading level deeper each time', () => {
    const el = render([
      {
        title: 'Network',
        rows: [],
        subsections: [
          { title: 'AMT', rows: [], subsections: [{ title: 'Wired', rows: [{ label: 'ip', value: '10.0.0.1' }] }] }
        ]
      }
    ])
    expect(el.querySelector('h4')?.textContent).toContain('AMT')
    expect(el.querySelector('h5')?.textContent).toContain('Wired')
  })

  it('puts certificate hashes in a collapsed panel with their count', () => {
    const el = render([{ title: 'AMT', rows: [], certHashes: ['aa', 'bb'] }])
    const panel = el.querySelector('[data-cy="discoveredPaneCertHashes"]')
    expect(panel?.textContent).toContain('(2)')
    expect(panel?.querySelectorAll('[role="listitem"]').length).toBe(2)
  })
})
