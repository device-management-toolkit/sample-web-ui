/*********************************************************************
 * Copyright (c) Intel Corporation 2026
 * SPDX-License-Identifier: Apache-2.0
 **********************************************************************/

import {
  DOCUMENT,
  DestroyRef,
  Directive,
  ElementRef,
  InjectionToken,
  afterEveryRender,
  inject,
  input
} from '@angular/core'

// The parts of the CSS Custom Highlight API used here.
export interface HighlightApi {
  // CSS.highlights
  registry: {
    set(name: string, highlight: unknown): unknown
    delete(name: string): boolean
  }
  // new Highlight(...ranges)
  create(ranges: Range[]): unknown
}

// The browser's Highlight API, or null where it is missing (older browsers, jsdom). Tests can provide a fake.
export const HIGHLIGHT_API = new InjectionToken<HighlightApi | null>('HIGHLIGHT_API', {
  providedIn: 'root',
  factory: () => {
    const view = inject(DOCUMENT).defaultView as unknown as {
      CSS?: { highlights?: HighlightApi['registry'] }
      Highlight?: new (...ranges: Range[]) => unknown
    } | null
    const registry = view?.CSS?.highlights
    const Highlight = view?.Highlight
    return registry && Highlight ? { registry, create: (ranges) => new Highlight(...ranges) } : null
  }
})

/**
 * Highlights every case-insensitive match of a search term inside the host's
 * `[appHighlightTarget]` elements, using the CSS Custom Highlight API. The browser paints
 * the matched ranges, so the DOM and Angular's bindings are left untouched.
 *
 * Style it globally (the pseudo-element can't be scoped to a component):
 * `::highlight(<highlightName>) { background-color: ...; }`
 *
 * It repaints after every render rather than only when the term changes, because rows
 * (table pages, sorting, tag edits) change the text under the same term.
 * Where the API is missing it does nothing.
 *
 * @example
 * <mat-table [appHighlight]="searchTerm()" highlightName="devices-filter">
 *   <mat-cell *matCellDef="let d" appHighlightTarget>{{ d.hostname }}</mat-cell>
 * </mat-table>
 */
@Directive({ selector: '[appHighlight]' })
export class HighlightDirective {
  public readonly term = input('', { alias: 'appHighlight' })
  // Registry name, also the name used in the ::highlight() rule. Unique per page.
  public readonly highlightName = input.required<string>()
  // When set, the first match is scrolled into view once per key and term (e.g. per device and search),
  // so long panels show the match without the user hunting for it. Unset = never scroll.
  public readonly highlightScrollKey = input<string | undefined>(undefined)

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private readonly document = inject(DOCUMENT)
  private readonly api = inject(HIGHLIGHT_API)
  private painted = false
  private scrolledKey: string | undefined

  constructor() {
    afterEveryRender({ read: () => this.paint() })
    inject(DestroyRef).onDestroy(() => this.clear())
  }

  private paint(): void {
    const term = this.term().trim().toLowerCase()
    if (!this.api) return
    if (!term) {
      this.clear()
      return
    }
    const ranges: Range[] = []
    for (const target of Array.from(this.host.querySelectorAll('[appHighlightTarget]'))) {
      ranges.push(...this.rangesIn(target, term))
    }
    if (!ranges.length) {
      this.clear()
      return
    }
    this.api.registry.set(this.highlightName(), this.api.create(ranges))
    this.painted = true
    this.scrollToFirst(ranges[0], term)
  }

  private clear(): void {
    if (!this.painted) return
    this.api?.registry.delete(this.highlightName())
    this.painted = false
  }

  private scrollToFirst(range: Range, term: string): void {
    if (this.highlightScrollKey() === undefined) return
    const key = `${this.highlightScrollKey()}|${term}`
    if (key === this.scrolledKey) return
    this.scrolledKey = key
    // Instant, not smooth: a smooth scroll is dropped while a container is still animating in
    // (e.g. the device pane sliding open). Optional call: jsdom has no scrollIntoView.
    range.startContainer.parentElement?.scrollIntoView?.({ block: 'center', behavior: 'instant' })
  }

  // Each text node is searched on its own, so a match never spans two elements.
  private rangesIn(target: Element, term: string): Range[] {
    const ranges: Range[] = []
    const walker = this.document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const original = node.textContent ?? ''
      const text = original.toLowerCase()
      const offsets: { start: number; end: number }[] = []
      let offset = 0
      for (const character of original) {
        const end = offset + character.length
        offsets.push(...Array.from({ length: character.toLowerCase().length }, () => ({ start: offset, end })))
        offset = end
      }
      for (let at = text.indexOf(term); at !== -1; at = text.indexOf(term, at + term.length)) {
        const range = this.document.createRange()
        range.setStart(node, offsets[at].start)
        range.setEnd(node, offsets[at + term.length - 1].end)
        ranges.push(range)
      }
    }
    return ranges
  }
}
