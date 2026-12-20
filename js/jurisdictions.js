/* Road Ready — jurisdiction registry (pluggable product architecture).
 *
 * PRODUCT DECISION (2026-08-23, updated as modules shipped): Road Ready is a
 * jurisdiction-pluggable driving-theory trainer. It ships with two active
 * jurisdiction modules — the United States and Great Britain — and grows by
 * adding further modules, not by special-casing content.
 *
 * A jurisdiction module ships, per country:
 *   - regions:        its sub-jurisdictions (state packs, each with questions,
 *                     facts and a SOURCE_REGISTRY citation)
 *   - examBlueprints: official exam simulations keyed by region id
 *   - terminology:    local vocabulary (agency name, exam name, permit term)
 *   - scoring/signs/  shared engines stay generic; anything jurisdiction-
 *   test formats     specific lives in the module's data files
 *
 * Cross-module contract enforced by the content QA system:
 *   every non-generic region pack MUST be listed in its country's regions,
 *   and every exam blueprint key MUST match a region.
 */
"use strict";

const JURISDICTIONS = {
  us: {
    id: "us",
    name: "United States",
    active: true, // launch jurisdiction
    regions: ["CA", "TX", "NY", "FL", "WA", "PA"],
    defaultRegion: null, // users pick a state; "generic" = universal bank only
    terminology: {
      agencyShort: "DMV",          // generic US shorthand (states vary — see SOURCE_REGISTRY agencies)
      heroWalkInto: "DMV",         // what a learner walks into on test day — a place, not the agency
      examName: "knowledge test",
      examShort: "written test",
      learnerPermit: "learner's permit",
      regionLabel: "state",
      rulesLabel: "State Rules",
      sourceLabel: "the official driver handbook",
    },
    hazardPerception: {
      // honesty note: most US states do NOT run a hazard-perception test
      includedInExam: false,
      positioning: "bonus training",
      officialFormat: null,
      tagline: "bonus training — not part of most U.S. knowledge exams",
    },
    guide: {
      scope: "us",
      subtitle: "Quick-reference U.S. cheat sheets plus behind-the-wheel road-test guidance. State-specific facts appear first.",
      sourceHint: "Every question names the source it rests on — an official handbook where one applies, or the reference basis for the composite U.S. bank — and when it was last checked. Open the ledger to see the lot.",
      ruleSearchPlaceholder: "Try “right on red”, “BAC”, “roundabout”…",
    },
  },
  // Second shipped module: Great Britain (DVSA car theory test). Added only
  // because a learner here will sit that test — never as a tease.
  uk: {
    id: "uk",
    name: "Great Britain",
    active: true,
    regions: ["UK"],
    defaultRegion: null, // users pick the UK car pack; universal US bank never mixes in
    terminology: {
      agencyShort: "DVSA",          // Driver and Vehicle Standards Agency (GB car theory)
      heroWalkInto: "theory test",  // GB learners sit the test at a centre; the DVSA is an agency, not a place
      examName: "theory test",
      examShort: "theory test",
      learnerPermit: "provisional licence",
      regionLabel: "country",
      rulesLabel: "Highway Code Rules",
      sourceLabel: "official Highway Code guidance",
      // The GB fact value is measured in breath, not blood (BAC).
      factLabels: {
        bacAdult: "Breath-alcohol limit",
        childRearFacing: "Child seat direction",
        childRestraintHeight: "Child seat age and height",
        motorwayPoorVisibility: "Motorway driving in fog",
      },
      // Keep the shared category ids and question bank intact. Only the
      // learner-facing topic helper copy changes for Great Britain.
      topicDescriptions: {
        signs: "Shapes, colours, and meanings",
        markings: "Lines, arrows, cycle and bus lanes",
        row: "Who goes first at junctions and crossings",
        safety: "Seat belts, night driving, crashes, skids",
        vulnerable: "Pedestrians, cyclists, motorcyclists, animals",
        vehicle: "Checks, tyres, ABS, and maintenance",
      },
    },
    hazardPerception: {
      includedInExam: true,
      positioning: "core section",
      officialFormat: "14 clips, 44/75",
      tagline: "core section of your theory test — real test: 14 clips, 44/75",
      trainingLabel: "Hazard identification training",
      officialLabel: "Official-test simulation unavailable",
      officialNote: "Road Ready uses original scenarios, not DVSA clips; this is training, not an official simulation.",
      // How the REAL scored section treats a click. DVSA scores a clip 0 when
      // the screen is clicked BEFORE the hazard develops, so telling a learner
      // "earlier is better" trains the exact behaviour that scores zero.
      // Declared per jurisdiction because the early-click penalty is a property
      // of a SCORED section: where hazard perception is bonus training the app
      // still rewards early spotting, and the copy must not import a rule the
      // learner's own exam does not have.
      scoring: {
        earlyClick: "scores-zero",
        lateClick: "scores-zero",
        instruction: "Click the moment the hazard starts to develop — clicking too early and too late both score zero.",
      },
      // Sections the real test scores that this trainer cannot measure. Declared
      // so no progress figure is ever read as covering more than it does.
      unscoredSectionNote: "This covers the 50-question section only. The real test also scores 14 hazard-perception clips, which Road Ready trains but cannot score.",
    },
    guide: {
      scope: "gb",
      subtitle: "Great Britain theory guidance without U.S.-specific practical-test instructions.",
      sourceHint: "Every question names the source it rests on — official GOV.UK guidance — and when it was last checked. Open the ledger to see the lot.",
      ruleSearchPlaceholder: "Try “roundabout”, “seat belt”, “speed limit”…",
    },
  },
};

