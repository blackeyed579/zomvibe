# ZOMVIBE: SOLAR CONVOY — Master Design, Math & WASM ABI Specification

> **Single Source of Truth** for `@rust-engine`, `@three-visuals`, `@hud-audio`, `@bridge-integrator`, and `@verifier`.
> All simulation math, economy rules, entity stats, map layouts, and Rust ↔ Three.js memory layouts are strictly governed by this document.

---

## 1. Concept & Core Gameplay Loop

**ZOMVIBE: SOLAR CONVOY** is a stylized 3D Tower Defense & Real-Time Energy-Economy Strategy game built with **Rust (WASM)** and **Three.js**. A family drives an **Armored Camper Van** across 10 escalating post-apocalyptic regions (`480 km → 0 km`) toward **The Citadel (The Big City)**.

### Phase Cycle (Per Map)
1. **Day Phase (`45.0 s`, skippable via "Start Dusk"):**
   - Roof **Solar Panels** charge the onboard **Lithium Battery Bank**.
   - Excess wattage powers onboard **ASIC Bitcoin Miners** generating **BTC Credits (`₿`)**.
   - Players spend `₿` to summon **Supply Drones** from the Citadel (delivering Kinetic Ammo, Turret Kits, Battery Cells, or Armor Plates), launch **Recon Micro-Drones** (using Battery) to reveal the upcoming wave, and deploy/upgrade turrets on perimeter hardpoints around the Van.
2. **Night Phase (Wave Survival):**
   - Solar generation drops to `0.0` (unless map has a geothermal tap).
   - Players dynamically balance finite stored **Battery** across **Energy Turrets**, **Floodlights/Radar**, and **ASIC Miners**, while managing **Kinetic Ammo**, **Neon Power Cables**, and **Family Active Abilities**.
3. **Dawn & Migration:**
   - After surviving the map's final night, players pack up to `N` ground turrets into the **Cargo Rack** (auto-salvaging the rest at `65% ₿`), trigger the **3D Road-Trip Transition**, resolve 1 **Roadside Dilemma Card**, and arrive at the next map until defeating the **Map 10 Final Boss** at the Citadel Bridge.

### Loss & Win Conditions
- **Defeat:** Van HP reaches `0`. Players may retry the current map (restoring pre-map convoy snapshot) or restart the campaign.
- **Victory:** Defeat the **Apex Behemoth** on Map 10 and drive through the opening Citadel Blast Gates. Emit `onCampaignComplete(scoreSummary)` to the `zomvibe.com` host shell.

---

## 2. Game-Theory Systems & Exact Mathematical Formulas

All simulation updates run in Rust at a deterministic fixed timestep: `DT = 1.0 / 60.0` (`60 Hz`).

### 2.1 Internal Units
- **Battery Energy:** Stored internally as **Battery Units (`BU`)**. UI displays `kWh = BU / 10.0`.
- **Power Rate:** `BU/s`. UI displays `kW = (BU/s) * 1.0`.
- **Currency:** Integer `u32` **BTC Credits (`₿`)**. Internally accumulated as `f32` fractional satoshis (`btc_frac`), rolling integer increments into `btc: u32`.
- **World Coordinates:** Right-handed Y-up (`X`: West-East `[-36.0, +36.0]`, `Z`: North-South `[-24.0, +24.0]`, `Y`: elevation, ground at `0.0`). Van center defaults to `(0.0, 0.0)`.

### 2.2 Solar Generation & Day/Night Irradiance
During **Day Phase** (`day_t` normalized `0.0..=1.0`):

```text
irradiance(day_t) = sin(PI * day_t).powf(1.35)
P_solar_bu_s      = SOLAR_BASE[panel_tier] * map.solar_mult * weather.solar_mult * irradiance(day_t)
                  + map.geothermal_bonus_bu_s
```

During **Night Phase**:
```text
P_solar_bu_s = map.geothermal_bonus_bu_s   // 0.0 on all maps except Map 5 (+6.0 BU/s)
```

| Upgrade Tier | Solar Panel `SOLAR_BASE` (`BU/s` peak) | Battery `E_MAX` (`BU` / UI `kWh`) | ASIC Rig `RIG_MULT` | Cargo Rack Slots | Upgrade Cost (`₿`) |
|---|---|---|---|---|---|
| **Tier 1 (Start)** | `18.0` | `1200` (`120 kWh`) | `1.00x` | `2` | — |
| **Tier 2** | `26.0` | `1800` (`180 kWh`) | `1.45x` | `3` | `220 ₿` |
| **Tier 3** | `36.0` | `2600` (`260 kWh`) | `2.05x` | `4` | `420 ₿` |
| **Tier 4** | `48.0` | `3600` (`360 kWh`) | `2.80x` | `5` | `720 ₿` |

*(Note: A 45s Day at `1.0x` solar with Tier 1 panels integrates `~486 BU`, rewarding active energy budgeting rather than infinite surplus.)*

### 2.3 3-Bus Power Allocation, ASIC Yield & Brownout Physics (Guns vs. Butter)
Players control:
- `miner_mode`: `0 = Off`, `1 = Eco`, `2 = Full`, `3 = Overclock`
- `light_slider`: `0.50..=1.00` (dims floodlights to save power at the cost of vision radius)
- `defense_priority`: `bool` (when `true`, automatically throttles miners to `Off` if charge falls below `20%`)

