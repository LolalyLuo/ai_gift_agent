export type GiftAction = 'dismissed' | 'interested' | 'potential_buy'

export type Stage = 'chat' | 'swipe' | 'saved'

export interface UserProfile {
  user_id: string
  recipient: string | null
  gender: string | null
  occasion: string | null
  interests: string[]
  budget: string | null
}

export interface Product {
  product_id: string
  title: string
  retailer: string
  product_url: string
  image_url: string
  price_usd_string: string
  delivery_estimate_days: number
  source_url: string
}

export interface InteractionEvent {
  event_id: string
  user_id: string
  session_id: string
  product_id: string
  action: GiftAction
  timestamp: string
  feedback: string | null
}

export interface ParsedProfile {
  recipient?: string
  gender?: string
  occasion?: string
  interests?: string[]
  budget?: string
}

export const REQUIRED_PROFILE_FIELDS: Array<keyof Omit<UserProfile, 'user_id'>> = [
  'recipient',
  'gender',
  'occasion',
  'interests',
  'budget',
]