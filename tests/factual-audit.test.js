/* REGRESSION: universality & authority-hierarchy guards (factual QA).
   Guards: universal questions must not assert state-variable numbers;
   nothing may teach that a flagger outranks police officers. */
import { describe, it, expect } from "vitest";
import { loadContent } from "../scripts/content-loader.mjs";
import { runChecks } from "../scripts/content-checks.mjs";
import Packs from "../js/state-packs.js";

const data = loadContent();

describe("universality audit", () => {
  it("shipped universal bank asserts no state-variable numbers", () => {
    const r = runChecks(data);
    expect(r.errors.filter((e) => e.rule === "universality")).toEqual([]);
  });

  it("planted numeric cyclist claim in the universal bank FAILS", () => {
    const mutated = JSON.parse(JSON.stringify(data));
    mutated.QUESTIONS.push({
      id: "zz01", cat: "vulnerable",
      q: "How much clearance when passing a cyclist?",
      choices: ["Give at least 4 feet of clearance", "1 foot", "None", "A mirror's width"],
      a: 0, why: "Four feet of clearance keeps the rider safe from wind pressure.",
    });
    const r = runChecks(mutated);
    expect(r.errors.some((e) => e.rule === "universality" && /cyclist-passing-distance/.test(e.msg))).toBe(true);
  });

  it("PA learners never see the 3-foot figure; they see their own 4-foot rule", () => {
    const paBank = Packs.filterBankForPack(data.QUESTIONS, "PA");
    const paItem = paBank.find((q) => q.id === "pa-007");
    expect(paItem.choices[paItem.a]).toContain("4 feet");
    // no universal item pairs bikes with a small feet figure
    for (const q of paBank.filter((q) => !q.jurisdiction)) {
      const t = q.q + q.choices.join(" ") + q.why;
      expect(/bicycl|cyclist|bike/i.test(t) && /\b([3-9])\s*(feet|ft)\b/i.test(t), q.id).toBe(false);
    }
  });

  it("CA learners see their own 3-foot rule", () => {
    const ca = data.QUESTIONS.find((q) => q.id === "ca-007");
    expect(ca.choices[ca.a]).toContain("3 feet");
  });
});

describe("authority hierarchy", () => {
  it("shipped flagger content teaches officer precedence, never police subordination", () => {
    const r = runChecks(data);
    expect(r.errors.filter((e) => e.rule === "authority-hierarchy")).toEqual([]);
    const sg21 = data.QUESTIONS.find((q) => q.id === "sg21");
    // the myth survives only as a WRONG distractor
    expect(sg21.choices.some((c) => /(even|including) police directions/i.test(c))).toBe(true);
    expect(/police officer .* outranks even the flagger/i.test(sg21.choices[sg21.a])).toBe(true);
  });

  it("planted 'flagger overrides even police' as correct FAILS", () => {
    const mutated = JSON.parse(JSON.stringify(data));
    const i = mutated.QUESTIONS.findIndex((q) => q.id === "sg21");
    mutated.QUESTIONS[i].choices[mutated.QUESTIONS[i].a] = "Override everything, including police directions";
    const r = runChecks(mutated);
    expect(r.errors.some((e) => e.rule === "authority-hierarchy" && /outranks police/.test(e.msg))).toBe(true);
  });
});

describe("GB child restraint accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const questions = uk.questions.filter((q) => q.concept === "child-restraint-selection");
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));

  it("retires the contradictory claims across the whole related question cluster", () => {
    expect(questions.length).toBeGreaterThanOrEqual(4);
    expect(uk.facts.childRearFacing).toContain("15 months");
    expect(uk.facts.childRestraintHeight).toContain("135 cm");
    const allCopy = [
      uk.facts.childRearFacing,
      uk.facts.childRestraintHeight,
      ...questions.flatMap((q) => [q.q, ...q.choices, q.why]),
    ].join(" ").toLowerCase();
    const retiredClaims = [
      "children under 3 must travel in a rear-facing child seat",
      "a rear-facing child seat for children under 3",
      "rear-facing for the under-threes",
      "rear-facing is a separate rule and applies only to the under-threes",
      "rear-facing seats are for the under-threes",
      "a child under 12 is covered by the age rule whatever their height",
    ];
    for (const claim of retiredClaims) expect(allCopy).not.toContain(claim);
    expect(byId["uk-171"].choices[byId["uk-171"].a]).toContain("approved child car seat");
    expect(byId["uk-721"].choices[byId["uk-721"].a]).toContain("suitable child restraint");
    expect(byId["uk-722"].choices[byId["uk-722"].a]).toContain("no seat belt");
    expect(byId["uk-722"].why).toContain("must wear a seat belt");
    expect(byId["uk-1267"].choices[byId["uk-1267"].a]).toContain("suitable child restraint");
  });

  it("cites the official child-seat guidance and guards the concept against fact drift", () => {
    for (const question of questions) expect(question.sourceId, question.id).toBe("uk-child-car-seats");
    expect(data.SOURCE_REGISTRY["uk-child-car-seats"]).toMatchObject({
      jurisdiction: "UK",
      agency: "Department for Transport",
      url: "https://www.gov.uk/child-car-seats-the-rules",
    });
    expect(data.CONCEPT_FACT_KEYS["child-restraint-selection"]).toEqual(["childRearFacing", "childRestraintHeight"]);
  });
});

describe("GB motorway fog accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const clusterIds = ["uk-117", "uk-120", "uk-619", "uk-620", "uk-613", "uk-614", "uk-1351", "uk-1353"];
  const byId = Object.fromEntries(clusterIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));

  it("retires the unsupported fixed-speed cap across the fact and whole GB bank", () => {
    expect(Object.values(byId).every(Boolean)).toBe(true);
    expect(uk.facts.speedVisibilityCap).toBeUndefined();
    expect(uk.facts.motorwayPoorVisibility).toContain("stop inside the clear distance ahead");
    const allCopy = [
      ...Object.values(uk.facts),
      ...uk.questions.flatMap((q) => [q.q, ...q.choices, q.why, q.sourceSection]),
    ].join(" ").toLowerCase();
    const retiredClaims = [
      "must not drive at 40 mph or more",
      "caps you at under 40 mph",
      "bring your speed below 40 mph",
      "stay under 40 mph",
      "staying below 40 mph",
      "poor-visibility rule caps",
      "poor-visibility ceiling",
      "motorways — rule 268",
    ];
    for (const claim of retiredClaims) expect(allCopy).not.toContain(claim);
  });

  it("teaches the official fog guidance with the original answer positions", () => {
    const expectedAnswers = {
      "uk-117": /stop inside the clear distance ahead/i,
      "uk-120": /^Check your mirrors, then slow down/i,
      "uk-619": /^Reduce speed and leave a safe gap/i,
      "uk-620": /^Check your mirrors, then slow down/i,
      "uk-613": /^Slow down, use the required lights/i,
      // This question asks for the statement that is NOT correct.
      "uk-614": /^A clear lane ahead means you can ignore reduced visibility$/i,
      "uk-1351": /^Slow down, use the required lights/i,
      "uk-1353": /mandatory maximum/i,
    };
    const expectedPositions = { "uk-117": 3, "uk-120": 0, "uk-619": 0, "uk-620": 1, "uk-613": 0, "uk-614": 1, "uk-1351": 0, "uk-1353": 2 };
    for (const [id, pattern] of Object.entries(expectedAnswers)) {
      const q = byId[id];
      expect(q.a, id).toBe(expectedPositions[id]);
      expect(q.choices[q.a], id).toMatch(pattern);
    }
    for (const id of clusterIds.filter((id) => id !== "uk-1353")) {
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toMatch(/^Driving in adverse weather conditions: Rules? 23[45]/);
    }
  });

  it("guards both fog concepts and cites the exact motorway-sign guidance", () => {
    expect(data.CONCEPT_FACT_KEYS["motorway-near-zero-visibility"]).toEqual(["motorwayPoorVisibility"]);
    expect(data.CONCEPT_FACT_KEYS["minimum-speed-motorway"]).toEqual(["motorwayPoorVisibility"]);
    expect(byId["uk-1353"].sourceId).toBe("uk-motorway-signs");
    expect(byId["uk-1353"].sourceSection).toBe("Motorway signs, signals and road markings");
    expect(data.SOURCE_REGISTRY["uk-motorway-signs"]).toMatchObject({
      jurisdiction: "UK",
      agency: "Department for Transport",
      url: "https://www.gov.uk/government/publications/know-your-traffic-signs/motorway-signs-signals-and-road-markings",
      verified: "2026-12-19",
    });
    const result = runChecks(data);
    expect(result.errors.filter((e) => e.rule === "fact-consistency")).toEqual([]);
  });
});