#### ASIC Miner Modes (Convex Efficiency Curve)
| Mode | Power Draw Mult (`M_draw`) | Hashrate Mult (`M_hash`) | Efficiency (`Hash / Watt`) | Heat Gen (`H_gen / s`) | Breaker Trip Risk in Brownout |
|---|---|---|---|---|---|
| `0: Off` | `0.00x` | `0.00x` | — | `0.0` | `0%` |
| `1: Eco` | `0.50x` | `0.62x` | **1.24x (Optimal)** | `3.0` | `0%` |
| `2: Full` | `1.00x` | `1.00x` | `1.00x` | `7.5` | `0%` |
| `3: Overclock` | `1.65x` | `1.38x` | `0.84x` | `16.5` | **`25% / sec` hazard** |

#### Per-Tick Power, BTC & Heat Equations
```text
// Power Draws (BU/s)
D_miners   = if miner_offline_timer > 0.0 { 0.0 }
             else { 8.0 * RIG_MULT[rig_tier] * M_draw[miner_mode] }
D_lights   = 0.8 + (active_floodlights as f32 * 1.4 * light_slider)
D_passive  = active_energy_turrets as f32 * 0.35

// Continuous Battery Update (discrete shot costs E_shot subtracted on turret fire)
E_new      = clamp(E_cur + (P_solar_bu_s - D_miners - D_lights - D_passive) * DT, 0.0, E_MAX)
charge_pct = E_new / E_MAX

// Brownout Hysteresis (prevents single-frame flicker)
if !brownout && charge_pct < 0.15 { brownout = true; }
if  brownout && charge_pct >= 0.20 { brownout = false; }

// Brownout Multipliers
energy_fire_mult = if brownout { 0.60 } else { 1.00 }
light_range_mult = if brownout { 0.65 } else { 1.00 } * light_slider
miner_hash_pen   = if brownout { 0.50 } else { 1.00 }

// Breaker Trip Check (Overclock during Brownout)
if brownout && miner_mode == Overclock && miner_offline_timer <= 0.0 {
    p_trip = 1.0 - (-0.25 * DT).exp();
    if rng.next_f32() < p_trip {
        miner_offline_timer = 4.0;   // Miners offline 4s
        energy_turret_stun  = 1.5;   // Power bus surge stalls energy turrets 1.5s
        emit_fx(FX_BREAKER_TRIP, van_pos);
    }
}

// BTC Mining Generation (per second)
btc_rate = if miner_offline_timer > 0.0 { 0.0 }
           else { 3.4 * RIG_MULT[rig_tier] * M_hash[miner_mode] * map.hash_mult * miner_hash_pen * kids_turbo_mult }
btc_frac += btc_rate * DT

// Thermal Signature & Sprinter Aggro
heat = clamp(heat + (H_gen[miner_mode] - 6.0) * DT, 0.0, 100.0)
heat_excess          = max(0.0, (heat - 60.0) / 40.0)  // 0.0..=1.0
sprinter_aggro_mult  = 1.0 + 0.20 * heat_excess        // up to +20%
sprinter_speed_mult  = 1.0 + 0.12 * heat_excess        // up to +12%
```

### 2.4 Dynamic City Drone Market Elasticity & Logistics Risk
Each supply SKU `k in 0..5` tracks a continuous scarcity counter `S[k] >= 0.0`.

```text
distance_surcharge = 1.0 + 0.04 * (9 - map_idx) as f32   // 1.36x on Map 1 -> 1.00x on Map 10
emergency_mult     = if phase == Night { 2.0 } else { 1.0 }
scarcity_mult      = 1.0 + 0.12 * S[k]
effective_price(k) = round(BASE_PRICE[k] * scarcity_mult * distance_surcharge * emergency_mult)

// On purchase of SKU k:
S[k] += 1.0

// At each Dawn (market mean-reversion):
for k in 0..5 {
    S[k] = max(0.0, S[k] * 0.65 - 0.35);
}
```

| SKU ID | Market Item | Base Price (`₿`) | Delivery Payload |
|---|---|---|---|
| `0` | **Ammo Crate** | `45 ₿` | `+180` Kinetic Ammo |
| `1` | **Kinetic Turret Kit** | `75 ₿` | `+1` Build Token (or direct discount `-75 ₿` on next Kinetic build) |
| `2` | **Energy Core Kit** | `85 ₿` | `+1` Build Token for Energy Turret |
| `3` | **Emergency Li-Ion Cell** | `65 ₿` | Instant `+350 BU` (`+35 kWh`) on arrival |
| `4` | **Van Armor Plate** | `80 ₿` | Repairs `+250` Van HP (+`50` Max HP if already full) |

- **Drone Flight Time by Map (`map_idx = 0..9`):**
  `DRONE_ETA_SEC = [42.0, 38.0, 34.0, 30.0, 26.0, 22.0, 18.0, 14.0, 10.0, 8.0]`
- **Interception:** Drones enter from the Citadel bearing (`+X` edge) at altitude `Y = 8.0`, HP `100.0`. Acid Spitters within `18.0 m` target drones over turrets. If shot down, cargo drops directly below as a salvage crate granting `50%` payload once the wave ends (or `0%` if lost off-bridge on Map 10).

