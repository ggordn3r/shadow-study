# Last verification run

Date: 2026-12-11. Versions: python 3.12.16, pvlib 0.16.1, shapely 2.2.0.

```
PASS  1 sun vs pvlib (9441 samples, alt>=5): worst elevation 0.0105 deg at minutes miami/equinox 2026-03-20T22:32:00.000Z; worst azimuth 0.1386 deg at minutes honolulu/summer 2026-06-21T22:34:00.000Z (limit 0.5)
PASS  2 sunrise/sunset vs SPA (30 events): worst 1.479 min at seattle/equinox sunset (limit 2)
PASS  3 shadow areas vs shapely (300 cases x total+offsite): worst rel diff 0.0000% at A/miami/summer 2026-06-21T18:00:00.000Z offsite: py 4.70 vs js 4.70 (limit 0.5%)
PASS  4 house minutes, grid replica (60 scenario-city-days): worst gap 0 min at A/honolulu/winter: replica 265 vs js 265 (limit 2)
PASS  5 house minutes, exact polygon (60 scenario-city-days, 75 disagreeing minutes): worst |fraction-0.5| among disagreements 0.0559 at D/honolulu/summer 2026-06-21T21:07:00.000Z (fraction 0.556) (band 0.1)
INFO  5 largest minute-total gap, exact vs JS: 21 min at B/nyc/winter: exact 349 vs js 328; 1 of 60 records differ by more than 15 min
ALL CHECKS PASSED
```

The INFO line shows how far the total shaded minutes differ between the exact roof-polygon test and the model's 5x5 grid; the gate in check 5 instead requires that the two methods disagree only on minutes where the exact shaded fraction is within 0.1 of one half.
