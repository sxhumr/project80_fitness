import { describe, expect, it } from 'vitest'
import { appleAttributeFilter, createAppleCollector, parseAppleDate } from './apple.js'
import { detectProvider } from './detect.js'
import type { HealthEntry, NormalisedImport } from './types.js'
import { createXmlReader } from './xml.js'

/** A small, fictional export in Apple's format: two sources, units in pounds and miles, a duplicate record. */
export const SAMPLE_EXPORT = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary)*)>
<!ATTLIST HealthData locale CDATA #REQUIRED>
]>
<HealthData locale="en_ZA">
 <ExportDate value="2027-01-12 20:00:00 +0200"/>
 <Me HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexNotSet"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Sample Scale" unit="lb" creationDate="2027-01-10 07:11:00 +0200" startDate="2027-01-10 07:10:00 +0200" endDate="2027-01-10 07:10:00 +0200" value="176.2"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Sample Scale" unit="kg" startDate="2026-12-20 07:00:00 +0200" endDate="2026-12-20 07:00:00 +0200" value="81"/>
 <Record type="HKQuantityTypeIdentifierWaistCircumference" sourceName="Sample Phone" unit="in" startDate="2027-01-10 07:15:00 +0200" endDate="2027-01-10 07:15:00 +0200" value="34"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Sample Watch" unit="count/min" startDate="2027-01-10 07:15:00 +0200" endDate="2027-01-10 07:15:00 +0200" value="61"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Sample Phone" unit="count" startDate="2027-01-10 09:00:00 +0200" endDate="2027-01-10 10:00:00 +0200" value="4000"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Sample Phone" unit="count" startDate="2027-01-10 17:00:00 +0200" endDate="2027-01-10 18:00:00 +0200" value="3000"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Sample Watch" unit="count" startDate="2027-01-10 09:00:00 +0200" endDate="2027-01-10 18:00:00 +0200" value="7600"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Sample Watch" startDate="2027-01-09 22:30:00 +0200" endDate="2027-01-10 06:30:00 +0200" value="HKCategoryValueSleepAnalysisInBed"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Sample Watch" startDate="2027-01-09 23:00:00 +0200" endDate="2027-01-10 02:00:00 +0200" value="HKCategoryValueSleepAnalysisAsleepCore"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Sample Watch" startDate="2027-01-10 01:30:00 +0200" endDate="2027-01-10 03:00:00 +0200" value="HKCategoryValueSleepAnalysisAsleepDeep"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Sample Watch" startDate="2027-01-10 03:30:00 +0200" endDate="2027-01-10 06:00:00 +0200" value="HKCategoryValueSleepAnalysisAsleepREM"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="32" durationUnit="min" sourceName="Sample Watch" startDate="2027-01-11 06:30:00 +0200" endDate="2027-01-11 07:02:00 +0200">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="2027-01-11 06:30:00 +0200" endDate="2027-01-11 07:02:00 +0200" sum="2.61" unit="mi"/>
  <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Sample Watch" unit="count" startDate="2027-01-11 06:30:00 +0200" endDate="2027-01-11 07:02:00 +0200" value="4800"/>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeHiking" duration="1.5" durationUnit="hr" totalDistance="6.5" totalDistanceUnit="km" sourceName="Sample Phone" startDate="2027-01-09 08:00:00 +0200" endDate="2027-01-09 09:30:00 +0200"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeYoga" duration="40" durationUnit="min" sourceName="Sample Phone" startDate="2027-01-08 18:00:00 +0200" endDate="2027-01-08 18:40:00 +0200"/>
