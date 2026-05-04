import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { v4 as uuidv4 } from 'uuid'
import './App.css'
import { mergeProfile, parseGiftProfileFromText } from './lib/parser'
import type { GiftAction, InteractionEvent, Product, Stage, UserProfile } from './lib/types'

type ChatRole = 'agent' | 'user'

interface ChatMessage {
  id: string
  role: ChatRole
  text: string
}

interface CatalogResponse {
  catalog_id: string
  generated_at: string
  products: Product[]
}

interface ProfileSeed {
  user_id: string
  recipient: string | null
  gender: string | null
  occasion: string | null
  interests: string[]
  budget: string | null
}

const INITIAL_AGENT_TEXT = "Who are you shopping for, and what's the occasion?"
const FEEDBACK_OPTIONS = [
  'Too expensive',
  'Too generic',
  "It's not their interest",
  'Too niche',
  'Wrong style',
  'Not useful',
]

function App() {
  const [stage, setStage] = useState<Stage>('chat')
  const [products, setProducts] = useState<Product[]>([])
  const [chatInput, setChatInput] = useState('')
  const [isCatalogLoading, setIsCatalogLoading] = useState(true)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [latestSwipeDirection, setLatestSwipeDirection] = useState<'left' | 'right' | 'up' | null>(null)
  const [lastDismissedProductId, setLastDismissedProductId] = useState<string | null>(null)
  const [isFeedbackSheetOpen, setIsFeedbackSheetOpen] = useState(false)
  const [savedPulseKey, setSavedPulseKey] = useState(0)
  const [showSavedToast, setShowSavedToast] = useState(false)

  const [profile, setProfile] = useState<UserProfile>({
    user_id: '',
    recipient: null,
    gender: null,
    occasion: null,
    interests: [],
    budget: null,
  })

  const [events, setEvents] = useState<InteractionEvent[]>([])
  const [savedStatusByProductId, setSavedStatusByProductId] = useState<Record<string, GiftAction>>({})
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: uuidv4(), role: 'agent', text: INITIAL_AGENT_TEXT },
  ])

  const sessionId = useMemo(() => uuidv4(), [])

  useEffect(() => {
    const boot = async () => {
      const [catalogRes, profileRes] = await Promise.all([
        fetch('/data/gift_catalog.json'),
        fetch('/data/user_profile.json'),
      ])

      const catalogJson = (await catalogRes.json()) as CatalogResponse
      const profileJson = (await profileRes.json()) as ProfileSeed

      setProducts(catalogJson.products)
      setProfile({
        user_id: profileJson.user_id,
        recipient: profileJson.recipient,
        gender: profileJson.gender,
        occasion: profileJson.occasion,
        interests: profileJson.interests,
        budget: profileJson.budget,
      })
      setIsCatalogLoading(false)
    }

    void boot()
  }, [])

  const availableOptions = useMemo(() => {
    const options: string[] = []

    if (!profile.recipient) {
      options.push('Mom', 'Dad', 'Wife', 'Husband', 'Friend', 'Sister', 'Brother')
    }

    if (!profile.occasion) {
      options.push("Mother's Day", 'Birthday', 'Anniversary', 'Graduation')
    }

    return options
  }, [profile])

  const currentProduct = products[currentIndex]

  const savedProducts = useMemo(() => {
    const savedIds = Object.entries(savedStatusByProductId)
      .filter(([, action]) => action === 'interested' || action === 'potential_buy')
      .map(([productId]) => productId)

    return products.filter((product) => savedIds.includes(product.product_id))
  }, [products, savedStatusByProductId])

  const logEvent = (productId: string, action: GiftAction, feedback: string | null = null) => {
    setEvents((prev) => [
      ...prev,
      {
        event_id: uuidv4(),
        user_id: profile.user_id,
        session_id: sessionId,
        product_id: productId,
        action,
        timestamp: new Date().toISOString(),
        feedback,
      },
    ])
  }

  const advanceCard = () => {
    setCurrentIndex((prev) => Math.min(prev + 1, products.length))
    setLatestSwipeDirection(null)
  }

  const applySwipeAction = (action: GiftAction) => {
    if (!currentProduct) return

    setLatestSwipeDirection(action === 'dismissed' ? 'left' : action === 'interested' ? 'right' : 'up')
    logEvent(currentProduct.product_id, action)

    if (action === 'dismissed') {
      setLastDismissedProductId(currentProduct.product_id)
      setIsFeedbackSheetOpen(true)
      setTimeout(advanceCard, 250)
      return
    }

    setSavedStatusByProductId((prev) => {
      const existing = prev[currentProduct.product_id]
      const next = { ...prev }

      if (action === 'potential_buy') {
        next[currentProduct.product_id] = 'potential_buy'
      } else if (existing !== 'potential_buy') {
        next[currentProduct.product_id] = 'interested'
      }

      return next
    })

    setSavedPulseKey((key) => key + 1)
    setShowSavedToast(true)
    window.setTimeout(() => setShowSavedToast(false), 900)

    if (action === 'potential_buy') {
      window.open(currentProduct.product_url, '_blank', 'noopener,noreferrer')
    }

    setTimeout(advanceCard, 250)
  }

  const submitMessage = (rawText: string) => {
    const trimmed = rawText.trim()
    if (!trimmed) return

    setMessages((prev) => [...prev, { id: uuidv4(), role: 'user', text: trimmed }])

    const parsed = parseGiftProfileFromText(trimmed)
    const merged = mergeProfile(profile, parsed)
    setProfile(merged)

    if (merged.recipient && merged.occasion) {
      setMessages((prev) => [...prev, { id: uuidv4(), role: 'agent', text: 'Great — showing gift ideas now.' }])
      setChatInput('')
      window.setTimeout(() => setStage('swipe'), 220)
      return
    }

    const followUp = !merged.recipient
      ? 'Who are you shopping for?'
      : "What’s the occasion?"

    setMessages((prev) => [...prev, { id: uuidv4(), role: 'agent', text: followUp }])
    setChatInput('')
  }

  const closeFeedbackSheet = () => {
    setIsFeedbackSheetOpen(false)
    window.setTimeout(() => setLastDismissedProductId(null), 220)
  }

  const submitFeedback = (feedback: string) => {
    if (!lastDismissedProductId) return
    logEvent(lastDismissedProductId, 'dismissed', feedback)
    closeFeedbackSheet()
  }

  const getExportPayload = () => {
    return {
      user_profile: profile,
      user_interactions: {
        session_id: sessionId,
        events,
      },
    }
  }

  const exportSessionJson = () => {
    const blob = new Blob([JSON.stringify(getExportPayload(), null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'user_session_export.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="app-shell">
      <div className="phone-frame">
        <header className="topbar">
          <h1>Gift Agent</h1>
          {stage !== 'chat' ? (
            <button className="saved-icon-wrap" onClick={() => setStage('saved')} type="button">
              <motion.span
                key={savedPulseKey}
                initial={{ scale: 1 }}
                animate={{ scale: [1, 1.35, 1] }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="saved-icon"
              >
                ☆
              </motion.span>
              <span className="badge">{savedProducts.length}</span>
            </button>
          ) : null}
        </header>

        <AnimatePresence>
          {showSavedToast ? (
            <motion.div
              className="saved-toast"
              initial={{ opacity: 0, y: -6, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.22 }}
            >
              Saved ✨
            </motion.div>
          ) : null}
        </AnimatePresence>

        {stage === 'chat' && (
          <section className="chat-stage">
            <div className="chat-log">
              {messages.map((message) => (
                <div key={message.id} className={`bubble ${message.role}`}>
                  {message.text}
                </div>
              ))}
            </div>

            <div className="chat-controls">
              <div className="pill-row">
                {availableOptions.map((option) => (
                  <button key={option} className="pill" onClick={() => submitMessage(option)} type="button">
                    {option}
                  </button>
                ))}
              </div>

              <form
                className="input-row"
                onSubmit={(event) => {
                  event.preventDefault()
                  submitMessage(chatInput)
                }}
              >
                <input
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  placeholder="Type or speak..."
                />
                <button type="submit" className="send">
                  ➤
                </button>
              </form>
            </div>
          </section>
        )}

        {stage === 'swipe' && (
          <section className="swipe-stage">
            {isCatalogLoading ? <p>Loading gifts...</p> : null}
            {!isCatalogLoading && !currentProduct ? (
              <div className="deck-empty">
                <p>You’ve reviewed all gifts for now.</p>
                <button type="button" onClick={() => setStage('saved')}>
                  Go to saved list
                </button>
              </div>
            ) : null}

            <AnimatePresence mode="wait">
              {currentProduct ? (
                <motion.article
                  key={currentProduct.product_id}
                  className="gift-card"
                  drag
                  dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y < -120) {
                      applySwipeAction('potential_buy')
                      return
                    }

                    if (info.offset.x > 120) {
                      applySwipeAction('interested')
                      return
                    }

                    if (info.offset.x < -120) {
                      applySwipeAction('dismissed')
                    }
                  }}
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{
                    opacity: 0,
                    x: latestSwipeDirection === 'left' ? -420 : latestSwipeDirection === 'right' ? 420 : 0,
                    y: latestSwipeDirection === 'up' ? -420 : 0,
                    rotate: latestSwipeDirection === 'left' ? -12 : latestSwipeDirection === 'right' ? 12 : 0,
                    transition: { duration: 0.22 },
                  }}
                  transition={{ type: 'spring', stiffness: 220, damping: 20 }}
                >
                  <img src={currentProduct.image_url} alt={currentProduct.title} />
                  <div className="card-body">
                    <h2>{currentProduct.title}</h2>
                    <p className="meta">{currentProduct.retailer}</p>
                    <p className="price">{currentProduct.price_usd_string}</p>
                    <p className="meta">Est. Delivery: {currentProduct.delivery_estimate_days} days</p>
                    <p className="reason">Match reason: aligns with your profile details.</p>
                  </div>
                </motion.article>
              ) : null}
            </AnimatePresence>



            <AnimatePresence>
              {lastDismissedProductId && isFeedbackSheetOpen ? (
                <motion.div
                  className="feedback-sheet-overlay"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <motion.div
                    className="feedback-sheet"
                    initial={{ y: 320 }}
                    animate={{ y: 0 }}
                    exit={{ y: 340 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                    drag="y"
                    dragConstraints={{ top: 0, bottom: 0 }}
                    onDragEnd={(_, info) => {
                      if (info.offset.y > 100) {
                        closeFeedbackSheet()
                      }
                    }}
                  >
                    <div className="sheet-handle" />
                    <p>Why not this gift?</p>
                    <div className="pill-row">
                      {FEEDBACK_OPTIONS.map((option) => (
                        <button key={option} className="pill" type="button" onClick={() => submitFeedback(option)}>
                          {option}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </section>
        )}

        {stage === 'saved' && (
          <section className="saved-stage">
            <div className="saved-header">
              <h2>
                Saved gifts for {profile.recipient ?? '—'} • {profile.occasion ?? '—'}
              </h2>
              <button type="button" onClick={() => setStage('swipe')}>
                Back to swiping
              </button>
            </div>

            <div className="saved-grid">
              {savedProducts.map((product) => {
                const status = savedStatusByProductId[product.product_id]
                return (
                  <article className="saved-card" key={product.product_id}>
                    <img src={product.image_url} alt={product.title} />
                    <h3>{product.title}</h3>
                    <p className="price">{product.price_usd_string}</p>
                    <p className="meta">Delivery: {product.delivery_estimate_days} days</p>
                    <p className="meta status">{status === 'potential_buy' ? 'Potential buy' : 'Interested'}</p>
                    <a href={product.product_url} target="_blank" rel="noreferrer">
                      View product
                    </a>
                  </article>
                )
              })}
            </div>

            <div className="json-export">
              <button type="button" onClick={exportSessionJson}>
                Export user JSON
              </button>
              <pre>{JSON.stringify(getExportPayload(), null, 2)}</pre>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}

export default App
