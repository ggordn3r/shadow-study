# Height Setback Shadow Simulator — Design

Date: 2026-12-11
Status: approved by the user, 2026-12-11

## 1. Intent

A small public website, hosted on GitHub Pages, that lets policymakers and
pro-housing advocates see what a **height setback** rule costs in floor area,
homes, and land cost per home, and how much **shadow** it actually prevents.

Height setbacks require the upper part of a building to sit farther from the
lot line than the lower part. They are usually justified as preserving light
and air for neighbors, which is what a shadow study measures. The site shows
that trade side by side: floor area and homes lost against shadow avoided.

It is a **general explainer** that anyone can use. Its defaults match
**Honolulu**, because that is the main audience.

It has **two pages**:
- **The simulator** (main page): intro, interactive simulation, and outputs.
- **Methodology** (documentation page): assumptions, rules, method, sources,
  and limitations, so the main page stays uncluttered.

### Why the framing matters

The audience includes skeptical policymakers. The tool must visibly **show
the trade, not just the loss**. Where a modeling choice could favor one side,
the default favors the setback rule, so the site can say "even on the most
generous reading, this setback costs X." At Honolulu's latitude the sun is
high and shadows are short, so honest numbers are expected to make the
pro-housing case on their own.

## 2. Goals, non-goals, anti-goals

**Goals**
- Sliders and dropdowns update the 3D view, the shadow, and every output
  instantly, with no perceptible lag on an ordinary laptop or phone.
- The shadow drawn on screen is exactly the shape whose area is reported.
  The picture and the numbers can never disagree.
- Results are compared against a clearly stated baseline (section 6).
- The main page stays focused. Explanations of assumptions and method live
  on the methodology page.
- The site loads fast from a static host with no server and no build step.
- The math is checked independently: sun positions against pvlib, shadow
  areas against shapely.

**Non-goals (this version)**
- Surrounding buildings, beyond one neighbor house (section 7.1). A later
  toggle will add them; the code must be structured so this is an addition,
  not a rewrite (section 9).
- Real parcels, maps, GIS data, or terrain. The ground is flat and otherwise
  empty.
- Zoning FAR caps, lot coverage limits, parking, and height limits. The tool
  isolates the setback's effect while holding height and footprint fixed.
- A cost pro forma or a "does it pencil" verdict. Feasibility is shown through
  physical outputs plus one cost signal: land cost per home.
- Structural costs of step-backs. These are explained in text on the
  methodology page, not modeled (section 7.4).
- Shadows falling on building faces or terraces, including the building's own.

**Anti-goals (a failure even if it works)**
- Looking rigged. Every assumption is visible and adjustable, and the defaults
  lean generous toward the setback.
- Numbers that disagree with the picture.
- Misstating a real law. Presets cite their exact code sections, which were
  read from the current Honolulu code.
- False precision. Displayed numbers are rounded (section 8.2).
- A heavy or slow page. No multi-megabyte runtimes such as in-browser Python.
- A cluttered main page. Methodology text belongs on its own page.

## 3. Constraints

- **Hosting:** GitHub Pages, which only serves static files, so all live
  computation runs in the visitor's browser.
- **Audience:** non-technical readers, so plain language, labeled units
  (ft, sq ft), and no jargon without a one-line explanation.
- **Devices:** desktop first, readable on phones (section 8.5).
- **Units:** U.S. customary (feet, square feet, dollars).
- **Local tools:** Python is available via Miniconda at
  `%USERPROFILE%\miniconda3` and Node 22 is installed. Both are used only
  for development and verification, never at runtime.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Everything in the browser in plain JavaScript: SunCalc for the sun, exact shadow geometry of our own, and three.js for the isometric view. Python (pvlib plus shapely) runs locally only as a checking tool. | Instant updates, a small page, no build step, and the only option that stays simple once surrounding buildings are added. The shadow and floor-area math is our own code, so independent verification is required. |
| B | Python running in the browser (Pyodide) with pvlib and shapely. | A 20–40 MB first download and 5–15+ seconds before anything appears, slower slider updates, and the 3D view still needs JavaScript. |
| C | Precompute every slider combination in Python (pvlib with shapely, or pybdshadow) into files. | Millions of combinations, coarse slider jumps, and surrounding buildings would multiply everything again. |

The user picked **A**. pybdshadow was rejected as a dependency: it supports
Python 3.7–3.9 only, can't run on Pages, and the geometry it does (projecting
prisms onto the ground) is simple enough to implement and verify directly.
SWAN (a TU Delft ray-tracing tool for full 3D city models) is far more than
this needs. No package called "cityshade" could be found.

## 5. Pages

Both pages share a slim header with the site title and two links:
**Simulator** and **Methodology**.

### 5.1 Simulator page (`index.html`)

Top to bottom:

1. **Title and subtitle.** Suggested, final wording left to the builder:
   *"How Much Shade Does a Height Setback Buy?"* /
   *"An interactive shadow study of what height setbacks cost in floor area
   and homes, and how much shadow they actually prevent."*
