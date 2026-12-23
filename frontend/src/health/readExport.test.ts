// @vitest-environment node
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { readExport } from './readExport'

/** Fictional data only. Never put a real health export in the repository. */
const EXPORT = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Workout)*)>
]>
<HealthData locale="en_ZA">
 <ExportDate value="2027-01-12 20:00:00 +0200"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Sample Scale" unit="kg" startDate="2027-01-10 07:10:00 +0200" endDate="2027-01-10 07:10:00 +0200" value="79.9"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Sample Phone" unit="count" startDate="2027-01-10 09:00:00 +0200" endDate="2027-01-10 10:00:00 +0200" value="9120"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="32" durationUnit="min" sourceName="Sample Watch" startDate="2027-01-11 06:30:00 +0200" endDate="2027-01-11 07:02:00 +0200">
  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="2027-01-11 06:30:00 +0200" endDate="2027-01-11 07:02:00 +0200" sum="4.2" unit="km"/>
 </Workout>
</HealthData>
`

const CDA = `<?xml version="1.0"?><ClinicalDocument xmlns="urn:hl7-org:v3"><title>Sample</title></ClinicalDocument>`

const zip = (files: Record<string, string>, name = 'export.zip') =>
  new File([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))], name)

const summary = async (file: File) =>
  (await readExport(file)).entries.map((e) => `${e.kind}:${e.date}`).sort()

describe('reading an export file', () => {
  it('finds export.xml in the zip and ignores the clinical file and routes', async () => {
    const file = zip({
      'apple_health_export/export_cda.xml': CDA,
      'apple_health_export/workout-routes/route_2027-01-11_6.30am.gpx': '<gpx/>',
      'apple_health_export/export.xml': EXPORT,
    })
    expect(await summary(file)).toEqual(['steps:2027-01-10', 'weight:2027-01-10', 'workout:2027-01-11'])
  })

  it('finds the export by its contents when the phone translated its name', async () => {
    expect(await summary(zip({ 'apple_health_export/导出.xml': EXPORT }, '导出.zip'))).toHaveLength(3)
  })

  it('reads a bare export.xml too', async () => {
    expect(await summary(new File([EXPORT], 'export.xml'))).toHaveLength(3)
  })

  it('gives the same entries, with the same ids, when the same file is read twice', async () => {
    const file = zip({ 'apple_health_export/export.xml': EXPORT })
    const a = await readExport(file)
    const b = await readExport(file)
    expect(b.entries).toEqual(a.entries)
  })

  it('reports progress as it reads', async () => {
    const seen: number[] = []
    await readExport(new File([EXPORT], 'export.xml'), (p) => seen.push(p.read))
    expect(seen.at(-1)).toBe(new Blob([EXPORT]).size)
  })

  it('refuses files that are not Apple Health exports', async () => {
    await expect(readExport(new File(['date,steps\n2027-01-10,9000\n'], 'steps.csv'))).rejects.toThrow(
      /not an Apple Health export/,
    )
    await expect(readExport(zip({ 'notes/readme.xml': '<?xml version="1.0"?><Notes/>' }))).rejects.toThrow(
      /No Apple Health export/,
    )
    await expect(
      readExport(new File([new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])], 'broken.zip')),
    ).rejects.toThrow()
    await expect(readExport(new File([EXPORT.slice(0, 600)], 'export.xml'))).rejects.toThrow(
      /middle of an XML tag/,
    )
  })
})