### 2.5 Information Asymmetry (Recon Micro-Drone)
- **Cost:** `60 BU` (`6.0 kWh`), usable once per Day Phase.
- **Effect:** Transitions `wave_intel_revealed = true`, unlocking exact lane spawn percentages, special archetype counts (Sappers, Stalkers, Spitters, Brutes), and the night's Weather modifier in the HUD.

### 2.6 Perimeter Topology, Neon Cables & Convoy Salvage
- **Hardpoint Tiers:**
  - `Chassis (0)`: Mounted on Van roof/bumper (`2` slots on Maps 1–3, `3` on Maps 4–7, `4` on Maps 8–10). Zero cable vulnerability. Travels 100% intact between maps.
  - `InnerRing (1)`: `6.5–10.5 m` from Van. Short cable (`80 HP`).
  - `OuterChoke (2)`: `13.0–22.0 m` from Van. Long cable (`80 HP`), high tactical value, vulnerable to **Cable Sappers**.
- **Cable Severing:** When a Cable Sapper drops a cable to `0 HP`, the linked Energy Turret sets `online = false` (or Kinetic Turret suffers `-50%` reload speed from broken ammo feed). Reconnected instantly by Dad's *Surge Repair* or manually for `30 ₿` (`4.0 s` field patch).
- **End-of-Map Cargo Packing:** Chassis turrets stay free. Ground turrets packed up to `cargo_slots` transfer free to the next map's inventory; excess ground turrets auto-salvage for `floor(0.65 * total_btc_invested)`.

---

## 3. Arsenal, Family Crew & Zombie Bestiary

### 3.1 6 Core Turrets & 12 Tier-3 *Kingdom Rush*-Style Evolutions

All turrets upgrade **Tier 1 → Tier 2** (`+35%` DPS, `+10%` range, cost `= 0.85 * base_cost`) → **Tier 3 Branch A or B** (cost `= 1.45 * base_cost`).

#### Kinetic Turrets (Cost `₿` + Consume Ammo; `0 BU` Battery Drain)
| ID | Turret | Build (`₿`) | Range (`m`) | Rate (`/s`) | Dmg | Ammo/Shot | Tier-3 Evolution A | Tier-3 Evolution B |
|---|---|---|---|---|---|---|---|---|
| `0` | **Scrap Gatling** | `90` | `13.0` | `5.0` | `11` | `1` | **Vulcan Shredder:** Spin-up up to `8.5/s` + `45%` armor pierce | **Sky-Sweep Flak:** `18m` AA flak bursts; intercepts Spitter acid & shreds airborne threats |
| `1` | **Barricade Shotgun** | `100` | `6.5` | `0.9` | `42` (cone 55°) | `3` | **Dragon's Breath:** Ignites targets (`18 DPS` for `4s`) | **Concussion Wall:** `0.8s` AoE stun + `350 HP` physical blocker protecting cables |
| `2` | **Pipe Mortar** | `135` | `20.0` (min `5.0`) | `0.4` | `78` (`3.8m` AoE) | `6` | **Cluster Howitzer:** Splits into `4` mini-shells (`32 dmg` each) | **Cryo-Gel Lobber:** Leaves `4.5s` puddle applying `45%` slow |

#### Energy Turrets (Cost `₿` + Consume Battery `BU` per Shot; `0` Ammo)
| ID | Turret | Build (`₿`) | Range (`m`) | Rate (`/s`) | Dmg | Cost/Shot (`BU`) | Tier-3 Evolution A | Tier-3 Evolution B |
|---|---|---|---|---|---|---|---|---|
| `3` | **Tesla Arc Pylon** | `115` | `10.5` | `0.85` | `38` (3-chain) | `4.5` | **Storm Spire:** `6`-target chain + `0.45s` micro-stun | **EMP Disruptor:** Strips `60%` armor for `5s` & interrupts Spitters/Boss casts |
| `4` | **Solar Focus Laser** | `140` | `14.5` | Beam (continuous) | `28 → 120/s` ramp | `7.0 / s` | **Thermal Melt Beam:** Ramp caps at `240 DPS` vs. Brutes/Boss | **Prism Splitter:** Locks onto `3` targets simultaneously (`65%` DPS each) |
| `5` | **Floodlight Sentry** | `80` | `15.0` cone | Aura | Reveals Stalkers | `1.4 / s` (bus) | **UV Sterilizer:** Marks lit zombies for `+30%` damage taken from all sources | **Capacitor Relay:** Grants `+25%` fire rate & `-20%` shot BU cost to turrets within `7.0m` |

### 3.2 Family Active Abilities (Hotkeys `Q`, `W`, `E`)
| Key | Member | Ability | Cooldown | Effect |
|---|---|---|---|---|
| `Q` | **Dad** | *Surge Repair* | `35 s` | Restores `25%` HP to Van & all turrets in `12m` radius; instantly reconnects all severed cables in radius. |
| `W` | **Mom** | *Drone Strafe Run* | `40 s` | Player drags/clicks a `16m` vector line; gun-drone sweeps it dealing `140` kinetic DPS (`3.0m` width) + high crit vs. Spitters. |
| `E` | **Kids** | *Decoy Horn + Turbo* | `45 s` | Drops a `5.0s` sonic lure at target point pulling non-boss zombies within `14m`, while boosting ASIC BTC output `1.75x` for `8.0s` (zero extra heat). |

