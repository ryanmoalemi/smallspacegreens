/* Pure seed-calculator math. No network. No DOM. */
var SSG_G_PER_OZ = 28.349523125;
var SSG_G_PER_LB = 453.59237;
var SSG_REF_AREA = 200;

function ssgFinite(n) {
  return typeof n === "number" && Number.isFinite(n);
}

function ssgCompute(input) {
  var tray = input.tray;
  var length = Number(input.length);
  var width = Number(input.width);
  var unit = input.unit === "cm" ? "cm" : "in";
  var trays = Number(input.trays);
  var crop = input.crop || {};
  var maxSide = unit === "cm" ? 120 : 48;

  if (tray === "custom") {
    if (!ssgFinite(length) || !ssgFinite(width) || length < 0.1 || width < 0.1) {
      return { ok: false, error: "Enter a length and width of at least 0.1 in the selected units." };
    }
    if (length > maxSide || width > maxSide) {
      return { ok: false, error: "That side is outside the supported range (up to 48 inches or 120 cm)." };
    }
  }

  var area;
  var areaLabel;
  if (tray === "10x20") {
    area = 200;
    areaLabel = "10 by 20 inches (200 square inches, nominal)";
  } else if (tray === "10x10") {
    area = 100;
    areaLabel = "10 by 10 inches (100 square inches, nominal)";
  } else if (tray === "5x5") {
    area = 25;
    areaLabel = "5 by 5 inches (25 square inches, nominal)";
  } else if (tray === "custom") {
    var lIn = unit === "cm" ? length / 2.54 : length;
    var wIn = unit === "cm" ? width / 2.54 : width;
    area = lIn * wIn;
    if (!ssgFinite(area) || area <= 0) {
      return { ok: false, error: "Those dimensions do not make a usable area." };
    }
    var unitLabel = unit === "cm" ? "cm" : "inches";
    areaLabel = length + " by " + width + " " + unitLabel + " (" + ssgFormatArea(area) + " square inches)";
  } else {
    return { ok: false, error: "Choose a tray size." };
  }

  if (!ssgFinite(trays) || trays < 1 || Math.floor(trays) !== trays) {
    return { ok: false, error: "Enter a whole number of trays, at least 1." };
  }
  if (trays > 200) {
    return { ok: false, error: "This calculator supports up to 200 trays at a time." };
  }

  var rate = ssgRate(crop, input);
  if (!rate.ok) return rate;

  var factor = area / SSG_REF_AREA;
  var perLow = rate.low * factor;
  var perHigh = rate.high * factor;
  if (!ssgFinite(perLow) || !ssgFinite(perHigh)) {
    return { ok: false, error: "That combination is too large to calculate. Use a smaller tray or fewer trays." };
  }

  var priceMode = input.priceMode || "unit";
  var cost = null;
  if (priceMode === "package") {
    var packPrice = input.packagePrice === "" || input.packagePrice == null ? null : Number(input.packagePrice);
    var packGrams = input.packageGrams === "" || input.packageGrams == null ? null : Number(input.packageGrams);
    if (packPrice == null && packGrams == null) {
      cost = { kind: "blank" };
    } else if (!ssgFinite(packPrice) || packPrice < 0 || packPrice > 10000) {
      return { ok: false, error: "Enter a package price of zero or a positive number up to 10000." };
    } else if (!ssgFinite(packGrams) || packGrams < 0.1 || packGrams > 50000) {
      return { ok: false, error: "Enter a package weight from 0.1 to 50000 grams." };
    } else {
      cost = ssgPackageCost(perLow, perHigh, trays, packPrice, packGrams);
    }
  } else {
    var raw = input.price;
    if (raw === "" || raw == null) {
      cost = { kind: "blank" };
    } else {
      var price = Number(raw);
      if (!ssgFinite(price) || price < 0 || price > 10000) {
        return { ok: false, error: "Enter a seed price of zero or a positive number up to 10000." };
      }
      var priceUnit = input.priceUnit === "oz" || input.priceUnit === "kg" ? input.priceUnit : "lb";
      cost = {
        kind: "unit",
        priceUnit: priceUnit,
        perLow: ssgUnitCost(perLow, price, priceUnit),
        perHigh: ssgUnitCost(perHigh, price, priceUnit),
        totalLow: ssgUnitCost(perLow * trays, price, priceUnit),
        totalHigh: ssgUnitCost(perHigh * trays, price, priceUnit)
      };
    }
  }

  return {
    ok: true,
    area: area,
    areaLabel: areaLabel,
    trays: trays,
    perLow: perLow,
    perHigh: perHigh,
    totalLow: perLow * trays,
    totalHigh: perHigh * trays,
    rateNote: rate.note,
    evidence: rate.evidence,
    generic: !!rate.generic,
    cost: cost
  };
}

function ssgRate(crop, input) {
  if (crop.needsRate) {
    if (!input.useExample && (input.userLow === "" || input.userLow == null)) {
      return {
        ok: false,
        error: "This crop has no crop-specific gram rate in the Utah State table. Enter your own grams per 10 by 20 inch tray, or choose the labeled Maryland setup."
      };
    }
    var low = input.useExample ? 10 : Number(input.userLow);
    var high = input.useExample ? 15 : (input.userHigh === "" || input.userHigh == null ? low : Number(input.userHigh));
    if (!ssgFinite(low) || !ssgFinite(high) || low < 0.1 || high < 0.1 || low > 500 || high > 500) {
      return { ok: false, error: "Enter a sowing rate from 0.1 to 500 grams per 10 by 20 inch tray." };
    }
    if (high < low) {
      var swap = low;
      low = high;
      high = swap;
    }
    return {
      ok: true,
      low: low,
      high: high,
      generic: true,
      evidence: input.useExample ? "general-example" : "user-entered",
      note: input.useExample
        ? "You chose the University of Maryland Extension sample broadcast of about 10 to 15 g per 10 by 20 inch flat. That band is not a weighed rate for this crop."
        : "You entered this rate. It is not a crop-specific figure from the Utah State table."
    };
  }
  if (ssgFinite(crop.grams)) {
    return {
      ok: true,
      low: crop.grams,
      high: crop.grams,
      generic: false,
      evidence: "crop-rate",
      note: crop.source || ""
    };
  }
  return { ok: false, error: "Choose a crop." };
}

