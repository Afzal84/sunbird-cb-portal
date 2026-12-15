import { Injectable, NgZone, inject } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { timeout } from 'rxjs/operators'

@Injectable({
  providedIn: 'root',
})

export class AdivaniTranslationService {
  currentLanguage: string = 'en';
  adivaniCurrentLanguage: string = 'eng'
  baseURl: string = ''
  id: string | null = null;
  translationApiUrl =
    'https://adivaani.tribal.gov.in/api/translation/translate';

  sourceLanguage = 'eng';

  translationLanguages = [
    { name: 'English', code: 'eng' },
    { name: 'Hindi', code: 'hin' },
    { name: 'Santali', code: 'sat' },
    { name: 'Gondi', code: 'gnd' },
    { name: 'Mundari', code: 'mun' },
    { name: 'Bhili', code: 'bhili' },
    { name: 'Bettakuruba', code: 'bettakuruba' },
    { name: 'Garo', code: 'garo' },
    { name: 'Kokborok', code: 'kokborok' },
    { name: 'Koya', code: 'koya' },
    { name: 'Kui', code: 'kui' }
  ];

  isTranslating = false;

  //Elements that should not be translated
  private readonly EXCLUDED_TAGS: string[] = [
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'CODE',
    'PRE',
    'TEXTAREA',
    'INPUT',
    'SELECT',
    'OPTION',
    'SVG',
    'CANVAS',
    'A',
    'MAT-ICON'
  ];

  private translationCache = new Map<string, string>();
  private originalTextMap = new Map<Text, string>();
  private writtenTextMap = new Map<Text, string>()
  private translationVersion = 0;
  private readonly requestTimeoutMs = 15000
  /** Stop a run when the API keeps failing, instead of trying every string */
  private readonly maxConsecutiveFailures = 5

  private readonly excludedTags = [
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE',
    'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
    'SVG', 'CANVAS'
  ];

  private readonly concurrentRequests = 3;
  private zone = inject(NgZone)
  constructor(
    private http: HttpClient,
  ) { }

  nextVersion(): number {
    this.translationVersion += 1
    return this.translationVersion
  }

  isCurrentVersion(version: number): boolean {
    return version === this.translationVersion
  }

