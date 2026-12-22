import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { StreetImageryLogo, type StreetImageryLogoId } from './index'

const render = (id: StreetImageryLogoId, mono?: boolean) =>
  renderToStaticMarkup(<StreetImageryLogo className="size-5" id={id} mono={mono} />)

describe('StreetImageryLogo', () => {
  test.each([
    ['mapillary', 'mapillary-logo'],
    ['mapillary-signs', 'mapillary-logo'],
    ['panoramax', 'panoramax-logo'],
    ['streetview', 'google-street-view-logo'],
    ['infra3d:some-project', 'infra3d-logo'],
  ] as const)('%s', (id, file) => {
    const html = render(id)
    expect(html).toMatch(new RegExp(`src="[^"]*${file}\\b[^"]*\\.svg"`))
    expect(html).toContain('class="size-5"')
    expect(html).toContain('alt=""')
  })

  test('Look Around is drawn in the text colour', () => {
    expect(render('lookaround')).toContain('fill="currentColor"')
  })

  test('mono: black Mapillary and infra3D, the others keep their colours', () => {
    expect(render('mapillary', true)).toContain('mapillary-logo-mono')
    expect(render('infra3d:some-project', true)).toContain('brightness(0)')
    expect(render('panoramax', true)).toBe(render('panoramax'))
    expect(render('streetview', true)).toBe(render('streetview'))
  })

  test('nothing for a service without a logo', () => {
    expect(render('kartaview')).toBe('')
  })
})
