import { TestBed } from '@angular/core/testing'
import { HttpClientTestingModule } from '@angular/common/http/testing'
import { AdivaniTranslationService } from './adivani-translation.service'

describe('AdivaniTranslationService – writeTranslation', () => {
  let service: AdivaniTranslationService

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] })
    service = TestBed.inject(AdivaniTranslationService)
  })

  afterEach(() => {
    document.body.textContent = ''
  })

  function makeNode(text: string): Text {
    const node = document.createTextNode(text)
    document.body.appendChild(node)
    return node
  }

  function write(node: Text, original: string, translated: string): void {
    ;(service as any).writeTranslation(node, original, translated)
  }

  it('writes the translated text onto the node', () => {
    const node = makeNode('hello')
    write(node, 'hello', 'नमस्ते')
    expect(node.nodeValue).toBe('नमस्ते')
  })

  it('preserves leading whitespace', () => {
    const node = makeNode('  hello')
    write(node, '  hello', 'नमस्ते')
    expect(node.nodeValue).toBe('  नमस्ते')
  })

  it('preserves trailing whitespace', () => {
    const node = makeNode('hello  ')
    write(node, 'hello  ', 'नमस्ते')
    expect(node.nodeValue).toBe('नमस्ते  ')
  })

  it('preserves both leading and trailing whitespace', () => {
    const node = makeNode('\n hello \t')
    write(node, '\n hello \t', 'नमस्ते')
    expect(node.nodeValue).toBe('\n नमस्ते \t')
  })

  it('skips the node when its value was changed externally', () => {
    const node = makeNode('original')
    node.nodeValue = 'changed by angular'
    write(node, 'original', 'नमस्ते')
    expect(node.nodeValue).toBe('changed by angular')
  })
})
