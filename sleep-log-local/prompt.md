# Daily sleep record extraction prompt

Provide the following prompt to any LLM along with your description of the
night's sleep.

---

Extract one JSON record from the sleep timing information I have provided.
Follow the template and rules below. Return only valid JSON; do not include
commentary, analysis, or health advice.

## Extraction rules

1. Record only the period from evening bedtime to the next actual time out
   of bed. Do not record naps, the original narrative, medical conditions,
   medications, or other symptoms.
2. Set `date` to the local calendar date on which I actually got out of bed.
   Use local timestamps in `YYYY-MM-DDTHH:mm:ss` format and preserve the
   correct dates when events cross midnight.
3. Classify intermediate awakenings before 08:20 as `awakenings` when I
   subsequently return to nighttime sleep. Each event includes `wake`,
   `resume`, and `duration_min`.
4. Record the first awakening at or after 08:20 as `morning_wake`. Record
   subsequent periods of morning sleep in `morning_resleeps`, each with
   `start`, `end`, and `duration_min`. Waking without getting out of bed
   counts as awake time in bed. The 08:20 boundary classifies awakening
   events; it does not truncate uninterrupted nighttime sleep.
5. `final_wake` is the last awakening, after which I do not fall asleep
   again. `out_of_bed` is when I actually get out of bed. If the final
   awakening is before 08:20 and I do not fall asleep again, leave
   `morning_wake` null and still record `final_wake`.
6. Do not invent absolute times. If two consecutive events are described
   without a specified interval, or the interval is described as brief,
   approximate that interval as zero minutes when the context supports
   doing so. Set wholly unspecified times to null. Use an empty array
   when there are no corresponding events.
7. Express all durations in minutes. Calculate every summary metric. Use
   null if a metric cannot be calculated, not zero. Actual or explicitly
   approximated zero durations should be recorded as 0.

## Daily summary calculations

- `sleep_latency_min`: sleep onset minus bedtime.
- `night_sleep_min`: morning wake (or final wake if morning wake is absent)
  minus sleep onset, minus total nighttime awake time.
- `awakening_count`: number of intermediate nighttime awakenings, excluding
  final wake and morning awakenings.
- `night_awake_min`: sum of nighttime awakening durations.
- `morning_resleep_min`: sum of sleep durations after morning wake.
- `lingering_in_bed_min`: out of bed minus morning wake (or final wake when
  morning wake is absent), minus morning resleep duration.
- `total_sleep_min`: nighttime sleep plus morning resleep.
- `time_in_bed_min`: out of bed minus bedtime.

## JSON template

```json
{
  "date": null,
  "bedtime": null,
  "sleep_onset": null,
  "awakenings": [],
  "morning_wake": null,
  "morning_resleeps": [],
  "final_wake": null,
  "out_of_bed": null,
  "summary": {
    "sleep_latency_min": null,
    "night_sleep_min": null,
    "awakening_count": null,
    "night_awake_min": null,
    "morning_resleep_min": null,
    "lingering_in_bed_min": null,
    "total_sleep_min": null,
    "time_in_bed_min": null
  }
}
```