### 3.3 8 Zombie Archetypes
| ID | Archetype | Base HP | Speed (`m/s`) | Armor (Kin / Eng) | Van Dmg | Bounty (`₿`) | Special Behavior |
|---|---|---|---|---|---|---|---|
| `0` | **Shambler** | `65` | `1.9` | `0% / 0%` | `12` | `6` | Standard swarm fodder; clusters in lanes. |
| `1` | **Sprinter** | `48` | `4.1` | `0% / 0%` | `10` | `9` | Drawn to high ASIC heat (`>60`); gains up to `+12%` speed & `+20%` aggro. |
| `2` | **Armored Brute** | `420` | `1.15` | `60% / 10%` | `45` | `28` | Shrugs off kinetic rounds; melts under Solar Laser, UV, and EMP. |
| `3` | **Acid Spitter** | `95` | `1.8` | `0% / 15%` | `18` | `16` | Halts at `14–18m` to spit corrosive globs at Outer Turrets & incoming Supply Drones. |
| `4` | **Cable Sapper** | `70` | `3.2` | `10% / 0%` | `8` | `18` | Ignores van initially; paths straight to nearest exposed Neon Power Cable (`25 DPS` to cable). |
| `5` | **Night Stalker** | `110` | `2.8` | `15% / 0%` | `24` | `22` | Untargetable (`stealthed = true`) outside Floodlight/UV cones or `3.5m` of Van headlights. |
| `6` | **Voltaic Bloater** | `260` | `1.4` | `15% / 40%` | `35` | `24` | On death: `5.5m` EMP burst draining `45 BU` from battery & stalling nearby Energy Turrets `2.5s`. |
| `7` | **Howler Matriarch** | `340` | `1.6` | `20% / 20%` | `25` | `38` | Aura (`9m`): `+30%` horde speed; summons `3` Shamblers every `10s` until killed. |

*(Scaling per map: `hp_scaled = base_hp * (1.0 + 0.14 * map_idx)`.)*

---

## 4. Campaign Blueprint: 10 Maps & 10 Distinct Scenarios

All coordinates use Van at `(0, 0)` unless specified.

| # | Map Name | Odometer | Biome & Palette (Ground / Accent / Neon) | Solar / Hash Mult | Drone ETA | Nights | Hardpoints (Ch / In / Out) | Lane Geometry & Scenario Modifier |
|---|---|---|---|---|---|---|---|---|
| **1** | **Suburban Cul-de-Sac** | `480 km` | Warm asphalt `#3a3d45`, dry lawns `#6e7348`, amber lamps `#ffae42` | `1.20x` / `1.00x` | `42 s` | `2` | `2 / 4 / 4` | **2 wide avenues** from West `(-36, -6)` & North `(-6, -24)`. *Bootcamp:* Clean sightlines, introduces Solar/Miner/Turret triangle. Shamblers + Sprinters (Night 2). |
| **2** | **Dustbowl Solar Flats** | `430 km` | Red ochre `#9e4f34`, rusted panels `#4d5a68`, cyan glow `#00f0ff` | `1.50x` / `1.00x` | `38 s` | `3` | `2 / 4 / 5` | **3 desert tracks** (W, NW, SW). *High Noon / Dust Storm:* Huge Day solar yield, but periodic Night Dust Storms cut Floodlight range `-30%`. Heavy Sprinter packs. |
| **3** | **Pine Ridge Tunnel** | `375 km` | Slate rock `#343b42`, alpine pine `#234734`, road flare `#ff3b30` | `0.95x` / `1.00x` | `34 s` | `3` | `2 / 3 / 6` | **1 narrow main tunnel** `(-36, 0)` + **1 flanking ridge trail** `(-18, -24)` overlooking cables. *Choke-Point Siege:* Elevated Outer hardpoints (+15% range); debuts Armored Brutes & Cable Sappers. |
| **4** | **Foggy Marsh Causeway** | `320 km` | Dark peat `#212c26`, swamp water `#163832`, bio-green `#39ff14` | `0.90x` / `1.00x` | `30 s` | `3` | `3 / 4 / 5` | **2 raised boardwalk causeways** (W & S) + amphibious shallow flanks. *Zero Visibility:* Persistent mist cuts unlit targeting range `-45%`. Debuts Night Stalkers; Floodlights & Recon mandatory. |
| **5** | **Abandoned Mining Quarry** | `265 km` | Terraced basalt `#2b2b30`, rust beams `#7a4429`, magma orange `#ff6b00` | `0.85x` / `1.40x` | `26 s` | `4` | `3 / 5 / 6` | **3 terraced spiral ramps** (NW, SW, NE) descending toward pit center. *Hashrate Bonanza:* Geothermal tap gives `+6.0 BU/s` steady + `1.40x` BTC rate, but quarry echo spawns 25% denser multi-angle hordes. |
| **6** | **Overcast Highway Interchange** | `210 km` | Wet concrete `#464b52`, wrecked steel `#5c544e`, electric blue `#2de2e6` | `0.55x` / `1.00x` | `22 s` | `4` | `3 / 5 / 6` | **3 cloverleaf on-ramps** converging on central deck. *Cloud Cover Crisis:* Heavy overcast slashes Solar to `0.55x`—forces lean energy reserves, Kinetic Ammo supply chains, and careful Market timing. |
| **7** | **Rail Yard Blackout** | `155 km` | Gravel `#363338`, boxcar rust `#6e322a`, arc violet `#b44cff` | `0.85x` / `1.00x` | `18 s` | `4` | `3 / 4 / 7` | **4 parallel rail corridors** divided by freight cars (blocking LoS for lasers, not mortars). *EMP Storm:* Lightning strikes a random unshielded Outer hardpoint every `22s` (stalling 4s unless covered by Capacitor Relay). Debuts Voltaic Bloaters. |
| **8** | **Neon Oil Refinery** | `105 km` | Steel grating `#252b33`, pipes `#c75b12`, hazard neon `#ff9f1c` | `1.00x` / `1.10x` | `14 s` | `4` | `4 / 5 / 6` | **3 industrial catwalks** lined with `6` clickable/shootable **Fuel Barrels** (`280 AoE dmg`, `5.5m` blast, 1-use per night). *Airspace Siege:* Heavy Acid Spitter squads actively hunt incoming City Drones—Sky-Sweep Flak shines. |
| **9** | **Quarantine Wall Outskirts** | `45 km` | Concrete bastion `#4c5259`, razorwire `#2a2d33`, Citadel cyan `#00e5ff` | `1.05x` / `1.00x` | `10 s` | `5` | `4 / 6 / 6` | **360° dual-front highway plaza** with the glowing Citadel skyline visible to the East. *Rush Hour:* Cheap, rapid 10s drones, but relentless waves led by **Howler Matriarchs** from all 4 cardinal directions. |
| **10** | **Citadel Suspension Bridge** | `5 km → 0 km` | Steel deck `#2d343d`, suspension cables `#4a5568`, hyper-neon `#00f5ff` & `#ff2a6d` | `1.10x` / `1.00x` | `8 s` | `3 + Boss` | `4 / 6 / 8` | **Long linear suspension bridge** (`X: -36` approach → Van at `(+14, 0)` → Citadel Blast Gates at `(+32, 0)`). Dual outer pedestrian catwalks (Sapper lanes) + wide center highway. Survive 3 vanguard waves, then face the **Apex Behemoth**. |