const ACTIVE_COUNTRY = "us";

function activeJurisdiction() {
  return JURISDICTIONS[ACTIVE_COUNTRY] || null;
}

/** Resolve a selected region/pack to its active country module.
 * "generic" intentionally falls back to the active launch jurisdiction.
 * Adding a future country should require registry data only, not app branches.
 */
function jurisdictionForRegion(regionId) {
  if (!regionId || regionId === "generic") return activeJurisdiction();
  return Object.values(JURISDICTIONS).find((country) =>
    country && country.active && Array.isArray(country.regions) && country.regions.includes(regionId)
  ) || activeJurisdiction();
}

/**
 * The runtime jurisdiction TREE (the product map):
 *   Road Ready
 *   ├─ United States
 *   │   ├─ California …
 * Built by joining the registry with the loaded region packs, blueprints and
 * source agencies, so a new country module appears here automatically once its
 * data files + registry entry exist. Only `active: true` countries are listed.
 */
function jurisdictionTree(registries) {
  const { STATE_PACKS = {}, EXAM_BLUEPRINTS = {}, SOURCE_REGISTRY = {} } = registries || {};
  return Object.values(JURISDICTIONS)
    .filter((c) => c.active)
    .map((c) => ({
      id: c.id,
      name: c.name,
      terminology: c.terminology,
      hazardPerception: c.hazardPerception,
      guide: c.guide,
      regions: (c.regions || []).map((rid) => {
        const pack = STATE_PACKS[rid];
        const bp = EXAM_BLUEPRINTS[rid];
        const src = bp && SOURCE_REGISTRY[bp.sourceId];
        return {
          id: rid,
          name: pack ? pack.name : rid,
          questionCount: pack ? (pack.questions || []).length : 0,
          exam: bp ? {
            label: bp.label,
            questionCount: bp.questionCount,
            minCorrect: bp.minCorrect,
            timeLimitMin: bp.timeLimitMin ?? null,
            authority: src ? src.agency : null,
          } : null,
        };
      }),
    }));
}

const RoadReadyJurisdictions = { JURISDICTIONS, ACTIVE_COUNTRY, activeJurisdiction, jurisdictionForRegion, jurisdictionTree };
if (typeof module !== "undefined" && module.exports) module.exports = RoadReadyJurisdictions;
else if (typeof globalThis !== "undefined") globalThis.RoadReadyJurisdictions = RoadReadyJurisdictions;
