import type { ParsedProfile, UserProfile } from './types'

const OCCASIONS = [
  "mother's day",
  'birthday',
  'anniversary',
  'graduation',
  'christmas',
  'valentine',
  'wedding',
]

const RECIPIENT_PATTERNS: Array<{ test: RegExp; value: string }> = [
  { test: /\bmom\b|\bmother\b|\bmum\b/i, value: 'Mom' },
  { test: /\bdad\b|\bfather\b/i, value: 'Dad' },
  { test: /\bwife\b/i, value: 'Wife' },
  { test: /\bhusband\b/i, value: 'Husband' },
  { test: /\bfriend\b/i, value: 'Friend' },
  { test: /\bsister\b/i, value: 'Sister' },
  { test: /\bbrother\b/i, value: 'Brother' },
]

const INTEREST_SPLIT = /,| and | & /i

export function parseGiftProfileFromText(rawInput: string): ParsedProfile {
  const input = rawInput.trim()
  const normalized = input.toLowerCase()
  const parsed: ParsedProfile = {}

  for (const pattern of RECIPIENT_PATTERNS) {
    if (pattern.test.test(input)) {
      parsed.recipient = pattern.value
      break
    }
  }

  if (/\bmother'?s?\s+day\b/i.test(input) || /\bmothersday\b/i.test(normalized)) {
    parsed.occasion = "Mother's Day"
  } else {
    const foundOccasion = OCCASIONS.find((occasion) => normalized.includes(occasion))
    if (foundOccasion) {
      parsed.occasion = foundOccasion[0].toUpperCase() + foundOccasion.slice(1)
    }
  }

  if (/\bprefer not to say\b/i.test(input)) {
    parsed.gender = 'Prefer not to say'
  } else if (/\bwoman\b|\bfemale\b|\bshe\b|\bher\b/i.test(input)) {
    parsed.gender = 'Woman'
  } else if (/\bman\b|\bmale\b|\bhe\b|\bhim\b/i.test(input)) {
    parsed.gender = 'Man'
  } else if (/\bnon[- ]?binary\b|\bthey\b|\bthem\b/i.test(input)) {
    parsed.gender = 'Non-binary'
  }

  const budgetRange = input.match(/\$?\s?(\d{1,4})\s?[-to]+\s?\$?\s?(\d{1,4})/i)
  const budgetUnder = input.match(/\bunder\s+\$?\s?(\d{1,4})/i)
  const budgetOver = input.match(/\bover\s+\$?\s?(\d{1,4})/i)

  if (budgetRange) {
    parsed.budget = `$${budgetRange[1]}-$${budgetRange[2]}`
  } else if (budgetUnder) {
    parsed.budget = `Under $${budgetUnder[1]}`
  } else if (budgetOver) {
    parsed.budget = `Over $${budgetOver[1]}`
  } else if (/\bflexible\b/i.test(input)) {
    parsed.budget = 'Flexible'
  }

  const interestMatch = input.match(/(?:loves|likes|into|enjoys)\s+([^.!?]+)/i)
  if (interestMatch?.[1]) {
    const interests = interestMatch[1]
      .split(INTEREST_SPLIT)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 5)

    if (interests.length > 0) {
      parsed.interests = interests.map((item) => item.replace(/\bthings\b/gi, '').trim()).filter(Boolean)
    }
  }

  return parsed
}

export function mergeProfile(profile: UserProfile, patch: ParsedProfile): UserProfile {
  return {
    ...profile,
    recipient: patch.recipient ?? profile.recipient,
    gender: patch.gender ?? profile.gender,
    occasion: patch.occasion ?? profile.occasion,
    interests: patch.interests && patch.interests.length > 0 ? [...new Set([...profile.interests, ...patch.interests])] : profile.interests,
    budget: patch.budget ?? profile.budget,
  }
}

export function getMissingFields(profile: UserProfile): string[] {
  const missing: string[] = []
  if (!profile.recipient) missing.push('recipient')
  if (!profile.gender) missing.push('gender')
  if (!profile.occasion) missing.push('occasion')
  if (!profile.interests.length) missing.push('interests')
  if (!profile.budget) missing.push('budget')
  return missing
}

export function nextQuestion(profile: UserProfile): string {
  const missing = getMissingFields(profile)
  const first = missing[0]

  if (!first) {
    return 'Ready to see some gifts?'
  }

  if (first === 'recipient') return 'Who are you shopping for?'
  if (first === 'gender') return 'What is their gender?'
  if (first === 'occasion') return 'What is the occasion?'
  if (first === 'interests') return 'What are they into?'
  return 'What budget range do you want?'
}
