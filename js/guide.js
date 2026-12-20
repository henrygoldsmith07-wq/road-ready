/* Road Ready — jurisdiction-native guide controller. */
"use strict";

(function () {
  function apply({ country }) {
    if (!country) return;
    const scope = country.guide && country.guide.scope;
    const us = document.getElementById("guideUs");
    const gb = document.getElementById("guideGb");
    if (us) us.hidden = scope !== "us";
    if (gb) gb.hidden = scope !== "gb";

    const sub = document.getElementById("guideSubtitle");
    if (sub && country.guide && country.guide.subtitle) sub.textContent = country.guide.subtitle;

    const sourceHint = document.getElementById("guideSourcesHint");
    if (sourceHint && country.guide && country.guide.sourceHint) {
      sourceHint.textContent = country.guide.sourceHint;
    }

    const search = document.getElementById("ruleSearch");
    if (search && country.guide && country.guide.ruleSearchPlaceholder) {
      // Placeholder copy is a hint only: never clear the learner's query.
      search.setAttribute("placeholder", country.guide.ruleSearchPlaceholder);
    }
  }

  window.RoadReadyGuide = { apply };
})();