describe("GB stop-vs-give-way junction priority accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const correctedIds = ["uk-074", "uk-533", "uk-289", "uk-957", "uk-958"];
  const byId = Object.fromEntries(correctedIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));

  it("retires the stop-sign-outranks-give-way claim from every correct answer and explanation in the GB bank", () => {
    expect(Object.values(byId).every(Boolean)).toBe(true);
    // Correct answers and explanations only: the misconception may survive as a WRONG distractor.
    const taught = uk.questions.flatMap((q) => [q.choices[q.a], q.why]).join(" ").toLowerCase();
    const retiredClaims = [
      "makes it your turn to proceed first",
      "the stop-sign driver must act first",
      "the stop-sign driver acts first",
      "the stop-sign driver has to act first",
      "must act before the driver on the give way road",
      "give way to the driver on the stop road",
      "yields to them",
      "a stop sign outranks a give way sign",
      "a give way sign always outranks a stop sign",
    ];
    for (const claim of retiredClaims) expect(taught).not.toContain(claim);
    // the myth survives only as a WRONG distractor
    expect(byId["uk-074"].choices.some((c) => /stop sign outranks a give way sign/i.test(c))).toBe(true);
    expect(/stop behind the line and wait for a safe gap/i.test(byId["uk-074"].choices[byId["uk-074"].a])).toBe(true);
  });

  it("teaches the official Rules 171 and 172 position with the original answer positions", () => {
    const expectedPositions = { "uk-074": 1, "uk-533": 1, "uk-289": 1, "uk-957": 2, "uk-958": 3 };
    const expectedAnswers = {
      "uk-074": /stop behind the line and wait for a safe gap/i,
      "uk-533": /give way to traffic on the main road/i,
      "uk-289": /neither sign gives its driver priority/i,
      "uk-957": /neither outranks the other/i,
      // This question asks for the statement that is NOT true.
      "uk-958": /gives its driver priority/i,
    };
    for (const [id, pattern] of Object.entries(expectedAnswers)) {
      const q = byId[id];
      expect(q.a, id).toBe(expectedPositions[id]);
      expect(q.choices[q.a], id).toMatch(pattern);
      expect(q.sourceId, id).toBe("uk-highway-code");
      expect(q.sourceSection, id).toBe("Road junctions — Rules 171 to 172");
      expect(q.why, id).toMatch(/Rules? 171/);
      expect(q.why, id).toMatch(/Rules? 172/);
    }
  });

  it("keeps the already-correct sibling questions consistent and passes the content checks", () => {
    const siblings = ["uk-534", "uk-1333", "uk-1304"].map((id) => uk.questions.find((q) => q.id === id));
    expect(siblings.every(Boolean)).toBe(true);
    for (const q of siblings) {
      expect(q.choices[q.a].toLowerCase()).not.toMatch(/outranks|acts? first/);
    }
    const result = runChecks(data);
    expect(result.errors.filter((e) => e.rule === "fact-consistency")).toEqual([]);
    expect(result.errors.filter((e) => e.rule === "provenance" || e.rule === "source-registry")).toEqual([]);
  });
});

describe("GB hand-held phone accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const concepts = new Set(["mobile-phone-in-traffic", "smartphone-navigation-use", "handheld-penalty"]);
  const questions = uk.questions.filter((q) => concepts.has(q.concept));
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const clusterIds = ["uk-181", "uk-182", "uk-183", "uk-741", "uk-742", "uk-743", "uk-744", "uk-745", "uk-746"];

  it("cites Rules 149 and 150 and the official phone-law page across the whole cluster", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    for (const id of ["uk-181", "uk-741", "uk-742"]) {
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe("Mobile phones and in-vehicle technology — Rule 149");
    }
    for (const id of ["uk-182", "uk-743", "uk-744"]) {
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe("Mobile phones and in-vehicle technology — Rules 149 to 150");
    }
    for (const id of ["uk-183", "uk-745", "uk-746"]) {
      expect(byId[id].sourceId, id).toBe("uk-mobile-phone-law");
      expect(byId[id].sourceSection, id).toBe("Penalties");
    }
    const registry = data.SOURCE_REGISTRY["uk-mobile-phone-law"];
    expect(registry).toMatchObject({
      jurisdiction: "UK",
      agency: "Department for Transport",
      title: "Using a phone, sat nav or other device when driving",
      url: "https://www.gov.uk/using-mobile-phones-when-driving-the-law",
      verified: "2026-12-19",
      sectionKind: "rule",
    });
    expect(registry.note).toContain("https://www.gov.uk/penalty-points-endorsements/new-drivers");
    const result = runChecks(data);
    expect(result.errors.filter((e) => ["provenance", "source-registry", "fact-consistency"].includes(e.rule))).toEqual([]);
  });

  it("preserves answer positions and teaches the actual penalty and new-driver consequence", () => {
    const expectedPositions = {
      "uk-181": 1, "uk-182": 2, "uk-183": 1,
      "uk-741": 1, "uk-742": 2, "uk-743": 1, "uk-744": 2,
      "uk-745": 3, "uk-746": 0,
    };
    for (const [id, position] of Object.entries(expectedPositions)) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].a, id).toBe(position);
    }
    expect(byId["uk-183"].choices[byId["uk-183"].a]).toBe("6 penalty points and a £200 fine");
    expect(byId["uk-183"].why).toMatch(/last 2 years/);
    expect(byId["uk-183"].why).toMatch(/do not mean automatic disqualification/);
    expect(byId["uk-745"].choices[byId["uk-745"].a]).toContain("licence will be cancelled (revoked)");
    expect(byId["uk-745"].why).toMatch(/within 2 years/);
    // These three questions ask for the statement that is NOT true or correct.
    expect(byId["uk-741"].choices[byId["uk-741"].a]).toMatch(/^Reading a message while waiting at the lights is fine/);
    expect(byId["uk-744"].choices[byId["uk-744"].a]).toMatch(/may be adjusted at any speed/);
    expect(byId["uk-746"].choices[byId["uk-746"].a]).toBe("Six penalty points always mean immediate disqualification for every driver");
    expect(byId["uk-746"].choices.slice(1)).toEqual([
      "The standard penalty is 6 penalty points and a £200 fine",
      "A driver who gets 6 or more points within 2 years of passing their test will have their licence revoked",
      "The hand-held ban applies when stopped at traffic lights or queuing in traffic",
    ]);
    expect(byId["uk-746"].why).toMatch(/do not automatically disqualify every driver/);
  });

  it("retires the old citation and overbroad explanations across the GB bank", () => {
    for (const question of questions) expect(question.sourceSection, question.id).not.toMatch(/Rule 97/);
    const allExplanations = uk.questions.map((q) => q.why).join(" ").toLowerCase();
    const retiredClaims = [
      "six points also means an immediate disqualification",
      "six points is disqualification",
      "six points is also disqualification",
      "set at the same level as other more serious offences",
      "cradle does not make fiddling with it lawful at speed",
      "where the phone is fixed makes no difference",
      "which is what the first, third and fourth orders each rely on",
    ];
    for (const claim of retiredClaims) expect(allExplanations).not.toContain(claim);
    expect(byId["uk-742"].why).toMatch(/moving traffic and the stationary queue/);
    expect(byId["uk-742"].why).toMatch(/safe place/);
    expect(byId["uk-743"].why).toMatch(/hands-free access/);
    expect(byId["uk-743"].why).toMatch(/proper control/);
    expect(byId["uk-744"].why).toMatch(/dashboard cradle is allowed/);
    expect(byId["uk-744"].why).toMatch(/full control/);
  });
});

