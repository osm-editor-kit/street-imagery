import { expect, test } from 'bun:test'
import { capturedAtOfLineTiles } from './lineCapturedAt'

const names = { capturedAt: 'captured_at', isPano: 'is_pano', sequenceId: 'id' }
const line = (id: string, captured_at: unknown, is_pano = false) => ({
  properties: { id, captured_at, is_pano },
})

test('counts a line that tile borders cut once', () => {
  expect(capturedAtOfLineTiles([line('a', 1), line('a', 1), line('b', 1)], names)).toEqual([1, 1])
})

test('only lines of the photo type', () => {
  const lines = [line('a', 1), line('b', 2, true)]
  expect(capturedAtOfLineTiles(lines, names, 'pano')).toEqual([2])
  expect(capturedAtOfLineTiles(lines, names, 'flat')).toEqual([1])
})

test('leaves out lines without a time', () => {
  expect(capturedAtOfLineTiles([line('a', undefined), { properties: null }], names)).toEqual([])
})
