import { describe, expect, test } from 'bun:test'
import { findLocationOpener } from '@osm-editor-kit/street-imagery'
import { renderToStaticMarkup } from 'react-dom/server'
import { StreetImageryLocaleProvider } from '../i18n/StreetImageryLocaleProvider'
import {
  LocationPickOverlay,
  LocationPickOverlaySession,
  type LocationPickOverlayProps,
} from './LocationPickOverlay'

const opener = findLocationOpener('streetview')!

const render = (locale: 'en' | 'de', props: Partial<LocationPickOverlayProps> = {}) =>
  renderToStaticMarkup(
    <StreetImageryLocaleProvider locale={locale}>
      <LocationPickOverlaySession mapId="main" opener={opener} {...props} />
    </StreetImageryLocaleProvider>,
  )

describe('LocationPickOverlay', () => {
  test('shows nothing while no opener is armed', () => {
    expect(renderToStaticMarkup(<LocationPickOverlay mapId="main" />)).toBe('')
  })

  test('names the service in the language of the host', () => {
    expect(render('en')).toContain(`place in <strong>${opener.label}</strong>.`)
    expect(render('de')).toContain(`Ort in <strong>${opener.label}</strong> zu öffnen.`)
  })

  test('class names replace the default look', () => {
    const html = render('en', { hintClassName: 'bg-yellow-400', className: 'z-30' })
    expect(html).toContain('bg-yellow-400')
    expect(html).toContain('z-30')
    expect(html).not.toContain('bg-slate-900')
  })
})