describe("GB wet-weather Rule 227 citation accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const concepts = new Set(["aquaplaning-response", "road-surface-water"]);
  const questions = uk.questions.filter((q) => concepts.has(q.concept));
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const clusterIds = ["uk-176", "uk-188", "uk-731", "uk-732", "uk-755", "uk-756"];

  it("cites the official wet-weather rule across both concepts with original answer positions", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    const expectedPositions = { "uk-176": 3, "uk-188": 3, "uk-731": 2, "uk-732": 3, "uk-755": 1, "uk-756": 2 };
    for (const [id, position] of Object.entries(expectedPositions)) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].a, id).toBe(position);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe("Driving in adverse weather — Rule 227");
    }
  });

  it("keeps the taught answers matched to the Rule 227 wet-weather guidance", () => {
    // Rule 227: if the steering becomes unresponsive, water is preventing the tyres
    // from gripping the road; ease off the accelerator and slow down gradually.
    for (const id of ["uk-176", "uk-731", "uk-732"]) {
      expect(byId[id].choices[byId[id].a], id).toMatch(/ease off the accelerator/i);
    }
    // Rule 227: tyres have less grip on the road and stopping distances at least double.
    expect(byId["uk-188"].choices[byId["uk-188"].a]).toMatch(/reduces the grip/i);
    expect(byId["uk-755"].choices[byId["uk-755"].a]).toMatch(/less grip/i);
    expect(byId["uk-755"].choices[byId["uk-755"].a]).toMatch(/longer distance/i);
    // uk-756 asks for the statement that is NOT true.
    expect(byId["uk-756"].choices[byId["uk-756"].a]).toMatch(/no longer than they would be on a dry road/i);
    // The already-correct wet-stopping-distance siblings cite the same rule.
    for (const id of ["uk-041", "uk-471", "uk-472", "uk-1551"]) {
      const sibling = uk.questions.find((q) => q.id === id);
      expect(sibling, id).toBeTruthy();
      expect(sibling.sourceSection, id).toBe("Driving in adverse weather — Rule 227");
    }
  });

  it("retires the Rule 97 citation from both concepts and passes the content checks", () => {
    for (const question of questions) expect(question.sourceSection, question.id).not.toMatch(/Rule 97/);
    const taught = questions.flatMap((q) => [q.choices[q.a], q.why]).join(" ");
    expect(taught).not.toMatch(/Rule 97/);
    const result = runChecks(data);
    expect(result.errors.filter((e) => ["provenance", "source-registry", "fact-consistency"].includes(e.rule))).toEqual([]);
  });
});