</HealthData>`

function importText(text: string, chunk = 4096): NormalisedImport {
  const collector = createAppleCollector({ since: '2026-12-23', until: '2027-01-31' })
  const reader = createXmlReader(collector, appleAttributeFilter)
  for (let i = 0; i < text.length; i += chunk) reader.push(text.slice(i, i + chunk))
  reader.end()
  return collector.result()
}

const of = <K extends HealthEntry['kind']>(r: NormalisedImport, kind: K) =>
  r.entries.filter((e): e is Extract<HealthEntry, { kind: K }> => e.kind === kind)

describe('Apple Health adapter', () => {
  const result = importText(SAMPLE_EXPORT)

  it('detects the export from its contents', () => {
    expect(detectProvider(SAMPLE_EXPORT.slice(0, 200))).toBe('apple')
    expect(detectProvider('\uFEFF<?xml version="1.0"?><HealthData locale="de_DE">')).toBe('apple')
    expect(detectProvider('date,steps\n2027-01-10,9000')).toBeNull()
  })

  it('reads dates from the text, keeping the local date and the offset', () => {
    expect(parseAppleDate('2027-01-10 00:30:00 +0200')).toMatchObject({
      date: '2027-01-10',
      time: '00:30',
      iso: '2027-01-10T00:30:00+02:00',
    })
    expect(parseAppleDate('10/01/2027 07:10')).toBeNull()
  })

  it('converts weight from pounds and waist from inches, inside the campaign only', () => {
    expect(of(result, 'weight')).toEqual([
      expect.objectContaining({ date: '2027-01-10', time: '07:10', kg: 79.9, source: 'Sample Scale' }),
    ])
    expect(of(result, 'waist')).toEqual([expect.objectContaining({ date: '2027-01-10', cm: 86.4 })])
  })

  it('takes the highest single source of steps per day, never phone plus watch', () => {
    // Phone 4000 + 3000 = 7000, watch 7600: the day is 7600, not 14,600. The workout's nested copy is ignored.
    expect(of(result, 'steps')).toEqual([expect.objectContaining({ date: '2027-01-10', steps: 7600 })])
  })

  it('counts sleep stages once, leaving out the overlapping time in bed', () => {
    // Core 23:00–02:00 overlaps deep 01:30–03:00, so asleep is 23:00–03:00 (240) plus REM 03:30–06:00 (150).
    expect(of(result, 'sleep')).toEqual([expect.objectContaining({ date: '2027-01-10', minutes: 390 })])
  })

  it('reads workouts with distance from statistics or the older attribute', () => {
    const workouts = of(result, 'workout').map((w) => [w.activity, w.rawActivity, w.date, w.minutes, w.km])
    expect(workouts).toEqual([
      ['running', 'Running', '2027-01-11', 32, 4.2],
      ['hiking', 'Hiking', '2027-01-09', 90, 6.5],
      ['other', 'Yoga', '2027-01-08', 40, null],
    ])
  })

  it('gives every entry an id that is the same on every import', () => {
    const again = importText(SAMPLE_EXPORT, 7)
    expect(again.entries.map((e) => e.id).sort()).toEqual(result.entries.map((e) => e.id).sort())
    expect(new Set(result.entries.map((e) => e.id)).size).toBe(result.entries.length)
  })

  it('counts what it left out', () => {
    expect(result.skipped).toEqual([{ reason: 'Before or after the campaign', count: 1 }])
  })

  it('rejects files that are not Apple Health exports', () => {
    expect(() => importText('<?xml version="1.0"?><Other/>')).toThrow(/not an Apple Health export/)
    expect(() => importText('<HealthData><Record type="HKQuantityTypeIdentifierBodyMass" value="7')).toThrow(
      /middle of an XML tag/,
    )
  })

  it('skips readings with units or values it cannot trust', () => {
    const odd = SAMPLE_EXPORT.replace('unit="lb"', 'unit="hand"').replace(
      'unit="in" startDate',
      'unit="mm" startDate',
    )
    const r = importText(odd)
    expect(of(r, 'weight')).toEqual([])
    expect(r.skipped).toContainEqual({ reason: 'Unknown unit "hand"', count: 1 })
    expect(r.skipped).toContainEqual({ reason: 'Implausible waist', count: 1 })
  })
})
