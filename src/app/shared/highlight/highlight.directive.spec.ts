/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Component, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { HIGHLIGHT_API, HighlightApi, HighlightDirective } from './highlight.directive'

@Component({
  imports: [HighlightDirective],
  template: `
    @if (shown()) {
      <div [appHighlight]="term()" highlightName="test-hl" [highlightScrollKey]="scrollKey()">
        <p appHighlightTarget>Alpha <b>alpha</b> beta</p>
        <p>alpha outside a target</p>
        @for (row of rows(); track row) {
          <span appHighlightTarget>{{ row }}</span>
        }
      </div>
    }
  `
})
class HostComponent {
  term = signal('')
  rows = signal<string[]>([])
  shown = signal(true)
  scrollKey = signal<string | undefined>(undefined)
}

describe('HighlightDirective', () => {
  let highlights: Map<string, { ranges: Range[] }>
  let api: HighlightApi | null
  const painted = (): string[] => highlights.get('test-hl')?.ranges.map((r) => r.toString()) ?? []
  const setup = () => {
    const fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    const update = (fn: (host: HostComponent) => void): void => {
      fn(fixture.componentInstance)
      fixture.detectChanges()
      TestBed.tick()
    }
    return { fixture, update }
  }

  beforeEach(() => {
    // jsdom has no CSS Custom Highlight API, so a fake records what would be painted.
    highlights = new Map()
    api = { registry: highlights, create: (ranges) => ({ ranges }) }
    TestBed.configureTestingModule({ providers: [{ provide: HIGHLIGHT_API, useFactory: () => api }] })
  })

  it('paints case-insensitive matches inside targets only, across nested elements', () => {
    const { update } = setup()
    update((h) => h.term.set('ALPHA'))
    expect(painted()).toEqual(['Alpha', 'alpha'])
  })

  it('ignores surrounding whitespace in the term', () => {
    const { update } = setup()
    update((h) => h.term.set('  beta '))
    expect(painted()).toEqual(['beta'])
  })

  it('repaints when the text changes under the same term', () => {
    const { update } = setup()
    update((h) => h.term.set('gamma'))
    expect(highlights.has('test-hl')).toBe(false)
    update((h) => h.rows.set(['gamma one', 'two gamma gamma']))
    expect(painted()).toEqual([
      'gamma',
      'gamma',
      'gamma'
    ])
  })

  it('clears the highlight when the term is emptied or nothing matches', () => {
    const { update } = setup()
    update((h) => h.term.set('alpha'))
    expect(highlights.has('test-hl')).toBe(true)
    update((h) => h.term.set(''))
    expect(highlights.has('test-hl')).toBe(false)
    update((h) => h.term.set('alpha'))
    update((h) => h.term.set('zzz'))
    expect(highlights.has('test-hl')).toBe(false)
  })

  it('removes its highlight when destroyed', () => {
    const { update } = setup()
    update((h) => h.term.set('alpha'))
    update((h) => h.shown.set(false))
    expect(highlights.has('test-hl')).toBe(false)
  })

  it('does nothing where the browser lacks the Highlight API', () => {
    api = null
    const { update } = setup()
    expect(() => update((h) => h.term.set('alpha'))).not.toThrow()
  })

  describe('scrolling to the first match', () => {
    let scrolled: string[]
    beforeEach(() => {
      scrolled = []
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.textContent?.trim() ?? '')
      }
    })
    afterEach(() => {
      delete (Element.prototype as Partial<Element>).scrollIntoView
    })

    it('does not scroll without a scroll key', () => {
      const { update } = setup()
      update((h) => h.term.set('beta'))
      expect(scrolled).toEqual([])
    })

    it('scrolls the first match into view once per key and term', () => {
      const { update } = setup()
      update((h) => {
        h.rows.set(['gamma'])
        h.scrollKey.set('a')
        h.term.set('gamma')
      })
      expect(scrolled).toEqual(['gamma'])
      // Later renders with the same key and term leave the user's scroll position alone.
      update((h) => h.rows.set(['gamma', 'more gamma']))
      expect(scrolled).toEqual(['gamma'])
      update((h) => h.term.set('alpha'))
      expect(scrolled.length).toBe(2)
      update((h) => h.scrollKey.set('b'))
      expect(scrolled.length).toBe(3)
    })

    it('waits for a match before using up the key', () => {
      const { update } = setup()
      update((h) => {
        h.scrollKey.set('a')
        h.term.set('delta')
      })
      expect(scrolled).toEqual([])
      update((h) => h.rows.set(['delta']))
      expect(scrolled).toEqual(['delta'])
    })
  })
})