---

## 5. Inter-Map Road-Trip Animation & 9 Roadside Dilemmas

### 5.1 3D Cinematic Sequence (`5.5 s`, skippable with `Space` / Click)
1. **Pack-Up (`0.0s – 1.2s`):** Ground turrets retract into floating light-crates and fly into the Van roof rack; solar panels fold flat with hydraulic sound; headlights sweep on.
2. **Diorama Highway Drive (`1.2s – 4.3s`):** Camera glides to a low 3/4 tracking shot on a stylized 3D diorama highway ribbon transitioning from Biome `N` props to Biome `N+1` props, with the glowing **Citadel Skyline** growing larger on the eastern horizon. Van follows a Catmull-Rom spline with suspension spring physics, tire dust particles, and live HUD odometer ticking down.
3. **Roadside Dilemma Pause (`4.3s`):** Camera slows at a roadside landmark; **Roadside Dilemma Modal** presents 3 choices.
4. **Arrival & Unfold (`4.3s – 5.5s`):** Van parks on Map `N+1`'s central pad, stabilizers drop, solar panels unfold toward the morning sun, and camera eases into tactical isometric pitch (`42°`).

### 5.2 All 9 Roadside Dilemma Cards

| Transition | Landmark Event | Option A (High Risk / Reward) | Option B (Balanced Resource) | Option C (Safe Sustain) |
|---|---|---|---|---|
| **1 → 2** | *Stranded EV Convoy* | **Siphon High-Volt Pack:** `+200 BU` max battery permanently; Night 1 spawns `+6` extra Sprinters. | **Strip Copper Wiring:** `+140 ₿` instant. | **Keep Moving:** Full Van repair + `+90` Ammo. |
| **2 → 3** | *Overturned Police Cruiser* | **Crack Armory Safe:** `+320` Ammo & `+1` free Kinetic Kit; start Map 3 at `50%` Battery. | **Grab Tactical Vest:** `+100` Max Van HP. | **Quick Scavenge:** `+120` Ammo + `+60 ₿`. |
| **3 → 4** | *Abandoned Radio Tower* | **Download Citadel Intel:** Free Recon on ALL nights of Map 4; `-80 ₿`. | **Salvage Floodlight Array:** `+1` Free Floodlight Sentry in cargo. | **Rest & Recharge:** Start Map 4 at `100%` Battery. |
| **4 → 5** | *Flooded Server Bunker* | **Salvage ASIC Blades:** `+15%` permanent BTC mining rate; permanent `+10` base heat floor. | **Extract Cooling Gel:** Heat cools `30%` faster on Map 5. | **Sell Scrap Boards:** `+180 ₿` instant. |
| **5 → 6** | *Collapsed Solar Depot* | **Overload Super-Capacitor:** Start Map 6 with `150%` overcharged Battery; `-15%` Van HP from spark. | **Bolt Portable Panel:** Map 6 Solar mult boosted `0.55x → 0.72x`. | **Collect Spare Cells:** `+2` Emergency Li-Ion Cells in stock. |
| **6 → 7** | *Derailed Military Flatbed* | **Load Prototype EMP Shell:** Reset all Family cooldowns + `+25%` Energy damage on Map 7; Market scarcity `+1.0` across all SKUs. | **Haul Armor Plating:** `+150` Max Van HP & full repair. | **Take Ammo Pallets:** `+300` Ammo. |
| **7 → 8** | *Smoldering Tanker Truck* | **Rig Fuel Siphons:** All Refinery barrels deal `2x` blast radius; `+1` extra Spitter per wave. | **Salvage High-Octane:** Mom's Strafe Run cooldown `-25%` on Map 8. | **Bypass Quietly:** `+160 ₿` & full Battery. |
| **8 → 9** | *Citadel Forward Checkpoint* | **Buy Black-Market Overdrive:** All Tier-3 upgrades cost `-20% ₿` on Map 9; Van starts at `75%` HP. | **Link Drone Relay:** Drone flight time cut to `6s` on Map 9. | **Field Maintenance:** Full Van repair + `+220` Ammo. |
| **9 → 10** | *Bridge Toll Plaza* | **Commit Everything:** Convert `50%` current `₿` into `+35%` Battery Capacity & `+400` Ammo for Final Boss. | **Fortify Chassis:** Free upgrade to `4` Chassis Slots (or `+250 ₿` if maxed). | **Full Prep:** `100%` Van HP, `100%` Battery, `+180` Ammo. |

