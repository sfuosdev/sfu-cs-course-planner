import { afterEach, expect, it, vi } from 'vitest'
import { checkPrerequisites } from './prerequisites'

afterEach(() => vi.unstubAllGlobals())

it('sends the planned courses and the completed course IDs', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ courses: [] }))
  vi.stubGlobal('fetch', fetchMock)
  const courses = [{ courseId: 2, year: 1, season: 'fall' as const }]

  await checkPrerequisites(courses, [1], new AbortController().signal)

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/prerequisites/check')
  expect(JSON.parse(init.body)).toEqual({ courses, completedCourseIds: [1] })
})