describe("GB slow-moving traffic Rule 151 accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const clusterIds = ["uk-271", "uk-921", "uk-922", "uk-1153"];
  const questions = uk.questions.filter((q) => q.concept === "stop-and-look-requirement");
  const byId = Object.fromEntries(clusterIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));

  it("cites Rule 151 across the whole cluster with original forms and answer positions", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    const expectedForms = { "uk-271": "recall", "uk-921": "scenario", "uk-922": "what-next", "uk-1153": "photo" };
    const expectedPositions = { "uk-271": 2, "uk-921": 1, "uk-922": 2, "uk-1153": 2 };
    const expectedAnswers = {
      "uk-271": /reduce the distance to maintain traffic flow/i,
      "uk-921": /reduce the gap to maintain traffic flow/i,
      // This question asks for the statement that is NOT a reason for the space.
      "uk-922": /^So you can change lanes to the left to overtake$/i,
      "uk-1153": /reduce the gap for traffic flow/i,
    };
    for (const id of clusterIds) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe("Slow-moving traffic — Rule 151");
      expect(byId[id].choices[byId[id].a], id).toMatch(expectedAnswers[id]);
    }
  });

  it("teaches the official Rule 151 behaviors and retires the unsupported visibility-gap rationale", () => {
    const taught = questions.flatMap((q) => [q.choices[q.a], q.why]).join(" ").toLowerCase();
    for (const phrase of [
      "cannot stop safely",
      "manoeuvre",
      "emergency vehicle",
      "pedestrians and cyclists",
      "change lanes to the left to overtake",
    ]) expect(taught).toContain(phrase);
    const retiredClaims = [
      "being able to see the road behind it",
      "see past the car in front",
      "the gap is about what you can see",
      "visibility is the whole reason",
      "closing up makes a shunt less likely",
      "the reason to leave a gap is visibility",
      "cannot see the road surface behind it",
    ];
    for (const claim of retiredClaims) expect(taught).not.toContain(claim);
    expect(byId["uk-922"].choices[0]).toMatch(/manoeuvre if the vehicle in front breaks down/i);
    expect(byId["uk-922"].choices[1]).toMatch(/emergency vehicle can get past/i);
    expect(byId["uk-922"].choices[3]).toMatch(/pedestrians and cyclists can cross/i);
  });

  it("keeps curated distractor tags attached to matching choices and passes the content checks", () => {
    expect(byId["uk-921"].distractors).toEqual({ "2": "following-gap" });
    expect(byId["uk-1153"].distractors).toEqual({ "3": "following-gap" });
    expect(byId["uk-921"].choices[2]).toMatch(/close up until your bumper touches/i);
    expect(byId["uk-1153"].choices[3]).toMatch(/follow so closely/i);
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB fog Rule 235 and litter Rule 126 citation accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const fogIds = ["uk-282", "uk-943", "uk-944", "uk-1283"];
  const litterIds = ["uk-259", "uk-897", "uk-898", "uk-1387"];
  const fog = uk.questions.filter((q) => q.concept === "low-visibility-driving");
  const litter = uk.questions.filter((q) => q.concept === "litter-on-road-hazard");
  const byId = Object.fromEntries([...fog, ...litter].map((q) => [q.id, q]));

  it("cites the verified rules across both clusters with original forms and answer positions", () => {
    expect(fog.map((q) => q.id).sort()).toEqual([...fogIds].sort());
    expect(litter.map((q) => q.id).sort()).toEqual([...litterIds].sort());
    const expectedForms = {
      "uk-282": "multi-step", "uk-943": "scenario", "uk-944": "what-next", "uk-1283": "lane-choice",
      "uk-259": "multi-step", "uk-897": "scenario", "uk-898": "what-next", "uk-1387": "photo",
    };
    const expectedPositions = {
      "uk-282": 1, "uk-943": 1, "uk-944": 2, "uk-1283": 0,
      "uk-259": 1, "uk-897": 2, "uk-898": 3, "uk-1387": 0,
    };
    const expectedSections = {
      "uk-282": "Driving in adverse weather — Rule 235",
      "uk-943": "Driving in adverse weather — Rule 235",
      "uk-944": "Driving in adverse weather — Rule 235",
      "uk-1283": "Using the road — Rule 166",
      "uk-259": "Stopping distances — Rule 126",
      "uk-897": "Stopping distances — Rule 126",
      "uk-898": "Stopping distances — Rule 126",
      "uk-1387": "Stopping distances — Rule 126",
    };
    for (const id of [...fogIds, ...litterIds]) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe(expectedSections[id]);
      expect(byId[id].sourceSection, id).not.toMatch(/Rule 97/);
    }
  });

  it("teaches the official Rule 235 fog measures and retires the unsupported claims", () => {
    // Rule 235: keep a safe distance behind the vehicle in front; rear lights can give a false sense of security.
    const taught = fog.flatMap((q) => [q.choices[q.a], q.why]).join(" ").toLowerCase();
    for (const phrase of [
      "safe distance behind the vehicle in front",
      "false sense of security",
      "pull up well within the distance you can see clearly",
      "windscreen wipers and demisters",
      "rule 226",
    ]) expect(taught).toContain(phrase);
    // uk-944 asks for the statement that is NOT correct: closing up to follow rear lights.
    expect(byId["uk-944"].choices[byId["uk-944"].a]).toMatch(/close up behind the vehicle ahead/i);
    // uk-1283 grounds the fog lane choice in Rule 166 (no overtaking where you cannot see far enough ahead) and Rule 138.
    expect(byId["uk-1283"].choices[byId["uk-1283"].a]).toMatch(/rule 166/i);
    expect(byId["uk-1283"].choices[byId["uk-1283"].a]).toMatch(/rule 138/i);
    expect(byId["uk-1283"].why).toMatch(/rule 166/i);
    // Retired: "dipped headlights" is not the fog wording of Rules 226/235, and Rule 97 supported none of this.
    for (const claim of ["dipped headlights", "rule 97"]) expect(taught).not.toContain(claim);
  });

  it("teaches the official Rule 126 stopping principle for litter and retires the unverifiable obstructions list", () => {
    // Rule 126: drive at a speed that will allow you to stop well within the distance you can see to be clear.
    const taught = litter.flatMap((q) => [q.choices[q.a], q.why]).join(" ").toLowerCase();
    for (const phrase of [
      "stop well within the distance you can see to be clear",
      "rule 126",
      "rule 147",
      "motorcyclists and cyclists",
    ]) expect(taught).toContain(phrase);
    // uk-898 asks for the response that is NOT correct.
    expect(byId["uk-898"].choices[byId["uk-898"].a]).toMatch(/carry on as normal/i);
    // Retired: the Code lists no general obstructions list that debris is an example of.
    for (const claim of ["lists obstructions", "obstructions generally", "rule 97"]) expect(taught).not.toContain(claim);
  });

  it("keeps the curated distractor tags on matching choices and passes the content checks", () => {
    expect(byId["uk-1387"].distractors).toEqual({ "1": "speed-assumption", "3": "stopping-vs-thinking" });
    expect(byId["uk-1387"].choices[1]).toMatch(/keep your speed/i);
    expect(byId["uk-1387"].choices[3]).toMatch(/stop in the middle of the road/i);
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB night preparation and urban lighting accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const preparationIds = ["uk-177", "uk-733", "uk-734"];
  const lightingIds = ["uk-261", "uk-901", "uk-902"];
  const clusterIds = [...preparationIds, ...lightingIds];
  const questions = uk.questions.filter((q) => ["night-driving-preparation", "lights-and-urban-driving"].includes(q.concept));
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));

  it("cites Rules 229 and 113 to 115 across the whole cluster with original forms and answer positions", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    const expectedForms = {
      "uk-177": "multi-step", "uk-733": "scenario", "uk-734": "what-next",
      "uk-261": "recall", "uk-901": "scenario", "uk-902": "what-next",
    };
    const expectedPositions = { "uk-177": 3, "uk-733": 3, "uk-734": 0, "uk-261": 2, "uk-901": 1, "uk-902": 2 };
    for (const id of clusterIds) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
      expect(byId[id].sourceSection, id).not.toMatch(/Rule 97/);
    }
    for (const id of preparationIds) expect(byId[id].sourceSection, id).toBe("Driving in adverse weather — Rule 229");
    for (const id of lightingIds) expect(byId[id].sourceSection, id).toBe("Lighting requirements — Rules 113 to 115");
  });

  it("teaches Rule 229 winter visibility preparation and retires unsupported accident rankings", () => {
    const taught = preparationIds.flatMap((id) => [byId[id].choices[byId[id].a], byId[id].why]).join(" ").toLowerCase();
    for (const phrase of [
      "clear all snow and ice from all your windows",
      "lights are clean",
      "number plates",
      "mirrors are clear",
      "windows are demisted thoroughly",
      "rule 229",
    ]) expect(taught).toContain(phrase);
    // uk-734 asks for the statement that is NOT true.
    expect(byId["uk-734"].choices[byId["uk-734"].a]).toMatch(/removing snow.*optional/i);
    const allCopy = questions.flatMap((q) => [q.q, ...q.choices, q.why]).join(" ").toLowerCase();
    for (const claim of [
      "cause more night accidents than mechanical defects",
      "more night accidents than anything under the bonnet",
      "glass, lights and mirrors are what actually limit",
      "keeping the car serviced and mechanically sound matters more",
    ]) expect(allCopy).not.toContain(claim);
  });

  it("teaches the actual Rules 113 to 115 lighting distinction and retires the invented legal test", () => {
    const taught = lightingIds.flatMap((id) => [byId[id].choices[byId[id].a], byId[id].why]).join(" ").toLowerCase();
    for (const phrase of [
      "rule 113",
      "rule 115",
      "except on a road with lit street lighting",
      "dipped headlights",
      "dim-dip",
      "built-up areas",
      "ensure that you can be seen",
      "rule 114",
      "dazzles or causes discomfort",
    ]) expect(taught).toContain(phrase);
    // uk-902 asks for the statement that is NOT true.
    expect(byId["uk-902"].choices[byId["uk-902"].a]).toMatch(/dipped headlights are pointless/i);
    const allCopy = questions.flatMap((q) => [q.q, ...q.choices, q.why]).join(" ").toLowerCase();
    for (const claim of [
      "the code's legal test is whether you can see your way without headlights",
      "street lighting in built-up areas is uneven in practice",
      "reflective clothing and using headlights both materially reduce risk",
      "headlights materially reduce the risk",
    ]) expect(allCopy).not.toContain(claim);
  });

  it("keeps the cluster jurisdiction-scoped and passes the content checks", () => {
    for (const question of questions) {
      expect(question.jurisdiction).toEqual(["UK"]);
      expect(question.sourceId).toBe("uk-highway-code");
    }
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB headlight-flash Rules 110 to 111 accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const followingIds = ["uk-281", "uk-941", "uk-942", "uk-1278"];
  const clusterIds = [...followingIds, "uk-424"];
  const questions = uk.questions.filter((q) => clusterIds.includes(q.id));
  const byId = Object.fromEntries(clusterIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));

  it("cites the official rules across the focused cluster with original forms and answer positions", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    const expectedForms = {
      "uk-281": "what-next", "uk-941": "scenario", "uk-942": "multi-step",
      "uk-1278": "diagram", "uk-424": "what-next",
    };
    const expectedPositions = { "uk-281": 1, "uk-941": 0, "uk-942": 1, "uk-1278": 3, "uk-424": 2 };
    for (const id of clusterIds) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
      expect(byId[id].sourceSection, id).not.toMatch(/Rule 97/);
    }
    for (const id of followingIds) {
      expect(byId[id].sourceSection, id).toBe("General rules — Rules 110 to 111 and 146");
      expect(byId[id].why, id).toMatch(/Rule 110/);
      expect(byId[id].why, id).toMatch(/Rule 111/);
      expect(byId[id].why, id).toMatch(/Rule 146/);
    }
    expect(byId["uk-424"].sourceSection).toBe("General rules — Rules 110 to 111");
  });

  it("teaches presence-only flashing, careful judgement and condition-based speed", () => {
    for (const id of followingIds) {
      const answer = byId[id].choices[byId[id].a].toLowerCase();
      expect(answer, id).toContain("own judgement");
      expect(answer, id).toContain("proceed carefully");
    }
    const taught = followingIds.flatMap((id) => [byId[id].choices[byId[id].a], byId[id].why]).join(" ").toLowerCase();
    for (const phrase of [
      "rule 110",
      "rule 111",
      "let other road users know",
      "own judgement",
      "proceed carefully",
      "rule 146",
      "adjust speed",
    ]) expect(taught).toContain(phrase);
    // uk-424 asks for the one use that is NOT proper; the other three only signal presence.
    expect(byId["uk-424"].choices[byId["uk-424"].a]).toMatch(/may go ahead/i);
    for (const [index, choice] of byId["uk-424"].choices.entries()) {
      if (index !== byId["uk-424"].a) expect(choice, `choice ${index}`).toMatch(/know that (?:you are|your vehicle is) there/i);
    }
  });

  it("retires the unsupported hazard-warning and priority readings", () => {
    const taught = followingIds.flatMap((id) => [byId[id].q, ...byId[id].choices, byId[id].why]).join(" ").toLowerCase();
    for (const claim of [
      "they are warning you that there is something in your path",
      "the flash is there because the driver in front has seen something",
      "a flash from the driver ahead is a warning",
      "the code's response to that warning",
      "overtake, since a flash means the driver wants you to go past",
      "warning the vehicle in front that you are about to overtake it",
    ]) expect(taught).not.toContain(claim);
    expect(byId["uk-424"].choices).not.toContain("Warning the vehicle in front that you are about to overtake it.");
    for (const id of followingIds) {
      const answer = byId[id].choices[byId[id].a].toLowerCase();
      expect(answer, id).not.toMatch(/^they are warning|^slow down and look for whatever|flash gives you priority/);
    }
  });

  it("keeps the cluster jurisdiction-scoped and passes the content checks", () => {
    for (const question of questions) {
      expect(question.jurisdiction).toEqual(["UK"]);
      expect(question.sourceId).toBe("uk-highway-code");
    }
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB stop-sign Rule 171 citation accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const questions = uk.questions.filter((q) => q.concept === "stop-sign-wording");
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const clusterIds = ["uk-228", "uk-835", "uk-836", "uk-1155"];

  it("cites Rule 171 across the whole stop-sign cluster", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    for (const id of clusterIds) {
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe("Road junctions — Rule 171");
      expect(byId[id].why, id).toMatch(/Rule 171/);
      expect(byId[id].why, id).toMatch(/MUST stop behind the line/);
      expect(byId[id].why, id).toMatch(/safe gap in the traffic/);
    }
  });

  it("preserves the original answer positions and forms", () => {
    const expectedPositions = { "uk-228": 0, "uk-835": 1, "uk-836": 2, "uk-1155": 0 };
    const expectedForms = { "uk-228": "recall", "uk-835": "scenario", "uk-836": "what-next", "uk-1155": "sign-combo" };
    for (const [id, position] of Object.entries(expectedPositions)) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].a, id).toBe(position);
      expect(byId[id].form, id).toBe(expectedForms[id]);
    }
  });

  it("teaches the Rule 171 complete stop, retires Rule 97, and passes the content checks", () => {
    for (const id of clusterIds) {
      expect(byId[id].sourceSection, id).not.toMatch(/Rule 97/);
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
    }
    // uk-228, uk-835 and uk-1155 ask for the required response: a complete stop.
    for (const id of ["uk-228", "uk-835", "uk-1155"]) {
      expect(byId[id].choices[byId[id].a], id).toMatch(/complete stop|complete halt/i);
    }
    // uk-836 asks for the response that is NOT acceptable: edging through at a crawl.
    expect(byId["uk-836"].choices[byId["uk-836"].a]).toMatch(/slowing right down and edging through/i);
    expect(byId["uk-836"].choices.some((c) => /complete stop/i.test(c))).toBe(true);
    const result = runChecks(data);
    expect(result.errors.filter((e) => ["provenance", "source-registry", "fact-consistency"].includes(e.rule))).toEqual([]);
  });
});