---

## 6. Map 10 Final Boss: "APEX BEHEMOTH — THE BRIDGEBREAKER"

- **Stats:** `12,000 HP`, Base Speed `0.75 m/s`, spawns at `(-36, 0)` marching down the suspension bridge toward the Van at `(+14, 0)`.
- **Phase 1 (`100% → 65% HP`) — *Armored Juggernaut*:**
  - `70%` Kinetic Resistance until hit by Solar Laser (`>3s` ramp), UV Sterilizer, or EMP Disruptor (which cracks plating down to `25%` for `8s`).
  - Every `12s`, hurls `2` Bone Pods onto outer pedestrian catwalks, each hatching `2` Cable Sappers.
- **Phase 2 (`65% → 30% HP`) — *Blackout Roar*:**
  - Transition triggers a bridge-wide **EMP Roar**: drains `40%` of current Battery and disables Energy Turrets for `5.0s` (testing Kinetic reserves).
  - Spawns `3` Acid Spitter escorts every `15s`. Simultaneously, the Citadel dispatches **Free Support Drones** every `18s` carrying `+150` Ammo & `+200 BU`—players must protect them from Spitters.
- **Phase 3 (`30% → 0% HP`) — *Citadel Finale*:**
  - Armor shatters (`0%` resist); glowing crimson dorsal vents expose `2.0x` crit multiplier. Move speed increases to `1.15 m/s`.
  - Background **Citadel Blast Gates** begin opening with sweeping volumetric cyan searchlights.
  - On `HP == 0`: Slow-motion collapse animation (`1.5s`), shockwave FX, Van accelerates across the bridge through the neon Citadel Gates → **Campaign Victory Scorecard** (Efficiency Grade `S/A/B/C`, Total `₿` Mined, Total `kWh` Harvested, Zero-Brownout Bonus, Drones Saved).

---

## 7. Rust ↔ Three.js Zero-Copy WASM Shared Memory ABI

### 7.1 Zero-Allocation Guarantee & Memory Growth Rule
- `SimWorld` allocates all entity arrays **once** at construction with fixed capacities (`MAX_*` constants below). `tick()` performs **zero heap allocations**.
- **CRITICAL JS RULE:** Whenever WASM linear memory grows, existing JS `TypedArray` views detach. `WasmBridge` MUST verify `if (this.zombieTransforms.buffer !== this.wasmMemory.buffer) this.rebindViews();` before reading each frame.

### 7.2 Pool Capacities & Exact Buffer Layouts

All buffers are exposed via `#[wasm_bindgen]` methods returning `*const f32` / `*const u32` pointers and active counts.

```rust
pub const MAX_ZOMBIES: usize     = 512;
pub const MAX_TURRETS: usize     = 32;
pub const MAX_PROJECTILES: usize = 512;
pub const MAX_DRONES: usize      = 16;
pub const MAX_CABLES: usize      = 32;
pub const MAX_FX_EVENTS: usize   = 128;
pub const HUD_SNAPSHOT_LEN: usize = 64;
```

#### 1. Zombies (`active_zombie_count() -> u32`)
- **`zombie_transforms_ptr() -> *const f32`** (stride `8 f32` = `32 bytes` per active zombie):
  - `[0] x`, `[1] y`, `[2] z`, `[3] yaw_rad`, `[4] scale`, `[5] hp_ratio (0..1)`, `[6] walk_phase_rad`, `[7] hit_flash (0..1)`