function ssgUnitCost(grams, price, unit) {
  if (unit === "lb") return (grams / SSG_G_PER_LB) * price;
  if (unit === "oz") return (grams / SSG_G_PER_OZ) * price;
  return (grams / 1000) * price;
}

function ssgPackageCost(perLow, perHigh, trays, price, packGrams) {
  function scenario(per) {
    var needed = per * trays;
    var complete = Math.floor(packGrams / per + 1e-12);
    var packages = Math.ceil(needed / packGrams - 1e-12);
    if (!ssgFinite(packages) || packages < 1) packages = 1;
    var leftover = Math.max(0, packages * packGrams - needed);
    return {
      needed: needed,
      completeTrays: complete,
      packages: packages,
      leftover: leftover,
      consumed: (needed / packGrams) * price,
      checkout: packages * price
    };
  }
  return { kind: "package", low: scenario(perLow), high: scenario(perHigh), packGrams: packGrams, price: price };
}

function ssgFormatArea(n) {
  if (!ssgFinite(n)) return "";
  if (n > 0 && n < 0.01) return "< 0.01";
  var digits = n >= 100 ? 0 : n >= 1 ? 2 : 3;
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

function ssgFormatGrams(n) {
  if (!ssgFinite(n)) return "";
  if (n > 0 && n < 0.01) return "< 0.01 g";
  var digits = n >= 100 ? 1 : n >= 10 ? 2 : 3;
  var text = n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  if (text === "0" && n > 0) return "< 0.01 g";
  return text + " g";
}

// Smallest listed package that covers several sowings (SSG_MIN_SOWINGS) and the whole batch
// at the higher rate. Falls back to the smallest that covers the batch, then to the largest.
// sizes: [{label, grams, ...}] sorted small to large. Returns null when nothing is listed.
var SSG_MIN_SOWINGS = 3;
function ssgPickPackage(sizes, perTray, batch, amazon) {
  if (!sizes || !sizes.length || !ssgFinite(perTray) || perTray <= 0) return null;
  function smallestAtLeast(grams) {
    for (var i = 0; i < sizes.length; i++) if (sizes[i].grams >= grams) return sizes[i];
    return null;
  }
  var wanted = smallestAtLeast(Math.max(batch, perTray * SSG_MIN_SOWINGS)) || smallestAtLeast(batch) || sizes[sizes.length - 1];
  var pick = wanted;
  var merchant = "trueleaf";
  // Never recommend a size marked out of stock at the last True Leaf check.
  // First choice: an in-stock Amazon offer of the closest quantity to that size.
  // Otherwise fall back to the next smaller in-stock True Leaf size, else the next larger one.
  if (pick.inStock === false) {
    var best = null;
    (amazon || []).forEach(function (offer) {
      if (offer.inStock === false || !(offer.grams > 0)) return;
      var gap = Math.abs(Math.log(offer.grams / wanted.grams));
      if (!best || gap < best.gap - 1e-9 || (Math.abs(gap - best.gap) < 1e-9 && offer.grams > best.offer.grams)) best = { offer: offer, gap: gap };
    });
    if (best) {
      pick = best.offer;
      merchant = "amazon";
    } else {
      var at = sizes.indexOf(pick);
      var alt = null;
      for (var k = at - 1; k >= 0 && !alt; k--) if (sizes[k].inStock !== false) alt = sizes[k];
      for (var m = at + 1; m < sizes.length && !alt; m++) if (sizes[m].inStock !== false) alt = sizes[m];
      if (!alt) return null;
      pick = alt;
    }
  }
  var covers = pick.grams >= batch;
  var smaller = [];
  var stopAt = merchant === "amazon" ? wanted : pick;
  for (var j = 0; j < sizes.length && sizes[j] !== stopAt; j++) smaller.push(sizes[j]);
  return {
    size: pick,
    merchant: merchant,
    replaced: pick !== wanted ? wanted : null,
    sowings: Math.floor(pick.grams / perTray + 1e-9),
    coversBatch: covers,
    smallerShort: smaller.filter(function (s) { return s.grams < perTray; })
  };
}

window.SSG_CROPS = {"radish": {"name": "Radish", "source": "Utah State University Extension, 42 g per 1020 tray.", "note": "No presoak in the Utah State table. Covered about 1 to 2 days. Harvest about 8 to 12 days. Mississippi State University Extension gives a volume measure of 2 to 3 tablespoons of radish seed per 10 by 20 inch tray, which is a different way of measuring the same job.", "grams": 42}, "pea": {"name": "Pea", "source": "Utah State University Extension, 150 g per 1020 tray.", "note": "Utah State presoaks pea seed about 6 hours. University of Maryland Extension lists pea among seeds often soaked 6 to 12 hours. Covered about 3 days. Harvest about 8 to 10 days.", "grams": 150}, "sunflower": {"name": "Sunflower", "source": "Utah State University Extension, 48 g per 1020 tray.", "note": "Utah State presoaks sunflower about 12 hours. Covered about 3 days. Harvest about 9 to 10 days. Penn State Extension recommends weight on sunflower seed during germination so hulls release from the cotyledons.", "grams": 48}, "broccoli": {"name": "Broccoli", "source": "Utah State University Extension, 28 g per 1020 tray.", "note": "No presoak in the Utah State table. Covered about 2 to 4 days. Harvest about 8 to 12 days.", "grams": 28}, "kale": {"name": "Kale", "source": "Utah State University Extension, 28 g per 1020 tray.", "note": "No presoak in the Utah State table. Covered about 1 to 2 days. Harvest about 8 to 12 days.", "grams": 28}, "arugula": {"name": "Arugula", "source": "Utah State University Extension, 10 g per 1020 tray.", "note": "No presoak in the Utah State table. Covered about 1 to 2 days. Harvest about 6 to 8 days.", "grams": 10}, "cilantro": {"name": "Cilantro", "source": "Utah State University Extension, 28 g per 1020 tray.", "note": "Utah State lists no presoak. University of Maryland Extension includes cilantro among seeds that may be soaked 6 to 12 hours. Covered about 7 to 14 days. Harvest about 21 to 28 days.", "grams": 28}, "basil": {"name": "Basil", "source": "Utah State University Extension, 28 g per 1020 tray.", "note": "No presoak in the Utah State table. Covered about 4 to 7 days. Harvest about 12 to 16 days.", "grams": 28}, "rutabaga": {"name": "Rutabaga", "source": "Utah State University Extension, 28 g per 1020 tray.", "note": "No presoak in the Utah State table. Covered about 1 to 2 days. Harvest about 8 to 12 days.", "grams": 28}, "mustard": {"name": "Mustard", "source": "No crop-specific gram rate was published in the Utah State table. This band is the University of Maryland Extension sample broadcast of about 10 to 15 g (about 1 tablespoon) per 10 by 20 inch flat. It is not a mustard-only weighed rate.", "note": "Mustard is a small brassica seed. Mississippi State University Extension groups mustard with crops often ready about 10 to 15 days after sowing. Treat 10 to 15 g as a starting band for a nominal 10 by 20 inch flat, then adjust the next tray.", "needsRate": true}, "beet": {"name": "Beet", "source": "No crop-specific gram rate was published in the Utah State table. This band is the University of Maryland Extension sample broadcast of about 10 to 15 g per 10 by 20 inch flat. Beet is listed in that publication's seed-count tables, not as its own weighed tray rate.", "note": "University of Maryland Extension lists beet among seeds that may be soaked 6 to 12 hours. Illinois Extension groups beet with slower-to-germinate choices. Mississippi State University Extension groups beets at about 16 to 25 days.", "needsRate": true}, "amaranth": {"name": "Amaranth", "source": "No crop-specific gram rate was published in the Utah State table. This band is the University of Maryland Extension sample broadcast of about 10 to 15 g per 10 by 20 inch flat. Amaranth is named as a suitable crop there, not given its own gram rate.", "note": "Illinois Extension groups amaranth with slower-to-germinate choices. Mississippi State University Extension groups red amaranth at about 16 to 25 days. The 10 to 15 g band is a general small-seed starting point, not an amaranth trial result.", "needsRate": true}};
window.SSG_PACKS = {"radish": {"product": "Organic Rambo Radish microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": "Dec 9, 2026", "sizes": [{"label": "4 g packet", "unit": "g", "inStock": true, "grams": 4.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fradish-rambo-seeds%3Fvariant%3D31963540095091"}, {"label": "4 oz", "unit": "oz", "inStock": false, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fradish-rambo-seeds%3Fvariant%3D39483221192"}, {"label": "1 lb", "unit": "lb", "inStock": false, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fradish-rambo-seeds%3Fvariant%3D39483221256"}, {"label": "5 lb", "unit": "lb", "inStock": false, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fradish-rambo-seeds%3Fvariant%3D39483221320"}, {"label": "25 lb", "unit": "lb", "inStock": false, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fradish-rambo-seeds%3Fvariant%3D39483221448"}], "amazon": [{"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.amazon.com/dp/B00II6012A?tag=smallspaceg04-20", "title": "Todd's Seeds Rambo radish microgreen seed, 1 lb", "match": "Same variety (Rambo), sold as radish microgreen seed. 1 lb bag. A 5 lb Rambo listing was not in stock on Dec 9, 2026.", "imageEmbed": "https://m.media-amazon.com/images/I/81YJXYWG-ML._AC_SL1500_.jpg"}, {"label": "16 oz", "unit": "oz", "inStock": false, "grams": 453.6, "url": "https://www.amazon.com/dp/B08V1ZMGFX?tag=smallspaceg04-20", "title": "Country Creek Rambo radish seed, 16 oz", "match": "Same variety (Rambo). Same quantity as True Leaf's 1 lb. Listing unavailable on Dec 17, 2026.", "imageEmbed": null}], "photo": {"src": "/assets/photos/thumbs/radish-seeds-hugowolf.jpg", "alt": "Loose brown radish seeds on a white background.", "credit": "/photo-credits/#radish-seeds-hugowolf", "author": "Hugowolf", "license": "CC BY 3.0 Unported"}}, "pea": {"product": "Dun Pea microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fdun-pea-seeds%3Fvariant%3D38827792328"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fdun-pea-seeds%3Fvariant%3D38827792392"}, {"label": "25 lb", "unit": "lb", "inStock": false, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fdun-pea-seeds%3Fvariant%3D38827792456"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/pea-shoots-lufa.jpg", "alt": "Pea shoots growing in long greenhouse trays.", "credit": "/photo-credits/#pea-shoots-lufa", "author": "Lufa Farms", "license": "CC BY-SA 2.0"}}, "sunflower": {"product": "Black Oil Sunflower microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "5 g packet", "unit": "g", "inStock": true, "grams": 5.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fsunflower-black-oil-microgreens-seeds%3Fvariant%3D31753024405619"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fsunflower-black-oil-microgreens-seeds%3Fvariant%3D31753010872435"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fsunflower-black-oil-microgreens-seeds%3Fvariant%3D31752991473779"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fsunflower-black-oil-microgreens-seeds%3Fvariant%3D31752991506547"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fsunflower-black-oil-microgreens-seeds%3Fvariant%3D31752991539315"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/sunflower-small-tray.jpg", "alt": "Sunflower microgreens in a small clear growing tray.", "credit": "/photo-credits/#sunflower-small-tray", "author": "Pannet", "license": "CC BY 4.0"}}, "broccoli": {"product": "Waltham 29 Broccoli microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "1 oz", "unit": "oz", "inStock": true, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbroccoli-waltham-29-microgreens-seeds%3Fvariant%3D46365822152"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbroccoli-waltham-29-microgreens-seeds%3Fvariant%3D46365822344"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbroccoli-waltham-29-microgreens-seeds%3Fvariant%3D46365822472"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbroccoli-waltham-29-microgreens-seeds%3Fvariant%3D46365822728"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbroccoli-waltham-29-microgreens-seeds%3Fvariant%3D46365822792"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/trays-broccoli-radish.jpg", "alt": "Broccoli and radish microgreens growing in two black trays.", "credit": "/photo-credits/#trays-broccoli-radish", "author": "Teogenesis", "license": "CC BY-SA 4.0"}}, "kale": {"product": "Red Russian Kale microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "1 oz", "unit": "oz", "inStock": true, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fkale-red-russian-microgreens-seeds%3Fvariant%3D46592014600"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fkale-red-russian-microgreens-seeds%3Fvariant%3D46592014664"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fkale-red-russian-microgreens-seeds%3Fvariant%3D46592014728"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fkale-red-russian-microgreens-seeds%3Fvariant%3D46592014792"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fkale-red-russian-microgreens-seeds%3Fvariant%3D46592014856"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/crop-kale.jpg", "alt": "Mature curly kale leaves growing in a garden.", "credit": "/photo-credits/#crop-kale", "author": "Rasbak", "license": "CC BY-SA 3.0"}}, "arugula": {"product": "Slow Bolt Arugula microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 18, 2026", "amazonDate": "Dec 9, 2026", "sizes": [{"label": "1 oz", "unit": "oz", "inStock": true, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Farugula-slow-bolt-microgreens-seeds%3Fvariant%3D45198169160"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Farugula-slow-bolt-microgreens-seeds%3Fvariant%3D45198169224"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Farugula-slow-bolt-microgreens-seeds%3Fvariant%3D45198169288"}, {"label": "5 lb", "unit": "lb", "inStock": false, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Farugula-slow-bolt-microgreens-seeds%3Fvariant%3D45198169352"}, {"label": "25 lb", "unit": "lb", "inStock": false, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Farugula-slow-bolt-microgreens-seeds%3Fvariant%3D45198169416"}], "amazon": [{"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.amazon.com/dp/B0833D25Y5?tag=smallspaceg04-20", "title": "Country Creek arugula microgreen seed, 5 lb", "match": "Arugula for microgreens; the listing does not name Slow Bolt. Same quantity as True Leaf's 5 lb.", "imageEmbed": null}], "photo": {"src": "/assets/photos/thumbs/crop-arugula.jpg", "alt": "A mature arugula plant growing outdoors.", "credit": "/photo-credits/#crop-arugula", "author": "Eric Bear Albrecht", "license": "Public domain"}}, "cilantro": {"product": "Leisure Split Cilantro microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "1 oz", "unit": "oz", "inStock": true, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fcilantro-seeds-leisure-splits-microgreens-seeds%3Fvariant%3D18650820149363"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fcilantro-seeds-leisure-splits-microgreens-seeds%3Fvariant%3D18650820182131"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fcilantro-seeds-leisure-splits-microgreens-seeds%3Fvariant%3D18650820214899"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fcilantro-seeds-leisure-splits-microgreens-seeds%3Fvariant%3D18650820247667"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fcilantro-seeds-leisure-splits-microgreens-seeds%3Fvariant%3D18650820280435"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/crop-cilantro.jpg", "alt": "A bunch of freshly harvested cilantro leaves and stems.", "credit": "/photo-credits/#crop-cilantro", "author": "Miansari66", "license": "Public domain"}}, "basil": {"product": "Genovese Basil microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "1 oz", "unit": "oz", "inStock": true, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbasil-genovese-microgreens-seeds%3Fvariant%3D45197500168"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbasil-genovese-microgreens-seeds%3Fvariant%3D45197500232"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbasil-genovese-microgreens-seeds%3Fvariant%3D45197500296"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbasil-genovese-microgreens-seeds%3Fvariant%3D45197500360"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbasil-genovese-microgreens-seeds%3Fvariant%3D45197500424"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/basil-by-window.jpg", "alt": "Young basil seedlings growing in a pot beside a window.", "credit": "/photo-credits/#basil-by-window", "author": "Jon Eben Field", "license": "CC BY 2.0"}}, "rutabaga": {"product": "American Purple Top Rutabaga microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "1 oz", "unit": "oz", "inStock": true, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Frutabaga-american-purple-top-microgreens-seeds%3Fvariant%3D39365860360307"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Frutabaga-american-purple-top-microgreens-seeds%3Fvariant%3D46593645512"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Frutabaga-american-purple-top-microgreens-seeds%3Fvariant%3D46593645576"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Frutabaga-american-purple-top-microgreens-seeds%3Fvariant%3D46593645640"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Frutabaga-american-purple-top-microgreens-seeds%3Fvariant%3D46593645704"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/crop-rutabaga.jpg", "alt": "Harvested rutabaga roots with their green leaves attached.", "credit": "/photo-credits/#crop-rutabaga", "author": "Seedambassadors", "license": "CC BY-SA 3.0"}}, "mustard": {"product": "Green Mustard microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "1 oz", "unit": "oz", "inStock": true, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fgreen-mustard-microgreens-seeds%3Fvariant%3D31865074024563"}, {"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fgreen-mustard-microgreens-seeds%3Fvariant%3D31865074057331"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fgreen-mustard-microgreens-seeds%3Fvariant%3D31865074090099"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fgreen-mustard-microgreens-seeds%3Fvariant%3D31865074122867"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fgreen-mustard-microgreens-seeds%3Fvariant%3D31865074155635"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/crop-mustard.jpg", "alt": "Broad green leaves of a mature mustard plant.", "credit": "/photo-credits/#crop-mustard", "author": "মৌচুমী", "license": "CC BY-SA 3.0"}}, "beet": {"product": "Detroit Dark Red beet microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 9, 2026", "amazonDate": null, "sizes": [{"label": "4 oz", "unit": "oz", "inStock": true, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbeet-detroit-dark-red-microgreens-seeds%3Fvariant%3D45187194376"}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbeet-detroit-dark-red-microgreens-seeds%3Fvariant%3D45187194440"}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbeet-detroit-dark-red-microgreens-seeds%3Fvariant%3D45187194504"}, {"label": "25 lb", "unit": "lb", "inStock": true, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fbeet-detroit-dark-red-microgreens-seeds%3Fvariant%3D45187194568"}], "amazon": [], "photo": {"src": "/assets/photos/thumbs/crop-beet.jpg", "alt": "Harvested dark red beets with purple stems and leaves.", "credit": "/photo-credits/#crop-beet", "author": "BriannaWalther", "license": "CC BY-SA 3.0"}}, "amaranth": {"product": "All Red Leaf amaranth microgreens seed", "checked": "2026-11-10", "stockDate": "Dec 17, 2026", "amazonDate": "Dec 9, 2026", "sizes": [{"label": "1 oz", "unit": "oz", "inStock": false, "grams": 28.3, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Famaranth-seeds-all-red-leaf-microgreens-seeds%3Fvariant%3D40961686044787"}, {"label": "4 oz", "unit": "oz", "inStock": false, "grams": 113.4, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Famaranth-seeds-all-red-leaf-microgreens-seeds%3Fvariant%3D40961686077555"}, {"label": "1 lb", "unit": "lb", "inStock": false, "grams": 453.6, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Famaranth-seeds-all-red-leaf-microgreens-seeds%3Fvariant%3D40961686110323"}, {"label": "5 lb", "unit": "lb", "inStock": false, "grams": 2268.0, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Famaranth-seeds-all-red-leaf-microgreens-seeds%3Fvariant%3D40961686143091"}, {"label": "25 lb", "unit": "lb", "inStock": false, "grams": 11339.8, "url": "https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Famaranth-seeds-all-red-leaf-microgreens-seeds%3Fvariant%3D40961686175859"}], "amazon": [{"label": "0.25 lb", "unit": "lb", "inStock": true, "grams": 113.4, "url": "https://www.amazon.com/dp/B00YDBJ9W2?tag=smallspaceg04-20", "title": "Mountain Valley Seed Co Red Garnet amaranth microgreens seed, 0.25 lb", "match": "Red amaranth (Red Garnet, not All Red Leaf). Same quantity as True Leaf's 4 oz.", "imageEmbed": null}, {"label": "1 lb", "unit": "lb", "inStock": true, "grams": 453.6, "url": "https://www.amazon.com/dp/B00YDBJAYE?tag=smallspaceg04-20", "title": "Mountain Valley Seed Co Red Garnet amaranth microgreens seed, 1 lb", "match": "Red amaranth (Red Garnet, not All Red Leaf). Same quantity as True Leaf's 1 lb.", "imageEmbed": null}, {"label": "5 lb", "unit": "lb", "inStock": true, "grams": 2268.0, "url": "https://www.amazon.com/dp/B00YDBJ9FE?tag=smallspaceg04-20", "title": "Mountain Valley Seed Co Red Garnet amaranth microgreens seed, 5 lb", "match": "Red amaranth (Red Garnet, not All Red Leaf). Same quantity as True Leaf's 5 lb. Closest for True Leaf's 25 lb too.", "imageEmbed": null}], "photo": {"src": "/assets/photos/thumbs/crop-amaranth-microgreens.jpg", "alt": "Red-stemmed amaranth microgreens with small seed leaves.", "credit": "/photo-credits/#crop-amaranth-microgreens", "author": "USDA", "license": "Public domain"}}};
(function () {
  "use strict";

  var form = document.getElementById("calc-form");
  var out = document.getElementById("calc-results");
  var summary = document.getElementById("calc-summary");
  var customBox = document.getElementById("custom-dims");
  var rateBox = document.getElementById("rate-box");
  var unitPriceBox = document.getElementById("unit-price-fields");
  var packagePriceBox = document.getElementById("package-price-fields");
  var copyBtn = document.getElementById("copy-result");
  var printBtn = document.getElementById("print-result");
  var actionStatus = document.getElementById("calc-action-status");
  var copyFallback = document.getElementById("calc-copy-fallback");
  if (!form || !out || !summary || typeof ssgCompute !== "function") return;

  var CROPS = window.SSG_CROPS || {};
  var lastResult = null;
  var lastState = null;

  function selectedTray() {
    var picked = form.querySelector('input[name="tray"]:checked');
    return picked ? picked.value : "10x20";
  }

  function setHidden(box, hidden) {
    if (!box) return;
    box.hidden = hidden;
    var inputs = box.querySelectorAll("input, select, button");
    for (var i = 0; i < inputs.length; i++) inputs[i].disabled = hidden;
  }

  function crop() {
    return CROPS[form.crop.value] || {};
  }

  function readState() {
    return {
      tray: selectedTray(),
      length: form.sideLength.value,
      width: form.sideWidth.value,
      unit: form.unit.value,
      trays: form.trays.value,
      crop: crop(),
      useExample: form.useExample.value === "1",
      userLow: form.userLow.value,
      userHigh: form.userHigh.value,
      priceMode: form.priceMode.value,
      price: form.price.value,
      priceUnit: form.priceUnit.value,
      packagePrice: form.packagePrice.value,
      packageGrams: form.packageGrams.value
    };
  }

  function money(n) {
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function evidenceLabel(result) {
    return result.evidence === "crop-rate"
      ? "Published crop rate"
      : result.evidence === "general-example"
        ? "General Maryland rate, not a crop-specific rate"
        : "Your rate, not a published crop rate";
  }

  function pair(low, high, formatter) {
    if (Math.abs(low - high) < 1e-9) return formatter(low);
    return formatter(low) + " to " + formatter(high);
  }

  function scenarioBlock(label, scene) {
    return (
      "<h3>" + label + "</h3>" +
      "<p class='stat'>Dry seed for this batch: <strong>" + ssgFormatGrams(scene.needed) + "</strong></p>" +
      "<p class='stat'>Complete trays one package can fill at this rate: <strong>" + scene.completeTrays + "</strong></p>" +
      "<p class='stat'>Packages to buy for this batch: <strong>" + scene.packages + "</strong></p>" +
      "<p class='stat'>Seed left after this batch: <strong>" + ssgFormatGrams(scene.leftover) + "</strong></p>" +
      "<p class='stat'>Consumed seed cost: <strong>" + money(scene.consumed) + "</strong></p>" +
      "<p class='stat'>Checkout spend for whole packages: <strong>" + money(scene.checkout) + "</strong></p>"
    );
  }

  function render(result) {
    [copyBtn, printBtn].forEach(function (button) {
      if (button) button.disabled = !result.ok;
    });
    if (!result.ok) {
      summary.textContent = result.error;
      out.innerHTML = '<p class="eyebrow">Your seed estimate</p><h2>Check your inputs</h2><p class="error">' + escapeHtml(result.error) + "</p>";
      return;
    }
    var weight = pair(result.perLow, result.perHigh, ssgFormatGrams);
    var ounces = pair(result.perLow / SSG_G_PER_OZ, result.perHigh / SSG_G_PER_OZ, function (n) {
      if (n > 0 && n < 0.01) return "< 0.01 oz";
      return n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " oz";
    });
    var total = pair(result.totalLow, result.totalHigh, ssgFormatGrams);
    var evidence = evidenceLabel(result);
    summary.textContent = crop().name + ": seed per tray " + weight + ". Total " + total + ". " + evidence + ".";

    var costHtml = "<p>Leave the price blank if you only want weight.</p>";
    if (result.cost.kind === "unit") {
      var unitName = result.cost.priceUnit === "lb" ? "pound" : result.cost.priceUnit === "oz" ? "ounce" : "kilogram";
      costHtml =
        "<p class='stat'>Approximate seed cost per tray: <strong>" + pair(result.cost.perLow, result.cost.perHigh, money) + "</strong></p>" +
        "<p class='stat'>Approximate seed cost for " + result.trays + " tray" + (result.trays === 1 ? "" : "s") + ": <strong>" + pair(result.cost.totalLow, result.cost.totalHigh, money) + "</strong></p>" +
        "<p>This is consumed seed cost at your price per " + unitName + ". It is not the cash to buy a whole bag, and it leaves out trays, mix, and a lamp.</p>";
    } else if (result.cost.kind === "package") {
      var same = Math.abs(result.perLow - result.perHigh) < 1e-9;
      costHtml = "<p>Package math uses your bag price and bag weight. Consumed cost is the seed this batch uses. Checkout spend is the whole packages you would buy. Leftover amounts are for that scenario only, not a minimum and maximum of all possible leftovers.</p>";
      costHtml += scenarioBlock(same ? "This rate" : "Lower rate scenario", result.cost.low);
      if (!same) costHtml += scenarioBlock("Higher rate scenario", result.cost.high);
    }

    var seedLinks = {
      radish: ["https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fradish-rambo-seeds", "See radish seed"],
      pea: ["https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fproducts%2Fdun-pea-seeds", "See pea seed"]
    };
    var seedOffer = seedLinks[form.crop.value] || ["https://www.awin1.com/cread.php?awinmid=124042&awinaffid=3149328&ued=https%3A%2F%2Ftrueleafmarket.com%2Fcollections%2Fmicro-greens-planting-seed", "Browse microgreen seeds"];
    out.innerHTML =
      "<p class='eyebrow'>Your seed estimate</p><h2>" + escapeHtml(crop().name) + "</h2>" +
      "<div class='result-metrics'><div class='result-metric'><span>Dry seed per tray</span><strong>" + escapeHtml(weight) + "</strong><span>" + escapeHtml(ounces) + "</span></div>" +
      "<div class='result-metric'><span>For " + result.trays + " tray" + (result.trays === 1 ? "" : "s") + "</span><strong>" + escapeHtml(total) + "</strong><span>Total dry seed</span></div></div>" +
      "<p class='result-evidence'>" + escapeHtml(evidence) + "</p>" +
      "<div class='result-cost'><h3>Seed-only cost</h3>" + costHtml + "</div>" +
      "<p class='result-area'>" + escapeHtml(result.areaLabel) + "</p>" +
      "<details class='result-method'><summary>Rate and assumptions</summary><p>" + escapeHtml(result.rateNote) + "</p>" +
      "<p>Seed weight scales by tray area. Nominal outer dimensions may differ from the inner growing floor. This estimate does not adjust for germination or predict yield.</p>" +
      (crop().note ? "<p>" + escapeHtml(crop().note) + "</p>" : "") + "</details>" +
      packageHtml(result, seedOffer) +
      "<div class='cta-row result-next-actions'><a class='button' href='" + supplyListHref() + "'>Build my supply list</a><a href='/guides/microgreens-kit-vs-diy-cost/#cost-comparison'>Compare setup costs</a></div>" +
      "<p class='next-action'><a href='/guides/microgreens-seed-density-per-tray/'>How these rates were chosen</a></p>";
  }

  function gramsLabel(n) {
    return "about " + Math.round(n).toLocaleString("en-US") + " g";
  }

  // Which listed size covers this batch, shown before the click. True Leaf first; a matching
  // Amazon offer only when the True Leaf size is out of stock at the last check.
  function packagePhoto(packs, choice) {
    var embed = choice.merchant === "amazon" ? choice.size.imageEmbed : null;
    if (embed) {
      // Amazon-served product image, never rehosted. Set per offer in trueleaf-packages.json (image_embed).
      return "<figure class='result-pack-photo'><img src='" + escapeHtml(embed) + "' alt='" + escapeHtml(choice.size.title) + "' width='96' height='96' loading='lazy' decoding='async'></figure>";
    }
    var photo = packs.photo;
    if (!photo) return "";
    return "<figure class='result-pack-photo'><img src='" + escapeHtml(photo.src) + "' alt='" + escapeHtml(photo.alt) + "' width='96' height='96' loading='lazy' decoding='async'></figure>";
  }

  function packageCredit(packs, choice) {
    var photo = packs.photo;
    if (!photo || (choice.merchant === "amazon" && choice.size.imageEmbed)) return "";
    var license = photo.license ? ", " + photo.license : "";
    return (
      "<p class='photo-credit credit-line result-pack-credit' title='" + escapeHtml("Photo by " + photo.author + license + ". Full credit on the Photo credits page.") + "'>" +
      "Photo: <a href='" + escapeHtml(photo.credit) + "'>" + escapeHtml(photo.author) + "</a></p>"
    );
  }

  function rateUsed(result, perTray) {
    if (!crop().needsRate) return "";
    var which = result.evidence === "general-example"
      ? "Sized with the Maryland setup rate, using its upper end of " + perTray + " per tray."
      : Math.abs(result.perLow - result.perHigh) < 1e-9
        ? "Sized with your rate, " + perTray + " per tray."
        : "Sized with the upper end of your rate, " + perTray + " per tray.";
    return "<p class='result-pack-rate'>" + escapeHtml(which) + "</p>";
  }

  function packageHtml(result, seedOffer) {
    var fallback = "<p class='result-seed'><a href='" + seedOffer[0] + "' rel='sponsored nofollow' target='_blank'>" + seedOffer[1] + "</a></p>";
    var packs = (window.SSG_PACKS || {})[form.crop.value];
    if (!packs || typeof ssgPickPackage !== "function") return fallback;
    var choice = ssgPickPackage(packs.sizes, result.perHigh, result.totalHigh, packs.amazon);
    if (!choice) return fallback;
    var size = choice.size;
    var amazon = choice.merchant === "amazon";
    var perTray = ssgFormatGrams(result.perHigh);
    var line = size.unit === "g" ? size.label : size.label + " (" + gramsLabel(size.grams) + ")";
    var largest = amazon ? packs.amazon[packs.amazon.length - 1] : packs.sizes[packs.sizes.length - 1];
    var bags = choice.sowings === 1 ? "" : "s";
    var cover = choice.coversBatch
      ? "At " + perTray + " per tray, that is about " + choice.sowings + " sowing" + bags + "."
      : (size === largest ? "The largest listed size. " : "") + "At " + perTray + " per tray, that is about " + choice.sowings + " sowing" + bags + ", so this batch needs more than one bag.";
    // No packet sentence on Amazon picks or on radish (Ryan, Nov 10, 2026).
    var short = choice.smallerShort.length && !amazon && form.crop.value !== "radish"
      ? " The True Leaf " + choice.smallerShort.map(function (s) { return s.label; }).join(" and ") + " is less than one tray at this rate."
      : "";
    var sizes = packs.sizes.map(function (s) { return s.label; }).join(", ");
    var product = amazon
      ? "<p class='result-pack-product'>" + escapeHtml(size.title) + "</p>"
      : "<p class='result-pack-product'>" + escapeHtml(packs.product) + ", True Leaf Market</p>";
    var action = amazon
      ? "<p class='result-pack-link'><a href='" + escapeHtml(size.url) + "' rel='sponsored nofollow' target='_blank'>View on Amazon</a></p>"
      : "<p class='result-pack-link'><a href='" + escapeHtml(size.url) + "' rel='sponsored nofollow' target='_blank'>See " + escapeHtml(packs.product) + ", " + escapeHtml(size.label) + "</a></p>";
    var fine = choice.replaced
      ? "True Leaf's " + choice.replaced.label + " was sold out on " + packs.stockDate + ". " + (amazon ? "Check size and stock on Amazon." : "Check the size and stock on the seller page.")
      : "True Leaf lists " + sizes + ". This opens with " + size.label + " selected. Check the size and stock on the seller page.";
    return (
      "<div class='result-pack'>" + packagePhoto(packs, choice) + "<div class='result-pack-body'><p class='result-pack-label'>Package to consider</p>" +
      "<p class='result-pack-size'><strong>" + escapeHtml(line) + "</strong></p>" + product +
      rateUsed(result, perTray) +
      "<p class='result-pack-note'>" + escapeHtml(cover + short) + "</p>" +
      action +
      "<p class='result-pack-sizes'>" + escapeHtml(fine) + "</p></div>" + packageCredit(packs, choice) + "</div>"
    );
  }


  function supplyListHref() {
    var params = shareParams();
    params.set("setup", "tray");
    if (selectedTray() === "custom") params.set("basis", "custom");
    else params.set("basis", "nominal");
    ["price", "priceUnit", "priceMode", "packagePrice", "packageGrams"].forEach(function (key) {
      params.delete(key);
    });
    return "/gear/?" + params.toString() + "#setup-list";
  }

  function shareParams() {
    var params = new URLSearchParams();
    params.set("crop", form.crop.value);
    params.set("tray", selectedTray());
    params.set("n", form.trays.value);
    if (selectedTray() === "custom") {
      params.set("l", form.sideLength.value);
      params.set("w", form.sideWidth.value);
      params.set("unit", form.unit.value);
    }
    if (crop().needsRate && form.useExample.value === "1") {
      params.set("example", "1");
    } else if (crop().needsRate) {
      if (form.userLow.value) params.set("rate", form.userLow.value);
      if (form.userHigh.value) params.set("rateHigh", form.userHigh.value);
    }
    return params;
  }

  function syncShare() {
    var params = new URLSearchParams(window.location.search);
    // Replace calculator state while preserving campaign tags and other page context.
    ["crop", "tray", "n", "l", "w", "unit", "example", "rate", "rateHigh",
      "price", "priceUnit", "priceMode", "packagePrice", "packageGrams"].forEach(function (key) {
      params.delete(key);
    });
    shareParams().forEach(function (value, key) { params.set(key, value); });
    var next = window.location.pathname + "?" + params.toString() + window.location.hash;
    if (window.history && window.history.replaceState) window.history.replaceState(null, "", next);
  }

  function calculate() {
    setHidden(customBox, selectedTray() !== "custom");
    setHidden(rateBox, !crop().needsRate);
    setHidden(unitPriceBox, form.priceMode.value !== "unit");
    setHidden(packagePriceBox, form.priceMode.value !== "package");
    form.sideLength.max = form.sideWidth.max = form.unit.value === "cm" ? "120" : "48";
    if (actionStatus) actionStatus.hidden = true;
    if (copyFallback) copyFallback.hidden = true;
    lastState = readState();
    lastResult = ssgCompute(lastState);
    render(lastResult);
    if (lastResult.ok) syncShare();
    return lastResult;
  }

  function applyQuery() {
    var q = new URLSearchParams(window.location.search);
    if (q.get("crop") && Object.prototype.hasOwnProperty.call(CROPS, q.get("crop"))) form.crop.value = q.get("crop");
    var tray = q.get("tray");
    if (["10x20", "10x10", "5x5", "custom"].indexOf(tray) !== -1) {
      var radio = form.querySelector('input[name="tray"][value="' + tray + '"]');
      if (radio) radio.checked = true;
    }
    if (q.get("l")) form.sideLength.value = q.get("l");
    if (q.get("w")) form.sideWidth.value = q.get("w");
    if (q.get("unit") === "cm" || q.get("unit") === "in") form.unit.value = q.get("unit");
    if (q.get("n")) form.trays.value = q.get("n");
    if (q.get("example") === "1") {
      form.useExample.value = "1";
      form.userLow.value = "10";
      form.userHigh.value = "15";
    } else {
      if (q.get("rate")) form.userLow.value = q.get("rate");
      if (q.get("rateHigh")) form.userHigh.value = q.get("rateHigh");
    }
  }

  function handleEdit(event) {
    if (event.target === form.userLow || event.target === form.userHigh) form.useExample.value = "0";
    calculate();
  }

  form.addEventListener("input", handleEdit);
  form.addEventListener("change", handleEdit);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var result = calculate();
    out.focus({ preventScroll: true });
    if (out.scrollIntoView) {
      var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      out.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
    if (result.ok && typeof gtag === "function") {
      gtag("event", "calculator_result");
    }
  });
  var exampleBtn = document.getElementById("use-example");
  if (exampleBtn) {
    exampleBtn.addEventListener("click", function () {
      form.useExample.value = "1";
      form.userLow.value = "10";
      form.userHigh.value = "15";
      calculate();
    });
  }
  var clearRate = document.getElementById("clear-example");
  if (clearRate) {
    clearRate.addEventListener("click", function () {
      form.useExample.value = "0";
      form.userLow.value = "";
      form.userHigh.value = "";
      calculate();
    });
  }
  function resultText() {
    var result = lastResult;
    var lines = [
      "Small Space Greens | Seed estimate",
      "Crop: " + lastState.crop.name,
      "Tray: " + result.areaLabel,
      "Number of trays: " + result.trays,
      "Dry seed per tray: " + pair(result.perLow, result.perHigh, ssgFormatGrams),
      "Total dry seed: " + pair(result.totalLow, result.totalHigh, ssgFormatGrams)
    ];
    if (result.cost.kind === "unit") {
      lines.push("Seed price: " + money(Number(lastState.price)) + " per " + result.cost.priceUnit);
      lines.push("Consumed seed cost per tray: " + pair(result.cost.perLow, result.cost.perHigh, money));
      lines.push("Consumed seed cost for this batch: " + pair(result.cost.totalLow, result.cost.totalHigh, money));
    } else if (result.cost.kind === "package") {
      lines.push("Package: " + ssgFormatGrams(result.cost.packGrams) + " at " + money(result.cost.price));
      [result.cost.low, result.cost.high].forEach(function (scene, index) {
        if (index === 1 && result.perLow === result.perHigh) return;
        if (result.perLow !== result.perHigh) lines.push(index === 0 ? "Lower-rate scenario:" : "Higher-rate scenario:");
        lines.push("Complete trays per package: " + scene.completeTrays);
        lines.push("Packages to buy: " + scene.packages + "; seed left after batch: " + ssgFormatGrams(scene.leftover));
        lines.push("Consumed seed cost: " + money(scene.consumed) + "; checkout spend: " + money(scene.checkout));
      });
      if (result.perLow !== result.perHigh) lines.push("Leftover amounts describe these scenarios, not a minimum/maximum range.");
    }
    lines.push("Evidence: " + evidenceLabel(result) + ". " + result.rateNote);
    lines.push("Seed cost only. Excludes trays, growing medium, water and lighting. Area scaling does not adjust for germination or predict yield.");
    lines.push("Rates and sources: https://smallspacegreens.com/tools/microgreens-seed-calculator/");
    return lines.join("\n");
  }

  async function copyText(text, successMessage) {
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      if (actionStatus) {
        actionStatus.textContent = successMessage;
        actionStatus.hidden = false;
      }
    } catch (error) {
      if (copyFallback) {
        copyFallback.value = text;
        copyFallback.hidden = false;
        copyFallback.focus();
        copyFallback.select();
      }
      if (actionStatus) {
        actionStatus.textContent = "Automatic copying is unavailable. Select and copy the text below.";
        actionStatus.hidden = false;
      }
    }
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      if (lastResult && lastResult.ok) return copyText(resultText(), "Seed estimate copied, including your cost inputs.");
    });
  }
  if (printBtn) {
    printBtn.addEventListener("click", function () {
      if (lastResult && lastResult.ok) window.print();
    });
  }
  var resetBtn = document.getElementById("reset-calc");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      form.reset();
      form.useExample.value = "0";
      calculate();
    });
  }
  applyQuery();
  calculate();
})();