2. **Opener paragraph.** About 120–180 words covering three things:
   - What a shadow analysis is: a study of where a proposed building's
     shadow falls at set times of year, often required near parks or
     sidewalks.
   - How height setbacks relate to it: setbacks push upper floors away from
     neighbors, mainly to preserve light and air.
   - How setbacks reduce buildable area and feasibility: every foot of
     setback comes off every affected floor, so land cost is spread over
     fewer homes, and step-backs add construction complexity.
3. **The simulator.** A full-width top bar (location, lot size, day, time),
   then the sidebar on the left (1/3 width) and the 3D view on the right
   (2/3 width), about the same height.
4. **Outputs.** A headline sentence followed by output tiles with deltas.
5. **One line pointing to the methodology page,** for example "How this works:
   assumptions, rules, and sources →". No methodology text on this page
   beyond short tooltips or help links.

### 5.2 Methodology page (`methodology.html`)

A plain, readable document page with no 3D and no heavy scripts. Sections,
each with an anchor so the simulator can link straight to it:

1. **What the simulator does,** in plain words, and what the baseline is.
2. **Height setback rules.** The rule model (section 7.3) in words, with a
   simple diagram (an inline SVG section drawing is fine). Each preset with
   its exact code citation and a link to the code.
3. **How the building steps back.** One step vs. every 10, 5, or 3 floors
   vs. every floor, and why "every floor" is the generous but unrealistic case. This
   includes the structural cost note (section 7.4).
4. **Assumptions.** A table: each assumption, its default, why, and its
   source or "rule of thumb." This includes yards, street side (with the
   section 7.1 explanation), lot shape, the neighbor house's size
   and placement, floor-to-floor height, efficiency, home size, minimum floor
   plate, and land price.
5. **Sun and shadow method.** Sun position source, the time window and why,
   how shadows are computed, and what "off-site" means.
6. **Outputs defined.** Each tile's formula in words.
7. **Limitations.** Flat ground, a single building with one stand-in
   neighbor house, no FAR caps (and that a FAR cap can bind before a setback
   does), no structural costs, and no shadows on building faces. House shade
   is measured on its roof, not its walls or windows.
8. **Verification.** How the math was checked against pvlib and shapely.
9. **Sources.**
10. **Code repository link** and a "last updated" date.

## 6. Baseline

The baseline is the **same city, lot, footprint, and requested height with no
height setback**: a plain box. Every delta is computed against that box, which
isolates what the setback rule alone costs.

In the 3D view, the volume the setback removes is drawn as a ghost
(transparent outline). The baseline shadow is drawn as a dashed outline so the
shadow avoided is visible.

## 7. Model

### 7.1 Site

All site geometry is built in a local frame first: the lot centered on the
origin, its front (street) edge on the local "south" side. It is then turned
into compass coordinates by the street side, always a multiple of 90°, so lot
and building edges always run north-south or east-west. Rotating the building
on its lot is a later release (section 13).

- **Lot:** a rectangle with an area from the lot-size dropdown. Options are
  5,000, 10,000, 20,000, and 40,000 sq ft. **Default: 10,000.** Its
  proportions come from the lot shape.