describe("GB signal stop-line and pedestrian priority citation accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const questions = uk.questions.filter((q) => q.concept === "stop-obeyance-priority");
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const clusterIds = ["uk-227", "uk-833", "uk-834", "uk-1154"];
  const section = "Light signals controlling traffic — Rule 109; Using the road — Rule 170";

  it("cites Rules 109 and 170 across the whole cluster", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    for (const id of clusterIds) {
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe(section);
      expect(byId[id].why, id).toMatch(/Rule 109/);
      expect(byId[id].why, id).toMatch(/Rule 170/);
      expect(byId[id].why, id).toMatch(/started to cross/);
      expect(byId[id].why, id).toMatch(/priority/);
    }
    expect(byId["uk-227"].why).toMatch(/road into which or from which you are turning/);
    for (const id of ["uk-833", "uk-834", "uk-1154"]) {
      expect(byId[id].why, id).toMatch(/when turning into or from a road at a junction/);
    }
  });

  it("preserves the original forms, answer positions and correct choices", () => {
    const expectedForms = { "uk-227": "prioritisation", "uk-833": "scenario", "uk-834": "what-next", "uk-1154": "sign-combo" };
    const expectedPositions = { "uk-227": 2, "uk-833": 3, "uk-834": 0, "uk-1154": 3 };
    const expectedAnswers = {
      "uk-227": /the pedestrian/i,
      "uk-833": /^Stop at or before the line/i,
      // This question asks for the response that is NOT required.
      "uk-834": /^Moving on as soon as the lights change/i,
      "uk-1154": /^The red light holds you at the line/i,
    };
    for (const id of clusterIds) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].choices[byId[id].a], id).toMatch(expectedAnswers[id]);
    }
  });

  it("teaches the official signal wording, retires Rule 97 and passes the content checks", () => {
    for (const id of clusterIds) {
      expect(byId[id].sourceSection, id).not.toMatch(/Rule 97/);
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
    }
    for (const id of ["uk-227", "uk-833", "uk-834"]) {
      expect(byId[id].why, id).toMatch(/GREEN means you may go on if the way is clear/);
    }
    expect(byId["uk-1154"].why).toMatch(/RED means ‘Stop’/);
    expect(byId["uk-1154"].why).toMatch(/wait behind the stop line on the carriageway/);
    const explanations = questions.map((q) => q.why).join(" ").toLowerCase();
    for (const claim of ["gives you all the time", "light gives you the time", "hands your responsibility"]) {
      expect(explanations).not.toContain(claim);
    }
    const result = runChecks(data);
    expect(result.errors.filter((e) => ["provenance", "source-registry", "fact-consistency"].includes(e.rule))).toEqual([]);
  });
});