- **`zombie_meta_ptr() -> *const u32`** (stride `2 u32` = `8 bytes` per active zombie):
  - `[0]` packed: `bits 0..15 = entity_id`, `bits 16..23 = archetype_id (0..7, 8 = Boss)`, `bits 24..31 = boss_phase (0..3)`
  - `[1]` status bitmask: `1<<0 Stunned`, `1<<1 Slowed`, `1<<2 Burning`, `1<<3 UV_Marked`, `1<<4 Stealthed`, `1<<5 ArmorCracked`, `1<<6 HowlerBuffed`

#### 2. Turrets (`active_turret_count() -> u32`)
- **`turret_transforms_ptr() -> *const f32`** (stride `8 f32`):
  - `[0] x`, `[1] y`, `[2] z`, `[3] yaw_rad`, `[4] pitch_rad`, `[5] recoil (0..1)`, `[6] range_m`, `[7] energy_or_heat_ratio (0..1)`
- **`turret_meta_ptr() -> *const u32`** (stride `2 u32`):
  - `[0]` packed: `bits 0..7 = hardpoint_id`, `bits 8..15 = turret_kind (0..5)`, `bits 16..19 = tier (1..3)`, `bits 20..23 = branch (0=None, 1=A, 2=B)`
  - `[1]` status bitmask: `1<<0 Online`, `1<<1 Firing`, `1<<2 Brownout`, `1<<3 CableSevered`, `1<<4 EmpStalled`, `1<<5 RelayBuffed`

#### 3. Projectiles (`active_projectile_count() -> u32`)
- **`projectile_transforms_ptr() -> *const f32`** (stride `8 f32`):
  - `[0] x`, `[1] y`, `[2] z`, `[3] vx`, `[4] vy`, `[5] vz`, `[6] kind_id_f32 (0=Bullet, 1=Flak, 2=Shell, 3=Cryo, 4=Acid, 5=BonePod, 6=Strafe)`, `[7] life_ratio (0..1)`

#### 4. Drones (`active_drone_count() -> u32`)
- **`drone_transforms_ptr() -> *const f32`** (stride `8 f32`):
  - `[0] x`, `[1] y`, `[2] z`, `[3] yaw_rad`, `[4] rotor_phase`, `[5] hp_ratio`, `[6] drone_kind (0=Supply, 1=Recon, 2=MomStrafe, 3=CitadelSupport)`, `[7] sku_id_f32`

#### 5. Neon Power Cables (`active_cable_count() -> u32`)
- **`cable_segments_ptr() -> *const f32`** (stride `8 f32`):
  - `[0] start_x`, `[1] start_z`, `[2] end_x`, `[3] end_z`, `[4] load_ratio (0..1)`, `[5] hp_ratio (0..1)`, `[6] state (0=Healthy, 1=Strained, 2=Severed, 3=EmpArc)`, `[7] pulse_phase`

#### 6. Ephemeral Visual & Audio FX Ring (`fx_event_count() -> u32`, cleared by `clear_fx_events()`)
- **`fx_events_ptr() -> *const f32`** (stride `8 f32`):
  - `[0] fx_type`: `1=Muzzle`, `2=Explosion`, `3=TeslaArc`, `4=LaserBeam`, `5=HitPopup`, `6=BtcPopup`, `7=CableSpark`, `8=BreakerTrip`, `9=EmpRoar`, `10=DroneDrop`, `11=BarrelBlast`, `12=ZombieDeath`
  - `[1] x`, `[2] y`, `[3] z`, `[4] aux_x_or_value`, `[5] aux_y_or_radius`, `[6] aux_z`, `[7] color_or_subtype`

#### 7. HUD Snapshot (`hud_snapshot_ptr() -> *const f32`, fixed length `64`)
| Index | Field | Index | Field |
|---|---|---|---|
| `0` | `game_state` (`0=Title,1=Day,2=Night,3=PackUp,4=RoadTrip,5=Dilemma,6=Victory,7=Defeat`) | `16` | `wave_index` (1-based) |
| `1` | `phase_clock_norm` (`0..1` Day sun progress or Night progress) | `17` | `wave_total` |
| `2` | `battery_bu` | `18` | `zombies_remaining` |
| `3` | `battery_max_bu` | `19` | `boss_hp_ratio` (`-1.0` if inactive) |
| `4` | `solar_kw` | `20` | `boss_phase` (`0..3`) |
| `5` | `drain_kw` | `21` | `ability_cd_dad` (`s`) |
| `6` | `btc_balance` | `22` | `ability_cd_mom` (`s`) |
| `7` | `btc_per_sec` | `23` | `ability_cd_kids` (`s`) |
| `8` | `kinetic_ammo` | `24` | `odometer_km` |
| `9` | `van_hp` | `25` | `recon_revealed` (`0/1`) |
| `10` | `van_max_hp` | `26` | `miner_mode` (`0..3`) |
| `11` | `miner_heat` (`0..100`) | `27` | `light_slider` (`0.5..1.0`) |
| `12` | `brownout_active` (`0/1`) | `28..32` | `market_price_sku[0..5]` (live effective `₿`) |
| `13` | `miner_offline_sec` | `33..37` | `market_scarcity_sku[0..5]` |
| `14` | `map_index` (`0..9`) | `38` | `drone_eta_sec` |
| `15` | `weather_id` (`0=Clear,1=Dust,2=Fog,3=Overcast,4=EMP`) | `39..42` | `upgrade_tiers` (`solar, battery, rig, cargo`) |

