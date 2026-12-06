// Clipboard formatting from Lead Matcher Turbo v0.10.121.

(() => {

  "use strict";

  const NAME_CONNECTORS = new Set(["and", "the", "of", "etal", "et", "al"]);
  const LEGAL_SUFFIXES = new Set([
    "llc", "inc", "incorporated", "corp", "corporation", "company", "co",
    "lp", "llp", "pllc", "plc", "pc", "ltd", "limited"
  ]);
  const PERSON_SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv"]);

  const NICKNAME_GROUPS = [
    ["aaron", "ron", "ronnie"], ["abigail", "abby", "abbie"],
    ["alexander", "alex", "al", "xander"], ["alexandra", "alex", "lexi", "sasha"],
    ["andrew", "andy", "drew"], ["anthony", "tony"],
    ["benjamin", "ben", "benny"], ["bradley", "brad"],
    ["catherine", "catharine", "katherine", "kathryn", "cathy", "kathy", "kate", "katie"],
    ["charles", "charlie", "chuck"], ["christopher", "chris", "topher"],
    ["daniel", "dan", "danny"], ["david", "dave", "davey"],
    ["deborah", "debbie", "deb"], ["donald", "don", "donnie"],
    ["dorothy", "dot", "dottie"], ["edward", "ed", "eddie", "ted", "teddy"],
    ["elizabeth", "liz", "lizzy", "beth", "betty", "eliza"],
    ["francis", "frank", "frankie"], ["frederick", "fred", "freddie"],
    ["george", "georgie"], ["gerald", "gerry", "jerry"],
    ["gregory", "greg"], ["harold", "harry", "hal"],
    ["henry", "hank", "harry"], ["jacob", "jake"],
    ["james", "jim", "jimmy", "jamie"], ["janet", "jan"],
    ["jennifer", "jen", "jenny"], ["jeremiah", "jeremy", "jerry"],
    ["jessica", "jess", "jessie"], ["joseph", "joe", "joey"],
    ["joshua", "josh"], ["judith", "judy"], ["kenneth", "ken", "kenny"],
    ["kimberly", "kim"],
    ["lawrence", "larry"], ["leonard", "len", "lenny"],
    ["margaret", "maggie", "meg", "peggy"], ["matthew", "matt"],
    ["michael", "mike", "mikey"], ["nicholas", "nick", "nicky"],
    ["pamela", "pam"], ["patricia", "pat", "patty", "tricia"],
    ["peter", "pete"], ["philip", "phil"], ["raymond", "ray"],
    ["rebecca", "becky", "becca"], ["richard", "rich", "rick", "ricky", "dick"],
    ["robert", "rob", "robbie", "bob", "bobby"], ["ronald", "ron", "ronnie"],
    ["samuel", "sam", "sammy"], ["stephen", "steven", "steve"],
    ["susan", "sue", "susie"], ["theodore", "theo", "ted", "teddy"],
    ["thomas", "tom", "tommy"], ["timothy", "tim", "timmy"],
    ["victoria", "vicky", "tori"], ["william", "will", "willy", "bill", "billy"]
  ];

  const NICKNAME_FORMS = buildNicknameForms(NICKNAME_GROUPS);

  const RECORDED_OWNER_SEPARATOR = /(\s+(?:ETUX|ETAL|ET\s+UX|ET\s+AL|AND|OR)\s+|\s*&\s*|\s*;\s*)/i;

  function buildNicknameForms(groups) {
    const forms = new Map();
    for (const group of groups) {
      for (const name of group) {
        const existing = forms.get(name) || new Set();
        for (const alias of group) existing.add(alias);
        forms.set(name, existing);
      }
    }
    return forms;
  }

  function normalizeToken(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9*]/g, "");
  }

  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function wildcardRegex(mask, alphabet) {
    const chars = [...normalizeToken(mask)].map((char) => {
      if (char === "*") return alphabet;
      return escapeRegex(char);
    });
    return new RegExp(`^${chars.join("")}$`, "i");
  }

  function tokenMatches(mask, candidate, alphabet = "[a-z0-9]") {
    const cleanMask = normalizeToken(mask);
    const cleanCandidate = normalizeToken(candidate);
    if (!cleanMask || !cleanCandidate) return false;
    return wildcardRegex(cleanMask, alphabet).test(cleanCandidate);
  }

  function cleanUnique(values) {
    const seen = new Set();
    const result = [];
    for (const value of values || []) {
      const clean = String(value || "").trim();
      const key = clean.toLocaleLowerCase();
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      result.push(clean);
    }
    return result;
  }

  function collapseRepeatedMaskedName(words) {
    if (words.length < 4 || words.length % 2 !== 0) return words;
    const half = words.length / 2;
    if (half < 2) return words;
    for (let index = 0; index < half; index += 1) {
      if (words[index] !== words[index + half]) return words;
    }
    return words.slice(0, half);
  }

  function parseMaskedNameDetails(value) {
    const rawTokens = String(value || "")
      .trim()
      .split(/\s+/)
      .map(normalizeToken)
      .filter((word) => word && !NAME_CONNECTORS.has(word) && !LEGAL_SUFFIXES.has(word) && !PERSON_SUFFIXES.has(word));
    const tokens = collapseRepeatedMaskedName(rawTokens);
    let optionalMaskedMiddleCount = 0;
    const masks = tokens.filter((word, index) => {
      if (word !== "*" || index === 0 || index === tokens.length - 1) return true;
      const revealedBefore = tokens.slice(0, index).some((token) => token.replace(/\*/g, ""));
      const revealedAfter = tokens.slice(index + 1).some((token) => token.replace(/\*/g, ""));
      if (!revealedBefore || !revealedAfter) return true;
      optionalMaskedMiddleCount += 1;
      return false;
    });
    return { masks, optionalMaskedMiddleCount };
  }

  function parseOwnerWords(value) {
    return String(value || "")
      .trim()
      .split(/\s+/)
      .flatMap((rawWord) => {
        const whole = normalizeToken(rawWord);
        const parts = rawWord.includes("-")
          ? rawWord.split(/-+/).map(normalizeToken).filter(Boolean)
          : [];
        return [whole, ...parts];
      })
      .filter((word) => word && !NAME_CONNECTORS.has(word) && !LEGAL_SUFFIXES.has(word) && !PERSON_SUFFIXES.has(word));
  }

  function nicknameMaskFits(mask, ownerWord) {
    const aliases = NICKNAME_FORMS.get(ownerWord);
    return Boolean(aliases && [...aliases].some((alias) => tokenMatches(mask, alias, "[a-z]")));
  }

  function maskedTokenCouldBePersonSuffix(token) {
    const clean = normalizeToken(token);
    if (!clean.includes("*")) return false;
    return [...PERSON_SUFFIXES].some((suffix) => tokenMatches(clean, suffix, "[a-z]"));
  }

  function ownerEntityType(value) {
    const words = String(value || "").split(/\s+/).map(normalizeToken).filter(Boolean);
    if (words.some((word) => ["trust", "trustee", "revocable", "irrevocable"].includes(word))) return "trust";
    if (words.includes("estate")) return "estate";
    if (words.some((word) => LEGAL_SUFFIXES.has(word))) return "company";
    return "";
  }

  function scoreOwnerMaskWords(masks, ownerWords, entityType, optionalMaskedMiddleCount = 0) {
    const used = new Set();
    let exactCount = 0;
    let nicknameCount = 0;
    let prefixCount = 0;

    for (const mask of masks) {
      let found = -1;
      for (let i = 0; i < ownerWords.length; i += 1) {
        if (!used.has(i) && tokenMatches(mask, ownerWords[i], "[a-z]")) {
          found = i;
          break;
        }
      }

      if (found >= 0) {
        used.add(found);
        exactCount += 1;
        continue;
      }

      for (let i = 0; i < ownerWords.length; i += 1) {
        if (used.has(i)) continue;
        if (nicknameMaskFits(mask, ownerWords[i])) {
          found = i;
          break;
        }
      }

      if (found >= 0) {
        used.add(found);
        nicknameCount += 1;
        continue;
      }

      const revealed = mask.replace(/\*/g, "");
      found = ownerWords.findIndex((word, index) => !used.has(index) && revealed && word.startsWith(revealed));
      if (found >= 0) {
        used.add(found);
        prefixCount += 1;
      }
    }

    if (exactCount === masks.length) {
      return {
        level: "exact",
        score: entityType ? 94 : 100,
        entityType,
        optionalMaskedMiddleCount
      };
    }

    if (exactCount + nicknameCount === masks.length && nicknameCount > 0 && exactCount > 0) {
      return { level: "nickname", score: 82 + exactCount, exactCount, nicknameCount, entityType, optionalMaskedMiddleCount };
    }

    if (exactCount + nicknameCount + prefixCount === masks.length && exactCount + nicknameCount > 0) {
      return { level: "near", score: 60 + exactCount + nicknameCount, exactCount, nicknameCount, prefixCount, entityType, optionalMaskedMiddleCount };
    }

    const partialCount = exactCount + nicknameCount + prefixCount;
    if (partialCount > 0) {
      return { level: "partial", score: 20 + exactCount * 4 + nicknameCount * 3 + prefixCount, exactCount, nicknameCount, prefixCount, entityType, optionalMaskedMiddleCount };
    }

    return { level: "impossible", score: -50 };
  }

  function compactInitialOwnerMatch(maskText, masks, ownerWords, entityType, optionalMaskedMiddleCount = 0) {
    const rawFirst = String(maskText || "").trim().split(/\s+/)[0] || "";
    if (!/^[A-Z]{2,3}$/.test(rawFirst) || masks[0] !== rawFirst.toLowerCase()) return null;
    const initials = [...rawFirst.toLowerCase()];
    if (ownerWords.length < initials.length + masks.length - 1) return null;
    if (ownerWords.slice(1, initials.length).some((word) => word.length !== 1)) return null;
    if (!initials.every((initial, index) => ownerWords[index]?.startsWith(initial))) return null;

    const remaining = scoreOwnerMaskWords(
      masks.slice(1),
      ownerWords.slice(initials.length),
      entityType,
      optionalMaskedMiddleCount
    );
    if (remaining.level !== "exact" && remaining.level !== "nickname") return null;
    return {
      ...remaining,
      level: remaining.level,
      score: remaining.level === "exact" ? (entityType ? 94 : 100) : remaining.score,
      compactInitials: rawFirst
    };
  }

  function ownerMatch(maskText, ownerText) {
    const parsedMask = parseMaskedNameDetails(maskText);
    const masks = parsedMask.masks;
    const ownerWords = parseOwnerWords(ownerText);
    const entityType = ownerEntityType(ownerText);

    if (!masks.length || !ownerWords.length) {
      return { level: "unknown", score: 0 };
    }

    const compactInitialMatch = compactInitialOwnerMatch(
      maskText,
      masks,
      ownerWords,
      entityType,
      parsedMask.optionalMaskedMiddleCount
    );
    if (compactInitialMatch) return compactInitialMatch;

    const fullMatch = scoreOwnerMaskWords(
      masks,
      ownerWords,
      entityType,
      parsedMask.optionalMaskedMiddleCount
    );
    if (fullMatch.level === "exact" || fullMatch.level === "nickname") return fullMatch;

    // A final fully masked token can represent Jr, Sr, II, III, or IV. Drop it
    // only after the preceding first/last-name masks independently fit, so an
    // ordinary third name cannot create a false exact match.
    const trailingMask = masks[masks.length - 1];
    if (masks.length >= 3 && maskedTokenCouldBePersonSuffix(trailingMask)) {
      const withoutSuffix = scoreOwnerMaskWords(
        masks.slice(0, -1),
        ownerWords,
        entityType,
        parsedMask.optionalMaskedMiddleCount
      );
      if (withoutSuffix.level === "exact" || withoutSuffix.level === "nickname") {
        return { ...withoutSuffix, optionalPersonalSuffix: true };
      }
      if (withoutSuffix.score > fullMatch.score) {
        return { ...withoutSuffix, optionalPersonalSuffix: true };
      }
    }

    return fullMatch;
  }

  function titleCaseRecordedName(value) {
    return String(value || "").trim().split(/\s+/).map((word) => {
      if (/^(?:LLC|LLP|LP|INC|CORP|II|III|IV|ETUX|ETAL)$/i.test(word)) return word.toUpperCase();
      if (/[a-z]/.test(word) && /[A-Z]/.test(word)) return word;
      return word.toLowerCase().replace(/(^|[-'])\p{L}/gu, (part) => part.toUpperCase())
        .replace(/^Mc([a-z])/, (_, letter) => `Mc${letter.toUpperCase()}`);
    }).join(" ");
  }

  function formatOwnerDisplay(sellerMask, rawName, submittedPartsOnly = false) {
    const words = String(rawName || "").trim().split(/\s+/).filter(Boolean);
    const titled = titleCaseRecordedName(rawName);
    const fit = ownerMatch(sellerMask, rawName);
    if (!["exact", "nickname"].includes(fit.level) || fit.entityType) return titled;
    // Reorder only a uniquely fitting person within a recorded group. Never
    // assemble a display name from words on opposite sides of a separator.
    const people = String(rawName || "").trim().split(RECORDED_OWNER_SEPARATOR);
    if (people.length > 1) {
      const hits = [];
      for (let i = 0; i < people.length; i += 2) {
        const personFit = ownerMatch(sellerMask, people[i]);
        if (["exact", "nickname"].includes(personFit.level) && !personFit.entityType) hits.push(i);
      }
      if (hits.length !== 1) return titled;
      const index = hits[0], primary = formatOwnerDisplay(sellerMask, people[index], submittedPartsOnly);
      if (submittedPartsOnly) return primary;
      const others = [...people];
      if (index === 0) others.splice(0, 1);
      else others.splice(index - 1, 2);
      const context = titleCaseRecordedName(others.join("").trim()
        .replace(/^(?:&|AND\b|OR\b|;)\s*/i, "").replace(/\s*(?:&|\bAND|\bOR|;)$/i, ""));
      return context ? `${primary} · ${context}` : primary;
    }
    let masks = parseMaskedNameDetails(sellerMask).masks;
    if (fit.optionalPersonalSuffix) masks = masks.slice(0, -1);
    if (masks.length < 2 || masks.length > 6 || words.length > 14 ||
        masks.some((mask) => !mask.replace(/\*/g, ""))) return titled;
    const assignments = [];
    const visit = (index, used, order) => {
      if (assignments.length > 1) return;
      if (index === masks.length) { assignments.push(order); return; }
      for (let i = 0; i < words.length; i += 1) {
        if (used.has(i)) continue;
        const token = normalizeToken(words[i]);
        const canUseNickname = !submittedPartsOnly || fit.level === "nickname";
        if (!tokenMatches(masks[index], token, "[a-z]") && !(canUseNickname && nicknameMaskFits(masks[index], token))) continue;
        visit(index + 1, new Set([...used, i]), [...order, i]);
      }
    };
    visit(0, new Set(), []);
    if (assignments.length !== 1) return titled;
    const order = assignments[0];
    if (submittedPartsOnly) {
      const suffix = normalizeToken(String(sellerMask || "").trim().split(/\s+/).at(-1));
      const retainedSuffix = PERSON_SUFFIXES.has(suffix) ? words.find(word => normalizeToken(word) === suffix) : "";
      return titleCaseRecordedName([...order.map(i => words[i]), ...(retainedSuffix ? [retainedSuffix] : [])].join(" "));
    }
    const unused = words.map((_, i) => i).filter((i) => !order.includes(i));
    // A single trailing initial in a surname-first record is displayed as a
    // middle initial. Other unmatched words remain separate record context.
    if (order.length === 2 && order[0] === 1 && order[1] === 0 && unused.length === 1 &&
        unused[0] === 2 && /^[a-z]\.?$/i.test(words[2])) {
      return titleCaseRecordedName([words[1], words[2], words[0]].join(" "));
    }
    const matched = titleCaseRecordedName(order.map((i) => words[i]).join(" "));
    const extra = titleCaseRecordedName(words.filter((_, i) => !order.includes(i)).join(" "));
    return extra ? `${matched} · ${extra}` : matched;
  }

  function formatResultOwnerCopy(sellerMask, owners) {
    const recorded = cleanUnique(owners);
    const people = cleanUnique(recorded.flatMap(name =>
      name.split(RECORDED_OWNER_SEPARATOR).filter((_, index) => index % 2 === 0).flatMap(person => {
        if (ownerEntityType(person)) return [];
        const parts = person.split(/\s*,\s*/);
        if (parts.length === 2 && (parseOwnerWords(parts[0]).length === 1 || !parseOwnerWords(parts[1]).length)) {
          // County records can use "Last, First" or put a suffix after a comma.
          return [parts.join(" ")];
        }
        return parts;
      })
    ));
    const exact = people.filter(person => ownerMatch(sellerMask, person).level === "exact");
    if (exact.length === 1) return formatOwnerDisplay(sellerMask, exact[0], true);
    return recorded.map(titleCaseRecordedName).join(" / ");
  }

  window.formatResultOwnerCopy = formatResultOwnerCopy;

})();