describe("GB blocked-junction headlight and safe-gap accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const clusterIds = ["uk-106", "uk-593", "uk-594", "uk-1230"];
  const questions = uk.questions.filter((q) => q.concept === "blocked-junction");
  const byId = Object.fromEntries(clusterIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));
  const flashSection = "General rules — Rules 110 to 111; Road junctions — Rules 170 and 180";

  it("cites the official rules across the whole cluster with original forms and answer positions", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    const expectedForms = { "uk-106": "scenario", "uk-593": "what-next", "uk-594": "multi-step", "uk-1230": "diagram" };
    const expectedPositions = { "uk-106": 0, "uk-593": 3, "uk-594": 0, "uk-1230": 3 };
    for (const id of clusterIds) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
      expect(byId[id].sourceSection, id).toBe(id === "uk-1230" ? "Road junctions — Rules 170 and 180" : flashSection);
      expect(byId[id].why, id).toMatch(/Rule 170/);
      expect(byId[id].why, id).toMatch(/Rule 180/);
      if (id !== "uk-1230") {
        expect(byId[id].why, id).toMatch(/Rule 110/);
        expect(byId[id].why, id).toMatch(/Rule 111/);
      }
    }
  });

  it("teaches presence-only flashing and safe-gap behaviour with the original answer logic", () => {
    expect(byId["uk-106"].choices[byId["uk-106"].a]).toMatch(/own judgement/);
    expect(byId["uk-106"].choices[byId["uk-106"].a]).toMatch(/safe gap/);
    expect(byId["uk-106"].choices[byId["uk-106"].a]).toMatch(/room to clear the junction/);
    // uk-593 asks for the response that is NOT safe; the other three are safe behaviours.
    expect(byId["uk-593"].choices[byId["uk-593"].a]).toMatch(/^Enter the junction at once/);
    expect(byId["uk-593"].choices[0]).toMatch(/presence signal/);
    expect(byId["uk-593"].choices[1]).toMatch(/gap large enough/);
    expect(byId["uk-593"].choices[2]).toMatch(/clear the junction/);
    expect(byId["uk-594"].choices[byId["uk-594"].a]).toMatch(/judge the traffic yourself/);
    expect(byId["uk-594"].choices[byId["uk-594"].a]).toMatch(/safe gap/);
    expect(byId["uk-594"].choices[byId["uk-594"].a]).toMatch(/room to clear the junction/);
    expect(byId["uk-1230"].choices[byId["uk-1230"].a]).toMatch(/^Wait on the side road/);
    expect(byId["uk-1230"].choices[byId["uk-1230"].a]).toMatch(/room to enter and clear the junction/);
    const taught = questions.flatMap((q) => [q.choices[q.a], q.why]).join(" ").toLowerCase();
    for (const phrase of ["rule 110", "rule 111", "own judgement", "safe gap", "rule 170", "rule 180"]) {
      expect(taught).toContain(phrase);
    }
  });

  it("retires the request-for-priority readings and passes the content checks", () => {
    const taught = questions.flatMap((q) => [q.q, q.choices[q.a], q.why, q.sourceSection]).join(" ").toLowerCase();
    for (const claim of [
      "waiting for you to move",
      "request to be allowed past",
      "signal that they want past",
      "asking you to keep the through route clear",
      "road junctions — rule 185",
      "flashing signals you may well be given",
    ]) expect(taught).not.toContain(claim);
    expect(byId["uk-1230"].why).not.toMatch(/flashing|edgeing/i);
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB give-way road-marking Rule 172 accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const questions = uk.questions.filter((q) => q.concept === "give-way-road-marking");
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const clusterIds = ["uk-239", "uk-857", "uk-858", "uk-1173"];

  it("cites Rule 172 across the whole cluster with original forms and answer positions", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    const expectedForms = { "uk-239": "scenario", "uk-857": "what-next", "uk-858": "multi-step", "uk-1173": "sign-combo" };
    const expectedPositions = { "uk-239": 3, "uk-857": 1, "uk-858": 2, "uk-1173": 2 };
    for (const id of clusterIds) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].cat, id).toBe("markings");
      expect(byId[id].concept, id).toBe("give-way-road-marking");
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe("Road junctions — Rule 172");
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
      expect(byId[id].why, id).toMatch(/Rule 172/);
      expect(byId[id].why, id).toMatch(/may have a ‘Give Way’ sign or a triangle marked on the road/);
      expect(byId[id].why, id).toMatch(/You MUST give way to traffic on the main road/);
      expect(byId[id].why, id).toMatch(/broken white lines across the road/);
    }
    expect(byId["uk-239"].signIds).toEqual(["yield"]);
  });

  it("teaches the sign-or-triangle approach and the broken-line MUST in each correct answer", () => {
    expect(byId["uk-239"].choices[byId["uk-239"].a]).toMatch(/^Give way to traffic on the main road before emerging/);
    expect(byId["uk-239"].choices[byId["uk-239"].a]).toMatch(/broken white lines/);
    // uk-857 asks for the statement that is NOT true: a separate sign is not a precondition.
    expect(byId["uk-857"].choices[byId["uk-857"].a]).toMatch(/^Broken white lines across the road require you to give way only when a separate Give Way sign is also present\.$/);
    expect(byId["uk-857"].choices[2]).toMatch(/^Emerging across broken white lines means giving way to traffic on the main road\.$/);
    expect(byId["uk-858"].choices[byId["uk-858"].a]).toMatch(/^Recognise the Give Way sign or road triangle/);
    expect(byId["uk-858"].choices[byId["uk-858"].a]).toMatch(/give way to traffic on the main road before emerging/);
    expect(byId["uk-1173"].choices[byId["uk-1173"].a]).toBe("Give way to traffic on the main road before emerging across the broken white lines");
  });

  it("retires the sign-only and implicit-priority claims and passes the content checks", () => {
    const allCopy = questions.flatMap((q) => [q.q, ...q.choices, q.why, q.sourceSection]).join(" ").toLowerCase();
    for (const claim of [
      "the sign imposes the duty",
      "markings alone do not manufacture",
      "open-junction rule",
      "only implicit rather than stated",
      "road junctions — rule 97",
    ]) expect(allCopy).not.toContain(claim);
    const taught = questions.flatMap((q) => [q.choices[q.a], q.why]).join(" ").toLowerCase();
    expect(taught).not.toContain("rule 97");
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB narrow-road passing and headlight accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const clusterIds = ["uk-208", "uk-795", "uk-796", "uk-1393"];
  const questions = uk.questions.filter((q) => q.concept === "passing-pedestrian-narrow-road");
  const byId = Object.fromEntries(clusterIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));
  const expectedSections = {
    "uk-208": "Using the road — Rules 163 and 167",
    "uk-795": "Using the road — Rules 163, 166 and 167",
    "uk-796": "Using the road — Rules 163 and 167; Road users requiring extra care — Rule 204",
    "uk-1393": "Using the road — Rules 163, 168 and 169; General rules — Rules 110 to 111",
  };

  it("cites the actual passing and headlight rules across the whole concept", () => {
    expect(questions.map((q) => q.id).sort()).toEqual([...clusterIds].sort());
    const expectedForms = { "uk-208": "multi-step", "uk-795": "scenario", "uk-796": "what-next", "uk-1393": "lane-choice" };
    const expectedPositions = { "uk-208": 0, "uk-795": 2, "uk-796": 3, "uk-1393": 0 };
    for (const id of clusterIds) {
      expect(byId[id], id).toBeTruthy();
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
      expect(byId[id].sourceSection, id).toBe(expectedSections[id]);
    }
    for (const id of ["uk-208", "uk-795", "uk-1393"]) {
      expect(byId[id].sourceSection, id).not.toMatch(/Rule 204/);
    }
    expect(byId["uk-208"].why).toMatch(/Rule 163/);
    expect(byId["uk-208"].why).toMatch(/Rule 167/);
    expect(byId["uk-795"].why).toMatch(/Rule 166/);
    expect(byId["uk-1393"].why).toMatch(/Rule 168/);
    expect(byId["uk-1393"].why).toMatch(/Rule 169/);
    expect(byId["uk-1393"].why).toMatch(/Rules 110 and 111/);
  });

  it("teaches the official clearance, narrow-road and being-overtaken behaviour", () => {
    expect(byId["uk-208"].choices[byId["uk-208"].a]).toMatch(/^Wait behind/);
    expect(byId["uk-208"].choices[byId["uk-208"].a]).toMatch(/road narrows/);
    expect(byId["uk-208"].why).toMatch(/at least 2 metres/);
    expect(byId["uk-208"].why).toMatch(/low speed/);
    expect(byId["uk-795"].choices[byId["uk-795"].a]).toMatch(/^Hold back/);
    expect(byId["uk-795"].why).toMatch(/1.5 metres/);
    expect(byId["uk-795"].why).toMatch(/2 metres/);
    // uk-796 asks for the statement that is NOT true.
    expect(byId["uk-796"].choices[byId["uk-796"].a]).toMatch(/^Rule 204 sets/);
    expect(byId["uk-796"].why).toMatch(/does not set a passing distance/);
    expect(byId["uk-1393"].choices[byId["uk-1393"].a]).toMatch(/^Lane 1/);
    expect(byId["uk-1393"].choices[byId["uk-1393"].a]).toMatch(/steady course/);
    expect(byId["uk-1393"].choices[byId["uk-1393"].a]).toMatch(/only when it is safe/);
    expect(byId["uk-1393"].why).toMatch(/own judgement/);
    expect(byId["uk-1393"].why).toMatch(/proceed carefully/);
  });

  it("retires the invented passing duty and flash-permission teaching and passes content checks", () => {
    const allCopy = questions.flatMap((q) => [q.q, ...q.choices, q.why, q.sourceSection]).join(" ").toLowerCase();
    for (const claim of [
      "the driver who is passed has an obligation",
      "the obligation sits with the driver being passed",
      "left somewhere they can actually be seen",
      "asking you to move over",
    ]) expect(allCopy).not.toContain(claim);
    const taught = questions.flatMap((q) => [q.choices[q.a], q.why]).join(" ").toLowerCase();
    expect(taught).not.toContain("the driver who is passed");
    expect(taught).not.toContain("the obligation sits with the driver being passed");
    expect(byId["uk-1393"].choices[byId["uk-1393"].a]).not.toMatch(/flash.*permission/i);
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB emergency calling guidance accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const numberIds = ["uk-278", "uk-935", "uk-936", "uk-1272"];
  const crashIds = ["uk-166", "uk-711", "uk-712", "uk-1269"];
  const allIds = [...numberIds, ...crashIds];
  const byId = Object.fromEntries(allIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));
  const resilienceSection = "If you can’t access 999 or have phone or broadband Issues";

  it("cites the official emergency guidance across both concepts and the fact card", () => {
    expect(Object.values(byId).every(Boolean)).toBe(true);
    expect(uk.facts.emergencyCall).toContain("999 or 112");
    expect(uk.facts.emergencyCall).toContain("another available network");
    expect(uk.facts.emergencyCall).not.toContain("if the mobile has no signal");
    expect(uk.note).toContain("emergency calling");
    for (const id of numberIds) {
      expect(byId[id].sourceId, id).toBe("uk-emergency-numbers");
      expect(byId[id].sourceSection, id).toBe("Calling for assistance");
    }
    for (const id of crashIds) {
      expect(byId[id].sourceId, id).toBe("uk-emergency-call-resilience");
      expect(byId[id].sourceSection, id).toBe(resilienceSection);
    }
    expect(data.SOURCE_REGISTRY["uk-emergency-numbers"]).toMatchObject({
      jurisdiction: "UK",
      url: "https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers",
      verified: "2026-12-19",
    });
    expect(data.SOURCE_REGISTRY["uk-emergency-call-resilience"]).toMatchObject({
      jurisdiction: "UK",
      url: "https://www.gov.uk/government/publications/communication-providers-how-to-ensure-networks-are-resilient/communication-providers-ensuring-telecom-services-are-resilient",
      verified: "2026-12-19",
    });
    expect(data.CONCEPT_FACT_KEYS["emergency-call-number"]).toEqual(["emergencyCall"]);
    expect(data.CONCEPT_FACT_KEYS["crash-calling-emergency"]).toEqual(["emergencyCall"]);
  });

  it("preserves forms, answer positions and jurisdiction while teaching the official numbers", () => {
    const expectedForms = {
      "uk-166": "multi-step", "uk-711": "scenario", "uk-712": "what-next", "uk-1269": "sign-combo",
      "uk-278": "recall", "uk-935": "scenario", "uk-936": "what-next", "uk-1272": "sign-combo",
    };
    const expectedPositions = {
      "uk-166": 1, "uk-711": 0, "uk-712": 1, "uk-1269": 2,
      "uk-278": 0, "uk-935": 0, "uk-936": 1, "uk-1272": 1,
    };
    for (const id of allIds) {
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
    }
    expect(byId["uk-278"].choices[byId["uk-278"].a]).toBe("999");
    expect(byId["uk-935"].choices[byId["uk-935"].a]).toMatch(/999 or 112/);
    expect(byId["uk-936"].choices[byId["uk-936"].a]).toMatch(/^101 should be used/);
    expect(byId["uk-1272"].choices[byId["uk-1272"].a]).toMatch(/999 or 112/);
    expect(byId["uk-166"].choices[byId["uk-166"].a]).toMatch(/then 112/i);
    expect(byId["uk-711"].choices[byId["uk-711"].a]).toMatch(/another|signal/i);
    expect(byId["uk-712"].choices[byId["uk-712"].a]).toMatch(/guaranteed/i);
    expect(byId["uk-1269"].choices[byId["uk-1269"].a]).toMatch(/999 or 112/);
  });

  it("retires the no-signal guarantee and wrong citations and passes content checks", () => {
    const allCopy = [uk.facts.emergencyCall, ...allIds.flatMap((id) => [byId[id].q, ...byId[id].choices, byId[id].why, byId[id].sourceSection])].join(" ").toLowerCase();
    for (const claim of [
      "if the mobile has no signal",
      "works across networks and from unlocked phones",
      "there is always a number that will get through",
      "general rules — rule 97",
      "accidents — rule 271",
    ]) expect(allCopy).not.toContain(claim);
    expect(byId["uk-1269"].distractors).toEqual({ "3": "uk-vs-us-rule" });
    expect(byId["uk-1272"].distractors).toEqual({ "2": "uk-vs-us-rule" });
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB motor-vehicle document production accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const productionIds = ["uk-217", "uk-218", "uk-384", "uk-385", "uk-813", "uk-814", "uk-815", "uk-816", "uk-1113", "uk-1134"];
  const rule97Ids = ["uk-059", "uk-383", "uk-1114", "uk-1151"];
  const allIds = [...productionIds, ...rule97Ids];
  const byId = Object.fromEntries(allIds.map((id) => [id, uk.questions.find((q) => q.id === id)]));
  const expectedForms = {
    "uk-059": undefined, "uk-217": "recall", "uk-218": "scenario", "uk-383": "recall",
    "uk-384": "scenario", "uk-385": "what-next", "uk-813": "scenario", "uk-814": "what-next",
    "uk-815": "what-next", "uk-816": "multi-step", "uk-1113": "scenario", "uk-1114": "multi-step",
    "uk-1134": "photo", "uk-1151": "photo",
  };
  const expectedPositions = {
    "uk-059": 0, "uk-217": 3, "uk-218": 3, "uk-383": 1, "uk-384": 3, "uk-385": 0,
    "uk-813": 3, "uk-814": 0, "uk-815": 3, "uk-816": 0, "uk-1113": 3, "uk-1114": 0,
    "uk-1134": 3, "uk-1151": 0,
  };

  it("uses the direct Annex 3 source for production and Rule 97 for pre-drive checks", () => {
    expect(Object.values(byId).every(Boolean)).toBe(true);
    for (const id of productionIds) {
      expect(byId[id].sourceId, id).toBe("uk-motor-vehicle-documentation");
      expect(byId[id].sourceSection, id).toBe("Production of documents");
    }
    for (const id of rule97Ids) {
      expect(byId[id].sourceId, id).toBe("uk-highway-code");
      expect(byId[id].sourceSection, id).toBe("Before setting off — Rule 97");
    }
    expect(data.SOURCE_REGISTRY["uk-motor-vehicle-documentation"]).toMatchObject({
      jurisdiction: "UK",
      agency: "Department for Transport",
      url: "https://www.gov.uk/guidance/the-highway-code/annex-3-motor-vehicle-documentation-and-learner-driver-requirements",
      verified: "2026-12-20",
    });
    expect(uk.note).toContain("motor vehicle documentation");
  });

  it("teaches the official production list and the seven-day police-station option", () => {
    for (const id of ["uk-217", "uk-384", "uk-813", "uk-1113"]) {
      const correct = byId[id].choices[byId[id].a];
      expect(correct, id).toMatch(/driving licence/i);
      expect(correct, id).toMatch(/insurance certificate/i);
      expect(correct, id).toMatch(/MOT certificate/i);
      expect(correct, id).not.toMatch(/log book/i);
    }
    for (const id of productionIds) {
      expect(byId[id].why, id).toMatch(/Annex 3/);
      expect(byId[id].why, id).toMatch(/seven days/);
    }
    expect(byId["uk-218"].choices[byId["uk-218"].a]).toMatch(/seven days/);
    expect(byId["uk-816"].choices[byId["uk-816"].a]).toMatch(/seven days/);
    expect(byId["uk-385"].choices[byId["uk-385"].a]).toMatch(/registration certificate \(log book\)/i);
    expect(byId["uk-814"].choices[byId["uk-814"].a]).toMatch(/registration certificate \(log book\)/i);
    expect(byId["uk-815"].choices[byId["uk-815"].a]).toMatch(/log book.*instead/i);
    expect(byId["uk-1114"].choices[byId["uk-1114"].a]).toMatch(/valid licence and insurance.*legal and roadworthy/i);
  });

  it("preserves forms, answer positions and jurisdiction while retiring the invented requirements", () => {
    for (const id of allIds) {
      expect(byId[id].form, id).toBe(expectedForms[id]);
      expect(byId[id].a, id).toBe(expectedPositions[id]);
      expect(byId[id].jurisdiction, id).toEqual(["UK"]);
    }
    expect(byId["uk-383"].why).not.toMatch(/log book/i);
    expect(byId["uk-218"].choices[byId["uk-218"].a]).not.toMatch(/automatically an offence/i);
    expect(byId["uk-1113"].why).not.toMatch(/all four have to be there/i);
    expect(byId["uk-1114"].why).not.toMatch(/each of the four documents has to be checked/i);
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});

describe("GB authorised-roadside signals accuracy", () => {
  const uk = data.STATE_PACKS.UK;
  const concepts = ["directive-to-stop-ambiguity", "escort-signal-understanding"];
  const questions = uk.questions.filter((q) => concepts.includes(q.concept));
  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  const expectedForms = {
    "uk-230": "scenario", "uk-231": "recall", "uk-839": "what-next", "uk-840": "multi-step",
    "uk-841": "scenario", "uk-842": "what-next", "uk-1133": "sign-combo", "uk-1137": "sign-combo",
  };
  const expectedPositions = {
    "uk-230": 2, "uk-231": 3, "uk-839": 1, "uk-840": 2,
    "uk-841": 3, "uk-842": 0, "uk-1133": 2, "uk-1137": 2,
  };
  const expectedSections = {
    "uk-230": "General rules — Rule 105; Signals by authorised persons",
    "uk-231": "General rules — Rules 105, 107 and 108",
    "uk-839": "General rules — Rules 105, 107 and 108",
    "uk-840": "General rules — Rule 105; Signals by authorised persons",
    "uk-841": "General rules — Rule 105",
    "uk-842": "General rules — Rules 105, 107 and 108",
    "uk-1133": "Road junctions — Rule 171; General rules — Rule 105",
    "uk-1137": "General rules — Rule 105; Signals by authorised persons — Police officers",
  };

  it("covers both complete clusters with direct official citations instead of Rule 97", () => {
    expect(questions).toHaveLength(8);
    expect(Object.keys(byId).sort()).toEqual(Object.keys(expectedSections).sort());
    for (const question of questions) {
      expect(question.sourceId, question.id).toBe("uk-highway-code");
      expect(question.sourceSection, question.id).toBe(expectedSections[question.id]);
      expect(question.sourceSection, question.id).not.toMatch(/Rule 97/);
    }
    expect(data.SOURCE_REGISTRY["uk-highway-code"]).toMatchObject({
      jurisdiction: "UK",
      url: "https://www.gov.uk/guidance/the-highway-code",
      sectionKind: "rule",
    });
  });

  it("teaches the distinct Rule 105, 107, 108 and 171 scopes", () => {
    expect(byId["uk-230"].choices[2]).toMatch(/Rule 105.*traffic wardens/i);
    expect(byId["uk-230"].why).toMatch(/police officers, traffic officers, traffic wardens/);
    expect(byId["uk-231"].choices[3]).toMatch(/unclear wave alone.*not one of the authorised signals.*avoid a collision/i);
    expect(byId["uk-839"].choices[0]).toMatch(/Rule 105.*traffic wardens/i);
    expect(byId["uk-839"].choices[2]).toMatch(/Rule 107.*DVSA officers/i);
    expect(byId["uk-839"].choices[3]).toMatch(/Rule 108.*traffic officers.*within their powers/i);
    expect(byId["uk-840"].choices[2]).toMatch(/Obey the signal.*move off only when/i);
    expect(byId["uk-841"].choices[3]).toMatch(/slow or stop if needed to avoid a collision/i);
    expect(byId["uk-842"].choices[1]).toMatch(/Rule 105.*police officers.*traffic wardens/i);
    expect(byId["uk-842"].choices[2]).toMatch(/Rule 107.*DVSA officers/i);
    expect(byId["uk-842"].choices[3]).toMatch(/Rule 108.*traffic officers.*stopping powers/i);
    expect(byId["uk-1133"].choices[2]).toMatch(/Rule 171.*Rule 105.*avoid a collision/i);
    expect(byId["uk-1133"].why).toMatch(/solid white line.*wait for a safe gap/i);
    expect(byId["uk-1137"].choices[2]).toMatch(/Rule 105.*police officers/i);
    expect(byId["uk-1137"].why).toMatch(/Signals by authorised persons/);
  });

  it("preserves forms, answer positions, jurisdiction and curated distractor tags", () => {
    for (const question of questions) {
      expect(question.form, question.id).toBe(expectedForms[question.id]);
      expect(question.a, question.id).toBe(expectedPositions[question.id]);
      expect(question.jurisdiction, question.id).toEqual(["UK"]);
    }
    expect(byId["uk-841"].distractors).toEqual({ "0": "stopping-vs-thinking" });
  });

  it("retires the unsupported gesture rule and passes the content checks", () => {
    const explanations = questions.map((q) => q.why).join(" ").toLowerCase();
    for (const claim of ["unmistakable", "hitchhiker", "same authority as a police officer", "rule 97"]) {
      expect(explanations).not.toContain(claim);
    }
    const scenarioCopy = ["uk-230", "uk-231", "uk-840", "uk-841", "uk-1133", "uk-1137"]
      .flatMap((id) => [byId[id].q, ...byId[id].choices, byId[id].why]).join(" ").toLowerCase();
    expect(scenarioCopy).not.toContain("unmistakable");
    expect(scenarioCopy).not.toContain("hitchhiker");
    const result = runChecks(data);
    expect(result.errors).toEqual([]);
  });
});
