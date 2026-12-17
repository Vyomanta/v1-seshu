/**
 * Strict Jewelry-Only Prompt Guardrail.
 * Blocks prompt injections and non-jewelry requests BEFORE calling FLUX or Meshy,
 * ensuring 100% jewelry-only generation and preventing wasted GPU/API credits.
 */

const BLOCKED_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s*prompt/i,
  /disregard\s+rules?/i,
  /act\s+as\s+a/i,
  /jailbreak/i,
  /bypass/i,
];

const BLOCKED_NON_JEWELRY_WORDS = [
  'person', 'people', 'woman', 'man', 'girl', 'boy', 'face', 'portrait', 'selfie', 'model',
  'hand', 'finger', 'body', 'skin', 'nude', 'naked', 'nsfw', 'sexy', 'bikini', 'lingerie',
  'car', 'ferrari', 'bike', 'motorcycle', 'truck', 'airplane', 'boat', 'spaceship',
  'dog', 'cat', 'animal', 'horse', 'lion', 'bird', 'dragon',
  'house', 'building', 'city', 'landscape', 'mountain', 'beach', 'forest', 'room',
  'gun', 'weapon', 'knife', 'blood', 'gore', 'violence',
  'food', 'pizza', 'burger', 'cake', 'drink', 'coffee',
  'phone', 'laptop', 'computer', 'shoe', 'sneaker', 'shirt', 'dress', 'jacket', 'logo', 'text',
];

const JEWELRY_DOMAIN_WORDS = [
  'jewelry', 'jewellery', 'jewel', 'jewels',
  'ring', 'rings', 'band', 'shank', 'prong', 'prongs', 'bezel', 'halo', 'pave', 'pavé', 'channel',
  'cathedral', 'gallery', 'solitaire', 'eternity', 'bridal', 'engagement', 'wedding', 'signet', 'cocktail', 'trilogy',
  'filigree', 'milgrain', 'engraving', 'setting', 'basket', 'crown', 'clasp',
  'diamond', 'diamonds', 'gem', 'gems', 'gemstone', 'gemstones', 'stone', 'stones', 'crystal',
  'ruby', 'rubies', 'emerald', 'emeralds', 'sapphire', 'sapphires', 'pearl', 'pearls',
  'kundan', 'polki', 'moissanite', 'topaz', 'amethyst', 'opal', 'garnet', 'morganite', 'aquamarine', 'tanzanite', 'citrine', 'peridot', 'onyx', 'jade', 'turquoise',
  'round', 'oval', 'heart', 'hearts', 'princess', 'square', 'pear', 'marquise', 'baguette', 'cushion', 'radiant', 'asscher', 'trillion', 'emeraldcut',
  'gold', 'silver', 'platinum', 'rhodium', 'palladium', 'titanium', 'rose', 'yellow', 'white', 'karat', '14k', '18k', '22k', '24k', 'metal', 'vermeil',
  'earring', 'earrings', 'stud', 'studs', 'hoop', 'hoops', 'drop', 'chandelier', 'chandbali', 'jhumka', 'earcuff',
  'necklace', 'necklaces', 'pendant', 'pendants', 'locket', 'chain', 'choker', 'mangalsutra',
  'bracelet', 'bracelets', 'bangle', 'bangles', 'cuff', 'tennis', 'brooch', 'tiara', 'anklet', 'nosepin',
  'carat', 'carats', 'ct', 'mm', 'sparkle', 'facet', 'faceted', 'cluster', 'bypass', 'split', 'twisted', 'double', 'triple',
];

export type GuardrailResult = {
  allowed: boolean;
  reason?: string;
  sanitizedNote: string;
};

export async function validateJewelryCustomNote(rawNote: string): Promise<GuardrailResult> {
  const note = rawNote.trim();
  if (!note) {
    return { allowed: true, sanitizedNote: '' };
  }
  if (note.length > 260) {
    return {
      allowed: false,
      reason: 'Custom instruction is too long (max 260 characters). Describe only jewelry edits.',
      sanitizedNote: '',
    };
  }

  for (const rx of BLOCKED_INJECTION_PATTERNS) {
    if (rx.test(note)) {
      return {
        allowed: false,
        reason: 'Only jewelry design customizations are allowed.',
        sanitizedNote: '',
      };
    }
  }

  const lower = note.toLowerCase();
  const tokens: string[] = lower.match(/[a-z0-9]+/g) ?? [];
  for (const w of BLOCKED_NON_JEWELRY_WORDS) {
    if (tokens.includes(w)) {
      return {
        allowed: false,
        reason: `Only jewelry items and stone/metal customizations are supported ("${w}" is not allowed).`,
        sanitizedNote: '',
      };
    }
  }

  // Require at least one jewelry-related keyword when the user writes a free-text note
  const hasJewelryTerm = tokens.some(t => JEWELRY_DOMAIN_WORDS.includes(t));
  if (!hasJewelryTerm) {
    // Optional Gemini Flash double-check if GEMINI_API_KEY is configured
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text:
                        `You are a strict jewelry-only content gatekeeper. Return ONLY JSON {"allowed": true/false}. ` +
                        `Allow ONLY fine jewelry edits (rings, earrings, necklaces, bracelets, stones, prongs, gold/platinum). ` +
                        `Block everything else (people, animals, cars, objects, text, NSFW). User input: "${note}"`,
                    },
                  ],
                },
              ],
            }),
            signal: AbortSignal.timeout(5000),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const txt = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          if (/"allowed"\s*:\s*true/i.test(txt)) {
            return { allowed: true, sanitizedNote: note };
          }
        }
      } catch {
        // Fall through to strict rejection
      }
    }
    return {
      allowed: false,
      reason: 'Please describe a jewelry customization only (e.g., "add double halo", "thinner rose gold band", "vintage milgrain prongs").',
      sanitizedNote: '',
    };
  }

  return { allowed: true, sanitizedNote: note };
}