- **Lot shape** (an assumption). Options:
  - **Square (default):** 1:1. The default lot is 100 × 100 ft.
  - **Wide 3:2:** the long side runs along the street.
  - **Long 3:2:** the short side is on the street and the lot runs deep.

  With r = lot width along the street ÷ lot depth (1, 1.5, or 2/3), lot
  width = √(lot area · r) and lot depth = √(lot area / r).

  There is **one shape setting, for the lot only** (the user's decision). The
  building has no shape setting of its own: it takes its shape from the
  lot's buildable area, as below.
- **Required yard:** the same depth on all four sides (an assumption,
  **default 10 ft**). Honolulu LUO Table 21-3.3 sets front, side, and rear
  yards in the apartment and apartment mixed-use districts at 10 ft for uses
  other than single-unit, two-unit, or duplex dwellings.
- **Footprint:** a rectangle centered on the lot.
  - **Largest legal footprint:** the whole buildable area inside the yards,
    (lot width − 2·yard) × (lot depth − 2·yard).
  - **Smaller footprints** shrink the building evenly from all four sides,
    so the building keeps an equal extra gap e to the yard line on every
    side. Solve (W − 2e)(D − 2e) = footprint for e, where W × D is the
    buildable area.
  - **Reset on change:** whenever the lot shape, lot size, or required yard
    changes, the footprint input **resets to the largest legal footprint**.
  - **Slider range:** 2,000 sq ft up to the largest legal footprint. The
    smallest maximum, a Wide or Long 5,000 sq ft lot, is about 2,510 sq ft,
    so the range is never empty.
  - **Default:** the maximum, 6,400 sq ft on the default square lot.
  - **Examples on the default 10,000 sq ft lot:** Square 80 × 80 =
    6,400 sq ft. Wide 3:2 about 102.5 × 61.6 ≈ 6,320 sq ft. Long 3:2 is the
    same area turned 90°.
  - **Gaps:** a footprint smaller than the maximum leaves a gap between the
    building and the yard line. The setback only starts removing area once it
    uses up that gap. The methodology page explains this, because it is a
    real design response.
- **Street side:** one lot edge is the front, facing the street. It's an
  assumption with **default south**, and options N/E/S/W. It matters only for
  rules that apply to "sides and rear," such as Honolulu's apartment rule,
  because those leave the street-facing wall alone.
  - In the Northern Hemisphere, a building's shadow falls mostly to the north,
    especially in winter.
  - With the street on the south, the setback lands on the north wall, so it
    trims the shadow as much as it can. This gives the rule its largest
    shadow benefit, which is the generous default.
  - With the street on the north, the north wall is exempt and the setback
    barely changes the shadow.

  Draw a street band along the front edge in the view.
- **Neighbor house:** one two-story house on the lot directly **behind** the
  building, across the rear lot line from the street. With the default south
  street, it sits to the north, which is where winter shadows fall.
  - A box 30 ft wide (parallel to the rear lot line), 40 ft deep, and 22 ft
    tall, with a flat roof for measuring. Centered on the building's
    front-to-back axis.
  - Its near wall sits a set distance beyond the rear lot line. That distance
    is an assumption, **default 15 ft**, range 0–150 ft, step 5. With the
    default 10 ft yard, the house is 25 ft from the building's rear wall at
    ground level.
  - It moves with the street side and the lot's depth, so it is always the
    neighbor behind.
  - It stands in for surrounding buildings until those are added. It doesn't
    block the ground shadow: off-site shadow is computed as if the house
    weren't there, which is a simplification noted on the methodology page.
  - Its own shade measure is defined in section 7.8.
- **Location:** a city dropdown that changes only the sun's path.

| City | Lat | Lon | Time zone |
|---|---|---|---|
| Honolulu (default) | 21.3069 | −157.8583 | Pacific/Honolulu |
| Miami | 25.7617 | −80.1918 | America/New_York |
| San Francisco | 37.7749 | −122.4194 | America/Los_Angeles |
| New York City | 40.7128 | −74.0060 | America/New_York |
| Seattle | 47.6062 | −122.3321 | America/Los_Angeles |

### 7.2 Building and floors

- **Height slider:** requested height in feet, range 20–400 ft, step 5 ft,
  **default 120 ft**.
- **Floor-to-floor height:** an assumption, **default 10 ft**, uniform for all
  floors including the ground floor (a simplification).
- **Floors:** floor(requested height / floor-to-floor), so 120 ft gives
  12 floors. The built height H is floors × floor-to-floor. The slider readout
  shows both, for example "120 ft (12 floors)."
- Floor *i* (0-based) spans heights [i·f, (i+1)·f].

### 7.3 Height setback rules

**What the law says (read from the current Honolulu code, 2026 S-11).**

- **Apartment districts,** LUO §21-3.80-1(c)(2) (A-2, A-3) and
  §21-3.90-1(c)(2) (AMX-2, AMX-3): "for any portion of a structure over 40
  feet in height, additional side and rear setbacks" are required. "For each
  10 feet of additional height or portion thereof, an additional 1-foot
  setback," and "the additional setback … must be a continuous plane from the
  top of the structure to the height of 40 feet above grade."
- **LUO Figure 21-3.3** draws this as a **slanted plane**. The wall rises at
  the required yard line to 40 ft, then the envelope slopes inward at
  10 (vertical) : 1 (horizontal) up to the top. The same figure covers B-2,
  BMX-3, and IMX-1.
- **Waikīkī,** LUO §21-9.80-5(c)(2) (apartment precinct) and §21-9.80-6(c)(2)
  (resort mixed-use precinct): "for any portion of a structure above 40 feet
  in height, additional front, side, and rear height setbacks equal to 1 foot
  for each 10 feet in height, or fraction thereof." It adds: "within the
  height setback, buildings with graduated, stepped forms are encouraged."
  **LUO Figure 21-9.2** shows the same 10:1 slanted plane from the required
  yard line, with h/10 of setback at the top.

**The model.** There is one rule shape: a slanted plane. A rule has these
parameters:

- **Starts at** (H₀, ft): the height where the plane begins, at the yard line.
- **Steps back** (1 ft for every N ft of height above H₀).
- **Applies to:** *sides and rear* (3 edges, not the street side), or *all
  sides*.
- **Measured from:** always the required yard line (the plane starts there).
  Fixed, not a control.

The setback depth at the top is D = ⌈(H − H₀) / N⌉ ft when H > H₀, otherwise
0, following "or portion thereof." The plane runs from (0 ft, H₀) to
(D ft, H), so the required setback at height z is
s(z) = D · (z − H₀) / (H − H₀) for z > H₀. When (H − H₀) is a multiple of N
this is exactly (z − H₀)/N. A floor's walls must sit inside the plane at the
floor's top, so floor *i* needs sᵢ = s((i+1)·f) whenever (i+1)·f > H₀.

**"How it steps back"** controls how the building follows the plane. It is a
visible switch (segmented buttons), not a dropdown, so all five options are
always in view. They run from the coarsest to the finest: Single step, Every
10 floors, Every 5 floors, Every 3 floors, Every floor. (Every 5 and every 10
were added after launch, on 2026-12-11.)

- **Every floor (default):** each floor uses its own sᵢ. This is the most
  floor area the rule allows (generous), but not realistic to build.
- **Every 10, 5, or 3 floors:** affected floors are grouped in blocks of 10,
  5, or 3, starting with the first affected floor. Each block uses the
  largest sᵢ in it, which is its top floor's. When every affected floor fits
  in one block, the result equals a single step (every 10 floors on the
  default 12-floor building).
- **Single step:** every affected floor uses D, the deepest setback, so the
  whole upper section is pushed back once, as a plain box on a plain box.
  The user wants this kept as a **toy case**: it is the easiest form to
  understand, it shows the rule's full depth at a glance, and it is also the
  realistic, cheapest-to-build response. Because D grows with total height,
  it also shows clearly that a taller building pushes its *entire* upper
  section farther in.

**Presets** (buttons that set the rule parameters; any later change to a
parameter makes the active preset show as "Custom"):

| Preset | H₀ | N | Applies to | Code |
|---|---|---|---|---|
| Honolulu apartment (A-2, A-3, AMX-2, AMX-3) **(default)** | 40 | 10 | sides and rear | LUO §21-3.80-1(c)(2), §21-3.90-1(c)(2); Fig. 21-3.3 |
| Waikīkī (apartment and resort mixed-use precincts) | 40 | 10 | all sides | LUO §21-9.80-5(c)(2), §21-9.80-6(c)(2); Fig. 21-9.2 |
| No height setback | — | — | — | Same as the baseline |

Note for the methodology page: Waikīkī's actual front yards are larger
(averages of 15–20 ft), but the model uses one yard depth for all sides. Say
so in the assumptions table.

**Applying setbacks to floors.** For floor *i* with setback sᵢ and each
affected edge:

- gap = the base distance from that edge's lot line to the building wall,
  which is yard + e on every edge (e = 0 at the largest legal footprint;
  section 7.1). Compute it per edge anyway, as (lot width − building width) / 2
  for the sides and (lot depth − building depth) / 2 for front and rear, so
  later releases with turned or reshaped buildings fit in without changes.
- inset = max(0, yard + sᵢ − gap).

The floor is the base rectangle pulled in by its inset on each affected edge,
in the local frame, then turned by the street side. The result is off-center
when not all edges are affected.

**Viability.** A floor whose area is below the **minimum workable floor
plate** (an assumption, **default 1,500 sq ft**, a rule of thumb: room for an
elevator, two stairs, a corridor, and at least one home) can't hold homes
and isn't built. Setbacks never shrink as height rises, so non-viable floors
are always at the top.

- D depends on the built height, so step the floor count down from the
  requested count. Use the tallest count at which every floor is viable,
  with the plane recomputed for that height.
- The dropped floors are drawn as a red ghost stacked on the built building,
  labeled "too small to build." The Floors output shows built versus
  requested floors.

**Step-backs** = the number of built floors whose rectangle differs from the
floor below it, so a setback the gap absorbs adds none. Each one is a transfer level and a new roof to waterproof.

### 7.4 Structural cost note (methodology page text only)

When a wall steps in, either the columns holding it up continue down through
the floors below, or the wall sits on a heavy transfer beam or slab. Columns
cost little floor area, a couple of square feet each per floor. Transfer
structures are expensive and eat ceiling height. Each step also adds a terrace
to waterproof, makes pipes and ducts offset, and stops floors from repeating.

In earthquake country, ASCE 7 (the national structural loads standard)
treats a story more than 130% as wide as an adjacent story as a "vertical
geometric irregularity," which triggers extra seismic design. Source: the
NCSEA seismic guide.

No standard rule of thumb exists for the floor area lost, so none is modeled.
This explains why a single step, or a step every 3, 5, or 10 floors, is
realistic and a step at every floor is not.

### 7.5 Floor area, homes, and cost outputs

Over built floors only:

- **Buildable floor area (GFA)** = Σ floor areas.
- **Net (sellable or rentable) area** = GFA × efficiency (an assumption,
  **default 80%**).
- **Estimated homes** = floor(net area / average home size). Average home size
  is an assumption, **default 800 sq ft**.
- **Actual FAR** = GFA / lot area.
- **Land cost per home** = land price ($ per sq ft of lot) × lot area / homes.
  **Land price** is a main input in the sidebar, not hidden among the
  assumptions. **Default $200/sq ft of lot** (the user's figure), range $25–
  $1,000, step $5. The % change in land cost per home depends only on the
  change in homes, not on the land price. The methodology page should say so,
  which makes the delta robust to that input.
- **Deltas:** (scenario − baseline) / baseline, shown as % (and as a count for
  homes). If homes = 0, show "—" for land cost per home.

### 7.6 Sun

- **Day dropdown:** Winter solstice (Dec 21, **default**), Spring equinox
  (Mar 20), Summer solstice (Jun 21). Use year 2026. Winter is the default
  because it has the longest shadows (the worst case).
- **Time slider:** from one hour after sunrise to one hour before sunset, in
  15-minute steps. This is the window San Francisco's shadow rule uses. The
  readout is local clock time, including daylight saving where the city
  observes it, as residents experience it. Use the browser's Intl time zone
  support with the IANA zones above. **Default: 2:00 pm**, clamped to the
  window.
- **Play button:** animates the time slider across the window, at about
  10 seconds per day.
- **Sun position:** SunCalc (BSD-2 licensed), which pybdshadow also uses via
  its Python port. Provides altitude, azimuth, sunrise, and sunset.
- **Sun indicator** in the view: a small sun marker or arrow showing the
  sun's direction, plus an altitude and azimuth readout in the corner.

### 7.7 Shadow

The ground is a flat plane at z = 0. Coordinates: x = east, y = north, in
feet, with the lot centered on the origin.

- Each built floor is a box (a convex prism) spanning [z₀, z₁]. The shadow
  code should still accept any convex footprint, not only axis-aligned ones,
  so the later building-rotation release needs no change here.
- Its shadow on the ground is the convex hull of its four corners at z₀ and
  at z₁, each shifted by the shadow offset for its height.
- Shadow offset for height h = −h · cot(altitude) · u, where u is the
  horizontal unit vector pointing toward the sun. SunCalc 2.x (the current
  release, 2.1.4) reports altitude and azimuth in degrees, with azimuth
  clockwise from north (0 = N, 90 = E, 180 = S). Version 1.x used radians
  and measured azimuth from south, so pin the version. The tests pin this
  conversion (section 10).
- Building shadow = the union of all floor shadows, using polygon-clipping
  (MIT licensed).
- **Off-site shadow** = the area of (building shadow minus the lot).
  This is what neighbors and the street experience.
- **Shadow now** = off-site shadow at the selected time.
- **Shadow, day average** = the mean off-site shadow over the window, sampled
  every 15 minutes.
- The same polygons are drawn in the 3D view and used for the numbers.
- When the sun is below about 2° altitude, which shouldn't happen inside the
  window, skip the sample rather than produce enormous shadows.

### 7.8 Neighbor house: minutes in shadow

**House in shadow** is the total number of minutes, within the day's window
(one hour after sunrise to one hour before sunset), that the building's
shadow covers **at least half of the house's roof**.

- **Roof points:** a 5 × 5 grid of points spread evenly over the roof, at the
  roof's height h_r = 22 ft.
- **Shadow on the roof plane:** the same method as section 7.7, but cast onto
  the horizontal plane z = h_r instead of the ground. Only the part of each
  floor box above h_r counts, and offsets use (h − h_r). A point is shaded
  when it falls inside any floor's shadow hull on that plane. Floors are
  convex, so this is a fast point-in-convex-polygon test with no polygon
  union needed.
- **Sampling:** every 1 minute across the window. The house counts as in
  shadow at a sample when at least 13 of the 25 points are shaded. Minutes in
  shadow = the number of such samples.
- **Baseline:** computed the same way for the no-setback box. The delta is
  shown in minutes.
- **Why half the roof:** the roof is easy to see change in the 3D view, and
  "at least half" avoids counting a sliver of shadow as the whole house.
  Walls and windows are not measured separately. The methodology page states
  the definition plainly.
- The house's own shadow is ignored. Only the tall building's shadow counts.

## 8. Simulator interface

### 8.1 Top bar (full width) and sidebar (left 1/3)

```
Top bar
  Site   Location [Honolulu ▾]   Lot size [10,000 sq ft ▾]
  Sun    Day [Winter solstice ▾]   Time ─────●───  2:00 pm  [▶]

Sidebar
Building and land
  Footprint      ──────●  6,400 sq ft   (max for this lot)
  Height         ───●────  120 ft (12 floors)
  Land price     ──●─────  $200 / sq ft of lot

Height setback
  Preset       [Honolulu apartment] [Waikīkī] [None]
  Starts at    ──●──────  40 ft
  Steps back   1 ft for every ──●── 10 ft of height
  Applies to   (•) Sides & rear  ( ) All sides
  How it steps back [Single step | Every 10 floors | Every 5 floors |
                     Every 3 floors | Every floor]

▸ Assumptions (collapsed)                       What are these? →
  Site:      Lot shape [Square | Wide 3:2 | Long 3:2]
             Street side South · Required yard 10 ft
             House distance from rear lot line 15 ft
  Building:  Floor-to-floor 10 ft · Min floor plate 1,500 sq ft
  Homes:     Efficiency 80% · Avg home 800 sq ft
```

- The assumption controls stay on the simulator page so readers can test
  them, but stay collapsed. Each one has a short label only. "What are
  these? →" and small "?" links go to the matching anchors on the
  methodology page.
- Slider ranges: "Starts at" 10–120 ft, step 5. "Steps back 1 ft per N ft"
  1–20, step 0.5. Builder may adjust.

### 8.2 Outputs (below the simulator)

A **headline sentence** that updates live, for example:

> "This setback removes **11% of the floor area (8 homes)**. In exchange,
> off-site shadow shrinks by **X%**, and the house behind it spends **Y fewer
> minutes** in shadow (**A** instead of **B**) on the winter solstice."

The floor-area and homes figures are what the default scenario produces
(section 10). X, Y, A, and B are whatever the shadow math gives. If the house
is never shaded in either case, drop that clause.

If the setback removes nothing: "This setback doesn't change this building.
The footprint is already far enough from the yard lines."

A secondary line gives the trade-off ratio: "About **X sq ft of housing per
sq ft of shadow avoided**." Omit it when shadow avoided is 0.

**Tiles**, each with the value and a delta against the baseline:

- Buildable floor area
- Estimated homes
- Floors (built / requested)
- Actual FAR
- Land cost per home
- Off-site shadow, now
- Off-site shadow, day average
- House in shadow (minutes, shown as "1 h 35 min" when over an hour; delta in
  minutes)
- Step-backs

**Rounding:** floor area to the nearest 100 sq ft, shadow to the nearest
100 sq ft, FAR to 1 decimal, dollars to the nearest $100, percentages to
whole numbers.

### 8.3 3D view (right 2/3)

- three.js with an orthographic camera at a classic isometric angle. Drag
  rotates around the vertical axis only. Scroll or pinch zooms. A "Reset
  view" button returns to the default. The camera auto-fits when the building
  size changes a lot.
- **Ground:** a large light plane with a faint grid every 50 ft (to show
  scale) and a north arrow.
- **Lot:** outline on the ground, a dashed yard line, and a street band along
  the front edge.
- **Building:** stacked floor boxes with subtle floor lines. Face shading
  comes from a directional light placed at the sun's direction, without
  shadow maps.
- **Removed volume:** a transparent ghost. Floors too small to build are a
  red ghost.
- **Shadow:** the computed polygon drawn on the ground in translucent dark
  gray, plus the baseline shadow as a dashed outline.
- **Neighbor house:** a simple two-story house shape (a pitched roof is fine
  visually; the measurement uses the flat roof plane). It visibly darkens and
  shows an "in shadow" label at moments when it counts as in shadow under
  section 7.8, so the picture matches the minute count. Drawing partial shade
  on it, for example with three.js shadow maps on the house only, is the
  builder's call.
- Colors and styling are the builder's call. Keep the palette calm and
  legible, and make sure the shadow reads clearly against the ground. Both
  pages share one stylesheet.

### 8.4 Shareable links

The full input state goes into the URL query string. A "Copy link" button
lets advocates share an exact scenario, and loading a URL restores it.
Invalid values fall back to defaults.

### 8.5 Layout and access

- Below about 900 px wide, the top bar, the sidebar, and the view stack.
- Every control has a visible label, a value readout, and keyboard support
  (native range inputs and selects).
- All outputs are text, so nothing is conveyed only by the picture.

## 9. Code structure

No build step. ES modules loaded directly by the browser, with third-party
libraries copied into `vendor/` (no CDN at runtime) with their licenses.

```
index.html              simulator page
methodology.html        documentation page (no 3D, no vendor libraries)
css/style.css           shared by both pages
js/main.js              wires inputs → model → view and outputs
js/model/cities.js      city table
js/model/rules.js       presets with citations (also read by methodology page if useful)
js/model/massing.js     inputs → list of floors (pure, no DOM)
js/model/sun.js         SunCalc wrapper: position, daylight window, local time (pure)
js/model/shadow.js      floor boxes + sun → ground polygons, union, off-site area (pure)
js/model/metrics.js     GFA, homes, FAR, land $/home, deltas, headline text (pure)
js/view/scene.js        three.js scene: ground, lot, building, ghosts, shadow
js/ui/controls.js       sidebar
js/ui/outputs.js        headline and tiles
js/ui/urlstate.js       URL query ↔ state
vendor/                 three.module.js, suncalc (ESM wrapper), polygon-clipping ESM build, licenses
tests/                  node --test unit tests for js/model/*
tools/verify/           Python cross-check (see section 10)
docs/superpowers/specs/ this document
```

Assumption defaults and preset values live in one place (`js/model/`) so the
simulator and the methodology page can't drift apart. Whether the
methodology page reads them at load time or a test checks that its tables
match is the builder's call.

**Room for surrounding buildings later.** The model works on a *list* of
buildings, each a list of boxes. Shadow functions accept any number of boxes.
Neighbors will be added as more boxes, plus three.js shadow maps if shadows on
their walls are wanted.

**Room for the report page later** (section 13):
- The `js/model/` modules stay pure and runnable from Node with no DOM, so a
  script can sweep many rules, cities, and buildings in batch.
- A rule is a plain data object with a `type` field (this build has one
  type, the slanted plane). Other jurisdictions' rule forms, such as a fixed
  step-back depth above a base height or a plane measured from the street
  line only, can be added as new types without touching the rest.
- Each rule object carries its citation, so a report can list sources
  automatically.

## 10. Verification

- **Unit tests** (Node's built-in `node --test`, no dependencies) for the pure
  model modules:
  - **Massing, the default scenario:** Honolulu apartment preset, 10,000 sq ft
    lot, 6,400 sq ft (80 × 80 ft) footprint, 120 ft and 12 floors, 10 ft
    yard, so gap = yard. D = 8 ft and the plane is exactly 1 ft per 10 ft.
    Floors 5–12 have sᵢ = 1…8 ft, and each floor is (80 − 2sᵢ) × (80 − sᵢ).
    - **Every floor:** GFA = 4 × 6,400 + (6,162 + 5,928 + 5,698 + 5,472 +
      5,250 + 5,032 + 4,818 + 4,608) = **68,568 sq ft** against a baseline of
      76,800, or **−10.7%**. Homes: 68 vs. 76, **−8**.
    - **Every 3 floors:** setbacks of 3, 6, and 8 ft for floors 5–7, 8–10, and
      11–12. GFA = 25,600 + 3 × 5,698 + 3 × 5,032 + 2 × 4,608 =
      **67,006 sq ft (−12.8%)**.
    - **Single step:** all of floors 5–12 at 8 ft, so 64 × 72 = 4,608 each.
      GFA = 25,600 + 8 × 4,608 = **62,464 sq ft (−18.7%)**. Homes: 62,
      **−14**.
  - **Massing, other cases:** the Waikīkī preset (all sides), "or portion
    thereof" rounding when H − H₀ isn't a multiple of N, gap absorption, and
    the viability cutoff (including the plane being recomputed for the shorter
    height).
  - **Lot shapes:** a Wide 3:2 10,000 sq ft lot is about 122.5 × 81.6 ft,
    and its largest legal footprint is about 102.5 × 61.6 ft (≈ 6,320 sq ft).
    Long 3:2 is the same turned 90°. A smaller footprint keeps an equal gap
    on all four sides. Changing the lot shape, lot size, or yard resets the
    footprint to the largest legal value.
  - **Shadow:** a box under a known sun gives a known area. Sun at the zenith
    gives the footprint only. Off-site subtraction works. Direction checks:
    an afternoon sun puts the shadow east, and a winter-noon sun in the
    Northern Hemisphere puts it north.
  - **Street side:** turning the street side and the sun's azimuth by the
    same 90° leaves every area and the house minutes unchanged.
  - **House:** with the sun due south at a known altitude, the shadow edge
    on the roof plane lands where (H − h_r) · cot(altitude) puts it. A house
    fully inside, fully outside, or straddling that edge gives 25, 0, or a
    partial count of shaded points. The 13-of-25 threshold is respected, and
    minutes add up across one-minute samples.
  - **Sun:** the azimuth conversion and window bounds.
  - **Metrics:** deltas, rounding, and the edge cases zero homes and zero
    shadow change.
- **Python cross-check** (`tools/verify/`, its own conda environment from
  `environment.yml`: Python 3.12, pvlib, shapely, numpy):
  - A Node script exports a grid of cases (cities × days × times × several
    buildings) with the JS sun angles, shadow polygons, and areas, as JSON.
  - `verify.py` recomputes the sun position with pvlib (SPA), the shadow
    union and areas with shapely, and the house roof's shaded fraction with
    shapely (the union of the roof-plane shadow hulls, intersected with the
    roof).
  - Pass criteria: sun altitude and azimuth within 0.5° for altitudes ≥ 5°,
    shadow areas within 0.5%, and the house's in-shadow minutes within a few
    minutes of shapely's. The 5 × 5 grid is an approximation of the exact
    fraction, so small differences near the threshold are expected.
  - This is run during development, not on Pages.
- **Manual check** in a browser: sliders feel instant, the picture matches
  the numbers, a share link round-trips, both pages link to each other, the
  methodology anchors work, and the layout works at phone width.

## 11. Deployment

A public GitHub repository with Pages serving the `main` branch root.
Creating the repository and turning on Pages are outward-facing steps, so
**confirm with the user before doing them**. Include a short README covering
what the tool is, how to run it locally (any static server), how to run the
tests, and how to run the Python cross-check.

## 12. Decided vs. left to the builder

**Decided by the user**
- General explainer with Honolulu defaults. City presets: Honolulu, Miami,
  San Francisco, New York City, Seattle.
- Show the trade (floor area and homes lost against shadow avoided), not just
  the loss.
- Feasibility = physical outputs plus land cost per home (option A of the
  feasibility discussion).
- Lot-size dropdown: 5k / 10k / 20k / 40k sq ft. Actual FAR in the outputs.
- A "How it steps back" control with the generous mode as default, and a
  step-backs count in the outputs.
- **Single step stays** as a visible option: a toy case that helps users
  understand the rule.
- Structural costs of step-backs explained in text, not modeled.
- Build approach A (all in the browser in JavaScript; Python for verification
  only).
- Sidebar 1/3, isometric 3D view 2/3, outputs below. Square footprint by
  default. After launch (2026-12-11): location, lot size, and the sun controls
  moved to a full-width top bar so the sidebar and the view are about the
  same height, and the view stretches to the sidebar's height (up to the
  window's).
- **Two pages:** the simulator, and a separate methodology page for
  assumptions and method.
- **The Waikīkī rule** is at LUO §21-9.80-5(c)(2), which the user supplied.
- **Land price** is a main sidebar input with a default of **$200/sq ft** of
  lot.
- **One neighbor house** (two stories) sits behind the building in the shadow
  path until surrounding buildings arrive. A new output reports the total
  minutes it spends in shadow.
- **Assumptions add one lot shape setting** (Square, Wide 3:2, Long 3:2). It
  has no separate building shape; the building fills the lot's buildable
  area. Changing the lot shape resets the footprint to the largest legal
  size.
- **Rotating the building on its lot** is wanted, but in a later release.

**Findings from the code (verified 2026-12-11 against the current
Honolulu code, 2026 S-11)**
- Both Honolulu rules are **slanted planes** at 1 ft per 10 ft above 40 ft,
  measured from the required yard line (Figures 21-3.3 and 21-9.2). An
  earlier draft of this document wrongly modeled the apartment rule as a
  single step. There is now one rule shape, and the single step lives on as
  a stepping option.
- The apartment rule applies to sides and rear. Waikīkī's applies to front,
  side, and rear.
- The apartment-district rule is current law. §21-3.90-1 carries amendments
  through Ord. 26-7 and still contains it.

**Calls made in this document (the user should check)**
- Baseline = the same building with no height setback.
- Default scenario: Honolulu, a 10,000 sq ft lot, maximum footprint
  (6,400 sq ft), 120 ft, the Honolulu apartment preset, every-floor stepping,
  winter solstice, 2:00 pm.
- A 10 ft yard on all sides. The setback is measured from the yard line.
- Street side south by default, which is generous to the rule's shadow
  benefit (section 7.1).
- Assumption defaults: 10 ft floor-to-floor, 80% efficiency, 800 sq ft
  average home, and 1,500 sq ft minimum floor plate (a rule of thumb,
  unsourced).
- **The footprint also resets to the largest legal size when the lot size or
  yard changes**, not only when the shape changes, so the setback always
  starts out biting. Earlier drafts only clamped it.
- **A smaller footprint shrinks evenly from all four sides**, keeping the
  building's proportions close to the buildable area's.
- **The house sits on the lot behind the building** (opposite the street),
  centered, 15 ft beyond the rear lot line by default. It measures 30 × 40 ft
  and is 22 ft tall, and it moves with the street side and lot depth.
- **"House in shadow"** counts minutes when the shadow covers at least half
  the roof, sampled every minute on a 5 × 5 grid of roof points. Walls are
  not measured separately.
- The house doesn't block the ground shadow in the off-site area numbers.
- Non-viable top floors are dropped, and the building is shortened.
- Shadow window and sampling: one hour after sunrise to one hour before
  sunset, every 15 minutes, following San Francisco's shadow-study
  convention.
- No zoning FAR cap or lot coverage limit is modeled. The methodology page
  notes that a FAR cap can bind before a setback does.
- Assumption controls stay collapsed on the simulator page, with their
  explanations on the methodology page.
- Shareable URLs.

**Left to the builder**
- Final title and subtitle wording, the opener paragraph prose (within
  section 5.1), and the methodology page prose (within section 5.2).
- Visual styling, colors, and typography.
- Exact slider ranges and steps, beyond those given.
- Camera details and the auto-fit behavior.
- Tile layout and responsive breakpoints.

## 13. Later phases (not in this build)

Recorded so this build doesn't close doors. None of this is built now.

1. **Surrounding buildings toggle** (section 9). It replaces or joins the
   single neighbor house.
2. **Rotate the building on its lot.** The lot, street, and neighbor house
   stay put, and the building turns by an angle. The setback planes are still
   measured from the lot's yard lines, so a turned building gets clipped at
   its corners first. The massing code then needs floors that aren't
   axis-aligned, checked against lot-aligned planes. It also needs a new
   largest-legal-footprint calculation for a turned rectangle inside the
   yards. The shadow code already handles any convex floor (section 7.7).
3. **Real height setback and sky exposure plane rules from each example
   city** (Miami, San Francisco, New York City, Seattle) as presets, read
   from each city's code with citations, like the Honolulu presets. Some will
   need new rule types (section 9), such as NYC's street-wall base height
   followed by a sky exposure plane measured from the street line. These
   presets also feed the report page.
4. **A third page, `report.html`:** test height setback rules from different
   jurisdictions and propose a different standard for Honolulu. The user
   suspects Honolulu's defaults were borrowed from another city, possibly at
   a very different latitude, and that they don't match what is actually
   needed to achieve the same shadow time or coverage in Honolulu. That page
   will likely need:
   - Other jurisdictions' rules as data (new rule types, with citations).
   - A batch runner over the pure model (Node).
   - Possibly a shadow-duration metric: hours of shade at points on the
     ground, not only average shaded area.
   - A question of the form "what Honolulu rule gives the same shadow
     reduction that rule X gives in its own city?"
5. **Far future: connect to UHERO's feasim model** to show how alternate
   setback rules change building feasibility, beyond land cost per home.

## 14. Sources

- Honolulu LUO §21-3.80-1 and §21-3.90-1 (apartment and apartment mixed-use
  height setbacks, Table 21-3.3 yards):
  https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-19614
- Honolulu LUO Figure 21-3.3:
  https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-19741#JD_FIGURE21-3.3
- Honolulu LUO §21-9.80-5 (Waikīkī apartment precinct) and Figure 21-9.2:
  https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-22132#JD_21-9.80-5
- Honolulu Bill 6 (2026) CD1 (background):
  https://hnldoc.ehawaii.gov/hnldoc/document-download?id=27136
- San Francisco shadow-study window (Planning Code §295 / Prop K):
  https://sfplanning.org/resource/shadow-analysis-procedures-and-scope-requirements
- ASCE 7 vertical geometric irregularity (NCSEA seismic guide):
  https://www.ncsea.com/app/uploads/2024/02/Seismic-Guide.pdf
- NYC sky exposure planes (background): https://zr.planning.nyc.gov/node/18077
- pybdshadow (reference, not a dependency): https://github.com/ni1o1/pybdshadow
- SunCalc: https://github.com/mourner/suncalc
- pvlib: https://pvlib-python.readthedocs.io