  private extractTextNodes(root: HTMLElement): {
    node: Text
    originalText: string
  }[] {
    const visibility = new Map<Element, boolean>()
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node: Node) => {

          const text = node.nodeValue?.trim()

          if (!text) {
            return NodeFilter.FILTER_REJECT
          }

          const parent = node.parentElement

          if (!parent) {
            return NodeFilter.FILTER_REJECT
          }

          if (this.excludedTags.includes(parent.tagName)) {
            return NodeFilter.FILTER_REJECT
          }

          if (
            parent.closest(
              'svg, [data-no-translate], [contenteditable="true"], [nodtranslate], [custom-lang], [role="article"]'
            )
            || this.EXCLUDED_TAGS.includes(parent.tagName)
          ) {
            return NodeFilter.FILTER_REJECT
          }

          if (!visibility.has(parent)) {
            const style = window.getComputedStyle(parent)
            visibility.set(parent, style.display !== 'none'
              && style.visibility !== 'hidden'
              && parent.getClientRects().length > 0)
          }
          if (!visibility.get(parent)) {
            return NodeFilter.FILTER_REJECT
          }

          return NodeFilter.FILTER_ACCEPT
        }
      }
    )

    const nodes: {
      node: Text
      originalText: string
    }[] = []

    while (walker.nextNode()) {

      const node = walker.currentNode as Text

      if (node.nodeValue !== this.writtenTextMap.get(node)) {
        this.originalTextMap.set(node, node.nodeValue || '')
        this.writtenTextMap.delete(node)
      }

      nodes.push({
        node,
        originalText: this.originalTextMap.get(node)!
      })
    }

    return nodes
  }

  private async translateText(
    text: string,
    targetLanguage: string
  ): Promise<string> {

    const cacheKey = `${this.sourceLanguage}_${targetLanguage}_${text}`

    if (this.translationCache.has(cacheKey)) {
      return this.translationCache.get(cacheKey)!
    }

    const payload = {
      text,
      source_language: this.sourceLanguage,
      target_language: targetLanguage
    }

    const response = await this.http
      .post<any>(this.translationApiUrl, payload)
      .pipe(timeout(this.requestTimeoutMs))
      .toPromise()

    const translatedText = response?.translated_text

    if (!translatedText) {
      throw new Error('Empty translation response')
    }

    this.translationCache.set(cacheKey, translatedText)

    return translatedText
  }


  /**
   * Runs outside Angular: watching the page, the requests and the text updates
   * don't need change detection, and running them inside it can freeze the page.
   */
  translatePage(targetLanguage: string, version: number): Promise<void> {
    return this.zone.runOutsideAngular(() => this.runTranslation(targetLanguage, version))
  }

  public async runTranslation(
    targetLanguage: string,
    version: number
  ): Promise<void> {

    try {

      // Wait until DOM changes stop
      await this.waitForDOMStability(1000, 10000)

      // Stop if another language was selected
      if (version !== this.translationVersion) {
        return
      }


      // Extract text only after page content is ready
      const textNodes = this.extractTextNodes(document.body)

      // Each distinct string is sent once and written into every node that shows it
      const nodesByText = new Map<string, { node: Text, originalText: string }[]>()
      textNodes.forEach(item => {
        const key = item.originalText.trim()
        const group = nodesByText.get(key)
        if (group) {
          group.push(item)
        } else {
          nodesByText.set(key, [item])
        }
      })

      const texts = Array.from(nodesByText.keys())
      let index = 0
      let consecutiveFailures = 0

      const worker = async (): Promise<void> => {
        while (
          index < texts.length &&
          version === this.translationVersion &&
          consecutiveFailures < this.maxConsecutiveFailures
        ) {
          const text = texts[index]
          index += 1
          try {
            const translated = await this.translateText(text, targetLanguage)
            consecutiveFailures = 0
            if (version === this.translationVersion) {
              (nodesByText.get(text) || []).forEach(item =>
                this.writeTranslation(item.node, item.originalText, translated))
            }
          } catch {
            consecutiveFailures += 1
          }
        }
      }

      await Promise.all(Array.from({ length: this.concurrentRequests }, () => worker()))

    } finally {

      if (version === this.translationVersion) {
        this.isTranslating = false
      }

      console.log('[Adivaani] Translation completed')
    }
  }


  private waitForDOMStability(
    quietTime = 2000,
    maxWait = 15000
  ): Promise<void> {

    return new Promise(resolve => {

      let debounceTimer: any
      let maxWaitTimer: any
      let resolved = false

      const observer = new MutationObserver(() => {
        clearTimeout(debounceTimer)
        debounceTimer = setTimeout(finish, quietTime)
      })

      const finish = () => {

        if (resolved) {
          return
        }

        resolved = true

        observer.disconnect()
        clearTimeout(debounceTimer)
        clearTimeout(maxWaitTimer)

        resolve()
      }

      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
      })

      // Wait until DOM has remained unchanged for 2 seconds
      debounceTimer = setTimeout(finish, quietTime)

      // Never wait indefinitely
      maxWaitTimer = setTimeout(finish, maxWait)

    })
  }

  /** Puts the English back, but only where the text is still the translation this service wrote. */
  restoreOriginalText(): void {
    this.writtenTextMap.forEach((written, node) => {
      if (node.isConnected && node.nodeValue === written) {
        node.nodeValue = this.originalTextMap.get(node) || written
      }
    })
    this.writtenTextMap.clear()
  }

  private writeTranslation(node: Text, originalText: string, translated: string): void {
    const expected = this.writtenTextMap.has(node) ? this.writtenTextMap.get(node) : originalText
    // Skip nodes that were removed, or that Angular changed while the request was running
    if (!node.isConnected || node.nodeValue !== expected) {
      return
    }
    const trimmedStart = originalText.trimStart()
    const leadingWhitespace = originalText.slice(0, originalText.length - trimmedStart.length)
    const trimmedEnd = originalText.trimEnd()
    const trailingWhitespace = originalText.slice(trimmedEnd.length)
    const value = leadingWhitespace + translated + trailingWhitespace
    node.nodeValue = value
    this.writtenTextMap.set(node, value)
  }
}
