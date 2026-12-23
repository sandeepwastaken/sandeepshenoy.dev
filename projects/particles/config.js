/**
 * Central tuning constants. Nothing in the simulation should contain magic
 * numbers: every knob lives here (or in Simulation.settings, for the subset the
 * UI can change at runtime).
 */
export const CONFIG = {
  // --- World -------------------------------------------------------------
  // The world is a torus: leaving one edge re-enters the opposite one, so the
  // map has no boundary and the renderer tiles it forever in every direction.
  // Sized against the equilibrium population set by the food economy below, so
  // that roughly half the world is empty space at any moment: too sparse and
  // colonies never meet, too dense and everything jams into uniform grain.
  // Everything below is tuned for a world this wide. A larger one is the same
  // world with more of it: food, founders and hotspots grow with its area.
  baseWorldSize: 1600,
  worldSize: 1600,
  get worldScale() { return (this.worldSize / this.baseWorldSize) ** 2; },

  // All six colors start independently and uniformly scattered.
  founders: [
    // Cores see less far than membranes, so a nucleus cannot feel the next
    // cell's nucleus through two membranes and the cells stop fusing.
    { hue: 40, count: 350, reach: 0.7 },
    { hue: 345, count: 350, reach: 0.72 },
    { hue: 174, count: 920, reach: 1 },
    { hue: 205, count: 920, reach: 0.98 },
    { hue: 268, count: 920, reach: 0.93 },
    { hue: 104, count: 920, reach: 0.96 }
  ],
  get initialSpeciesCount() { return this.founders.length; },
  initialSaturation: 81,
  initialLightness: 65,
  initialEnergy: 130,
  selfAffinityMin: -1,
  selfAffinityMax: 1,
  reachMin: 0.7,
  reachMax: 1,

  // Contact, signed radial affinity, and local density feedback.
  interactionRadius: 94,
  contactRadius: 9,
  coreRepulsion: 4200,
  forceScale: 1100,
  maxForce: 9000,
  maxVelocity: 300,
  densityResponse: 1,
  frictionHalfLife: 0.05,
  /**
   * Random jitter, in the same units as the forces above. This is not
   * decoration: an overdamped world with no agitation slides into a force
   * balance and stops dead — a frozen foam that technically has structure but
   * never changes. The noise is the world's temperature, and it is what keeps
   * membranes rippling and clusters trading members forever.
   */
  noise: 170,

  /**
   * --- Energy: a closed food economy -------------------------------------
   *
   * The old model gave every particle a fixed ambient income, which is a
   * knife-edge: if income slightly exceeds upkeep the population grows without
   * bound, and if it is slightly short everything starves at once. Both
   * failure modes were reachable by nudging one slider.
   *
   * Instead the world has a single food stock that refills at a fixed rate.
   * Particles bid for it; when demand exceeds supply everyone gets a
   * proportional share. That makes the population self-regulating by
   * construction:
   *
   *   equilibrium population  ~=  foodRegenPerSecond / upkeep per particle
   *
   * More particles simply means a thinner slice each, so the population cannot
   * explode; and when it dips, the survivors immediately get richer, so it
   * cannot die out either.
   *
   * The regeneration rate therefore sets the equilibrium population, and with
   * it the world's density — which turns out to be the main thing standing
   * between "interesting" and "flat". A crowded world has nowhere to put a
   * void, so clusters cannot have edges and everything smears into uniform
   * grain; an empty one leaves isolated bundles that never meet. Roughly half
   * the space empty at any moment is the band worth staying in.
   */
  foodRegenPerSecond: 23700,
  // A small buffer so a brief lull banks food instead of wasting it. Kept to
  // well under a second of regeneration: a larger larder is a loaded spring,
  // and releasing it all at once is exactly how a boom-bust cycle starts.
  foodStockMax: 16000,
  // What one particle tries to absorb per second when food is unlimited.
  // Must exceed upkeep, otherwise nothing can ever save up enough to breed.
  metabolicDemand: 10,

  /**
   * Rare-species advantage (negative frequency dependence).
   *
   * A newly mutated species starts as a handful of individuals against
   * thousands, so without help it is always outcompeted — which is why
   * mutations never used to establish. Real ecosystems solve this the same way
   * this world does: a rare type is exploiting a niche nobody else is using,
   * so it feeds far more efficiently per capita than the dominant type.
   *
   *   advantage(n) = 1 + strength * scale / (scale + n)
   *
   * The bonus is halved once a species reaches `scale` members, and is
   * negligible for a dominant one. This single term is what keeps diversity
   * alive and stops any lineage from permanently owning the world.
   */
  rareAdvantageStrength: 1.2,
  rareAdvantageScale: 220,
  /**
   * The bonus is strongest while a lineage is new and decays towards
   * `rareAdvantageFloor` with this half-life. A brand new species gets a real
   * trial; an old one that stayed rare has demonstrably failed to find a niche
   * and loses its protection, which is what keeps species turning over instead
   * of every mutation accumulating forever.
   */
  noveltyHalfLifeSeconds: 90,
  rareAdvantageFloor: 0.3,

  crowdingPenalty: 0.07,
  comfortableNeighbors: 12,
  kinCompetition: 0.10,
  nicheOverlap: 0.25,
  motionCost: 0.004,
  baseEnergyDrain: 5,
  energyGain: 1,
  energyLoss: 1,
  maxEnergy: 400,

  // --- Life cycle --------------------------------------------------------
  birthThreshold: 150,
  birthCostRatio: 0.5,
  baseFertility: 0.1,
  surplusFertility: 0.35,
  maxAgeSeconds: 150,
  ageVariance: 0.3,
  /**
   * How hard a famine suppresses breeding: fertility is multiplied by
   * `foodShare ^ scarcityFertilityPower`.
   *
   * This is the single most important stability term in the world. Without it
   * the population is regulated purely by *death*: it overshoots the food
   * supply, and because reproduction leaves everybody sitting in the same
   * narrow energy band, the whole world then starves within a few seconds of
   * itself and the map goes empty. With it, the world stops making babies
   * before it runs out of food, and the population lands softly instead of
   * oscillating between explosion and total extinction.
   */
  scarcityFertilityPower: 2,
  /**
   * Newborns cannot breed until this old. This bounds the maximum rate at
   * which the population can double no matter how the sliders are set, which
   * is what stops "boost births a bit" from turning into an explosion — and it
   * ends the birth/death treadmill where particles split, halve their energy,
   * climb back and split again several times a second.
   */
  maturityAgeSeconds: 6,

  // Small diffusion steps let lineages diverge without overwhelming
  // the weaker attractions involved in the outer shell.
  traitDriftRate: 0.0012,
  /**
   * Reach drifts too, but at a fraction of the rate: it is the one trait that
   * changes the *scale* a lineage builds at, and a body plan that rescales as
   * fast as its affinities change never gets to be a body plan.
   */
  reachDriftRate: 0.004,
  /** Colour follows character, but far more slowly, so species stay findable. */
  hueDriftRate: 0.35,
  /** Drift is applied on the statistics tick rather than every frame. */
  driftIntervalSeconds: 0.45,

  // --- Mutation ----------------------------------------------------------
  mutationRate: 0.0006,
  largeMutationChance: 0.08,
  smallMutationSpread: 0.16,
  largeMutationSpread: 0.45,
  hueDriftSmall: 13,
  hueDriftLarge: 42,
  /**
   * A new species is founded by a burst of siblings rather than a single
   * individual. One particle in a world of thousands is statistically dead on
   * arrival no matter how good its genes; a founding colony is small enough to
   * still be a gamble, but large enough that a genuinely good mutation gets to
   * show what it can do. This is punctuated equilibrium, on purpose.
   */
  founderColonySize: 26,
  founderColonyRadius: 34,
  /**
   * Speciation is rolled per birth, so a world with a high birth rate would
   * otherwise found dozens of species a second and bury the matrix. A minimum
   * spacing in world time turns the mutation slider into "how often novelty
   * appears" rather than "how fast the species list explodes".
   */
  minSpeciationIntervalSeconds: 2.5,

  /**
   * --- Player tools ------------------------------------------------------
   *
   * The cursor is a force in the world, not a camera accessory. Structures here
   * are fragile in the way weather is fragile, and being able to shove one out
   * of the path of an oncoming colony — or stir a stalled region until
   * something new nucleates — is the difference between watching a simulation
   * and playing with one.
   */
  brushRadius: 150,
  brushStrength: 2600,
  brushRadiusMin: 40,
  brushRadiusMax: 520,
  /** A Feed brush drop, as a multiplier on ground richness, and how fast it fades. */
  brushFeedRichness: 2.6,
  brushFeedHalfLife: 9,
  brushFeedMax: 12,

  // --- Environmental pressure -------------------------------------------
  // Slow drifts that stop the ecosystem from ever settling permanently.
  climatePeriodSeconds: 110,
  climateAmplitude: 0.18,
  windStrength: 1.6,
  resourceHotspots: 5,
  hotspotDriftSpeed: 0.014,
  // How much richer a hotspot is than open ground, as a multiplier on demand.
  hotspotRichness: 1.1,

  /**
   * Hard ceiling on the population, as a backstop only.
   *
   * The equilibrium the food economy settles at is roughly
   * `foodRegenPerSecond / upkeep`, and the Food Supply and Metabolism sliders
   * scale exactly those two terms — so the widest slider combination sets the
   * largest world the user can ask for. Their ranges are deliberately narrow
   * enough (see index.html) that the product stays a little over twice the
   * default population, which is what keeps the step inside a frame budget.
   * Dense worlds cost far more per particle than sparse ones, because a
   * particle packed against its neighbours interacts with about a hundred of
   * them rather than a handful, so this ceiling is about frame time and not
   * about memory.
   */
  maxParticles: 160000,
  // If the world ever does empty completely, it is reseeded from the fossil
  // record — but never more than once per this many seconds, so a dying world
  // cannot strobe.
  reseedCooldownSeconds: 10,

  // --- Bookkeeping -------------------------------------------------------
  // How many population samples the graph keeps. At one sample per
  // statsSampleSeconds this is a little under seven minutes of history — more
  // than fits the panel, which is why the graph scrolls horizontally.
  // Travel per tick stays below the contact radius even at top speed.
  maxTimestep: 1 / 60,
  maxSubsteps: 24,
  // Longest real frame the world will honour, so a backgrounded tab resumes
  // instead of trying to simulate the minute it was asleep for.
  maxFrameSeconds: 0.05,

  // --- Chronicle ---------------------------------------------------------
  // A challenger has to lead by this factor, and hold it for this many
  // consecutive samples, before an overtake is written down. Both guards exist
  // to keep two evenly matched species from filling the log with noise.
  leadChangeMargin: 1.05,
  leadChangeSamples: 4,
  chronicleLimit: 4000,

  // History itself is unbounded — every sample of a run is kept, at two bytes
  // per species per sample. This is only the width of the window the graph
  // opens on it by default, in samples.
  graphWindowSamples: 900,
  statsSampleSeconds: 0.45,
  timeScale: 1
};