### 7.3 Discrete JS → Rust Command Interface
```ts
export interface SimCommands {
  tick(dtSeconds: number): void;
  startCampaign(): void;
  retryCurrentMap(): void;
  cmdPlaceTurret(hardpointId: number, turretKind: number): number;     // returns 0=OK or error code
  cmdUpgradeTurret(hardpointId: number, branch: number): number;       // branch: 0=T2, 1=T3A, 2=T3B
  cmdSellTurret(hardpointId: number): number;
  cmdRepairCable(hardpointId: number): number;
  cmdUpgradeVanSystem(systemId: number): number;                       // 0=Solar,1=Battery,2=Rig,3=Cargo
  cmdSetPowerBus(minerMode: number, lightSlider: number, defPriority: boolean): void;
  cmdOrderDrone(skuId: number): number;
  cmdLaunchRecon(): number;
  cmdTriggerAbility(abilityId: number, x0: number, z0: number, x1: number, z1: number): number;
  cmdDetonateBarrel(barrelId: number): number;
  cmdStartNightEarly(): void;
  cmdTogglePackTurret(hardpointId: number): void;
  cmdConfirmMigration(): void;
  cmdPickRoadsideDilemma(choiceIdx: number): void;
  getMapStaticLayoutJson(): string;      // Called ONCE on map load (hardpoints, lanes, barrels, props)
  getWaveIntelJson(): string;            // Called ONCE on wave change / recon reveal
  getScoreSummaryJson(): string;         // Called ONCE on Victory/Defeat for zomvibe.com host hooks
}
```

---

## 8. Visual Art Direction & Procedural Audio

### 8.1 Stylized 3D Neon Diorama (Three.js)
- **Readability First (*Kingdom Rush* Standard):** Chunky silhouette proportions, bold value contrast between terrain and units, crisp top-down/isometric legibility (`42°` pitch, pan/zoom clamped to map bounds).
- **Procedural Assets (Zero External URL Dependencies):**
  - **Armored Camper Van:** Welded bullbar, roof-mounted articulated blue/gold solar array (smoothly folds flat during Road-Trip and tracks sun angle during Day), side-mounted ASIC rack with pulsing LED strips reflecting live `miner_mode` and `heat`, twin volumetric headlight cones.
  - **Turrets:** Distinct base silhouette per type + clear visual tier upgrades (extra barrels, glowing coils, UV lenses, shield plates).
  - **Neon Power Cables:** Catmull-Rom tube/ribbon geometry linking Van to each active perimeter turret with animated scrolling shader pulses: Cyan (`#00f0ff`) = Healthy, Amber (`#ffaa00`) = High Load/Brownout, Flickering Red + Sparks = Severed.
- **Lighting & Selective Bloom:**
  - Dynamic directional sun sweeping East→West across Day, shifting color temperature (`#fff4d6` noon → `#ff7b3b` sunset → `#1a2847` moonlit midnight).
  - `UnrealBloomPass` restricted strictly to emissive layers (`strength: 0.65, radius: 0.35, threshold: 0.85`) so neon cables, lasers, floodlight bulbs, and miner LEDs pop without blurring terrain or zombies.
- **Instancing & Juice:**
  - `InstancedMesh` pools for all zombies (per archetype), projectiles, shell casings, and blood/spark particles.
  - Squash-and-stretch turret recoil, 120ms white hit-flash on zombies, crisp floating damage & `+₿` numbers, micro camera shake on Mortar hits / Barrel blasts / Boss EMP Roar.

### 8.2 Procedural Web Audio (`web/src/audio/`)
- Synthesized via Web Audio API (`AudioContext` unlocked on first click):
  - **SFX:** Punchy filtered noise + pitch-envelope Gatling pops, deep sub-bass Mortar thumps, FM-synthesized Tesla crackles, harmonic Solar Laser hum, metallic cable-snap sparks, celebratory high-tech `+₿` satoshi chime, and low ominous Brownout power-down hum.
  - **Adaptive Soundtrack:** Calm acoustic-synth arpeggio during Day Prep that crossfades into a driving, tense dark-synthwave bassline during Night Combat (accelerating slightly during Map 10 Boss Phase 3).

---

## 9. Verification & Balance Acceptance Criteria (`@verifier`)

1. **Performance:** Locked `60 FPS` with `300` active zombies and `150` projectiles in Chromium via `/browser` audit; zero WebGL errors; zero per-frame heap allocations in Rust `tick()`.
2. **Game-Theory Equilibrium (100-Run Headless Rust Monte Carlo Test):**
   - Pure-Kinetic strategy fails on Map 3/6/10 due to Brute armor & Market scarcity spikes (`>2.0x`).
   - Pure-Energy strategy triggers fatal Brownouts on Map 6 (Overcast) and Map 10 Boss Phase 2 (EMP Roar).
   - Hybrid Kinetic + Energy + Eco/Full mining clears Maps 1–10 with `65%–85%` survival margin under competent play.
3. **End-to-End Playability:** Verified screenshots via `/browser` covering Title → Map 1 Day Prep → Drone Arrival → Night Combat + Brownout → Inter-Map Road-Trip + Dilemma → Map 10 Boss Phase 2 EMP Roar → Citadel Gate Victory.
