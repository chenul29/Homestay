import { isAuthSessionMissingError } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { Reservation, ReservationDraft } from './types'
import './App.css'

type Page = 'Home' | 'Calendar' | 'Reservations' | 'Notifications'
type ReservationFilter = 'Upcoming' | 'Completed' | 'All'

const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const newDraft = (): ReservationDraft => ({
  agency: '',
  tourNumber: '',
  guestName: '',
  arrivalDate: '',
  departureDate: '',
  adults: '',
  children: '',
  rooms: '',
  roomType: '',
  mealPlan: '',
  ratePerRoom: '',
  currency: 'USD',
  dietaryRequirements: '',
  contactPerson: '',
  contactNumber: '',
  notes: '',
})

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    reservations: <><rect x="4" y="4" width="16" height="17" rx="2" /><path d="M8 9h8M8 13h8M8 17h4M8 2v4M16 2v4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    chevronLeft: <path d="m15 18-6-6 6-6" />,
    chevronRight: <path d="m9 18 6-6-6-6" />,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4" /><path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    edit: <><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6m3-3h-6" /></>,
    bed: <><path d="M3 20v-8m0 4h18v4M3 16v-5a2 2 0 0 1 2-2h4a3 3 0 0 1 3 3v4m0-2h6a3 3 0 0 1 3 3" /></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
    check: <path d="m5 12 4 4L19 6" />,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.home}</svg>
}

function formatDate(value: string, options?: Intl.DateTimeFormatOptions) {
  if (!value) return '—'
  return new Date(`${value}T12:00:00`).toLocaleDateString('en', options ?? { day: 'numeric', month: 'short', year: 'numeric' })
}

function dateOffset(date: string, from = today()) {
  return Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000)
}

function guestSummary(reservation: Reservation) {
  const adults = Number(reservation.adults)
  const children = Number(reservation.children)
  return `${reservation.adults || '—'} adult${adults === 1 ? '' : 's'}${children > 0 ? `, ${children} child${children === 1 ? '' : 'ren'}` : ''}`
}

function loadLocalReservations() {
  try {
    const stored = localStorage.getItem('ruwans-homestay-reservations')
    if (!stored) return []
    const reservations = JSON.parse(stored) as Reservation[]
    return reservations.filter((reservation) => !reservation.id.startsWith('demo-'))
  } catch (loadError) {
    console.error('Could not load local reservations.', loadError)
    return []
  }
}

function reservationFromRow(row: Record<string, unknown>): Reservation {
  return {
    id: String(row.id),
    agency: String(row.agency ?? ''),
    tourNumber: String(row.tour_number ?? ''),
    guestName: String(row.guest_name ?? ''),
    arrivalDate: String(row.arrival_date ?? ''),
    departureDate: String(row.departure_date ?? ''),
    adults: row.adults == null ? '' : String(row.adults),
    children: row.children == null ? '' : String(row.children),
    rooms: row.rooms == null ? '' : String(row.rooms),
    roomType: String(row.room_type ?? ''),
    mealPlan: String(row.meal_plan ?? ''),
    ratePerRoom: row.rate_per_room == null ? '' : String(row.rate_per_room),
    currency: String(row.currency ?? 'USD'),
    dietaryRequirements: String(row.dietary_requirements ?? ''),
    contactPerson: String(row.contact_person ?? ''),
    contactNumber: String(row.contact_number ?? ''),
    notes: String(row.notes ?? ''),
    voucherPath: row.voucher_path ? String(row.voucher_path) : undefined,
  }
}

function ReservationCard({ reservation, onClick, compact = false }: { reservation: Reservation; onClick: () => void; compact?: boolean }) {
  return (
    <button className={`reservation-card ${compact ? 'compact' : ''}`} onClick={onClick} type="button">
      <div className="reservation-date">
        <span>{formatDate(reservation.arrivalDate, { month: 'short' }).toUpperCase()}</span>
        <strong>{formatDate(reservation.arrivalDate, { day: 'numeric' })}</strong>
      </div>
      <div className="reservation-main">
        <div className="reservation-title"><strong>{reservation.guestName || 'Guest name not added'}</strong><span className="status-pill">{reservation.departureDate && reservation.departureDate < today() ? 'Completed' : 'Upcoming'}</span></div>
        <div className="reservation-subtitle">{formatDate(reservation.arrivalDate)} <span className="date-arrow">→</span> {formatDate(reservation.departureDate)}</div>
        {!compact && <div className="reservation-meta">
          <span><Icon name="users" size={14} />{guestSummary(reservation)}</span>
          <span><Icon name="bed" size={14} />{reservation.rooms || '—'} {Number(reservation.rooms) === 1 ? 'room' : 'rooms'}</span>
          {reservation.agency && <span><Icon name="pin" size={14} />{reservation.agency}</span>}
          {reservation.mealPlan && <span className="meal-label">{reservation.mealPlan}</span>}
        </div>}
      </div>
      <Icon name="chevronRight" size={17} />
    </button>
  )
}

function App() {
  const [page, setPage] = useState<Page>('Home')
  const [reservations, setReservations] = useState<Reservation[]>(() => isSupabaseConfigured ? [] : loadLocalReservations())
  const [selectedDate, setSelectedDate] = useState(today())
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const date = new Date()
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })
  const [filter, setFilter] = useState<ReservationFilter>('All')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState<'add' | 'edit' | 'details' | 'signin' | null>(null)
  const [activeReservation, setActiveReservation] = useState<Reservation | null>(null)
  const [draft, setDraft] = useState<ReservationDraft>(newDraft())
  const [voucher, setVoucher] = useState<File | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [saving, setSaving] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const resumeForm = useRef<'add' | 'edit' | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const loadVersion = useRef(0)
  const currentUserId = useRef('')

  const loadCloudReservations = useCallback(async () => {
    if (!supabase) return
    const version = ++loadVersion.current
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      if (version !== loadVersion.current) return
      if (authError && !isAuthSessionMissingError(authError)) throw authError
      if (!user) {
        setUserEmail('')
        setReservations([])
        setLoadError('')
        setModal('signin')
        return
      }
      setUserEmail(user.email ?? '')
      const { data, error: queryError } = await supabase.from('reservations').select('*').eq('user_id', user.id).order('arrival_date')
      if (version !== loadVersion.current) return
      if (queryError) throw queryError
      setReservations((data ?? []).map(reservationFromRow))
      setLoadError('')
    } catch (cause) {
      if (version !== loadVersion.current) return
      const detail = cause && typeof cause === 'object' && 'message' in cause ? String(cause.message) : ''
      setLoadError(detail ? `Could not load reservations. ${detail}` : 'Could not load reservations.')
    } finally {
      if (version === loadVersion.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!supabase) return
    let scheduledLoad: number | undefined
    const invalidateLoad = () => {
      window.clearTimeout(scheduledLoad)
      return ++loadVersion.current
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'INITIAL_SESSION' && event !== 'SIGNED_IN' && event !== 'SIGNED_OUT') return
      const userId = session?.user.id ?? ''
      if (event === 'SIGNED_IN' && userId === currentUserId.current) return
      const version = invalidateLoad()
      currentUserId.current = userId
      setUserEmail('')
      setReservations([])
      setActiveReservation(null)
      setDraft(newDraft())
      setVoucher(null)
      setLoadError('')
      setError('')
      if (event === 'SIGNED_OUT') {
        resumeForm.current = null
        setLoading(false)
        setModal('signin')
        return
      }
      setLoading(true)
      setModal(null)
      // Run the authenticated request after Supabase finishes the auth callback.
      scheduledLoad = window.setTimeout(() => {
        if (version === loadVersion.current) void loadCloudReservations()
      }, 0)
    })
    return () => {
      invalidateLoad()
      subscription.unsubscribe()
    }
  }, [loadCloudReservations])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !userEmail) return
    let active = true
    const channel = supabase.channel('reservation-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => {
        if (active) void loadCloudReservations()
      })
      .subscribe()
    return () => {
      active = false
      void supabase?.removeChannel(channel)
    }
  }, [loadCloudReservations, userEmail])

  useEffect(() => {
    if (isSupabaseConfigured) return
    try {
      const stored = localStorage.getItem('ruwans-homestay-reservations')
      if (!stored) return
      const reservations = JSON.parse(stored) as Reservation[]
      const cleaned = reservations.filter((reservation) => !reservation.id.startsWith('demo-'))
      if (cleaned.length !== reservations.length) {
        localStorage.setItem('ruwans-homestay-reservations', JSON.stringify(cleaned))
      }
    } catch (migrationError) {
      console.error('Could not remove previously seeded reservations.', migrationError)
    }
  }, [])

  const sortedReservations = useMemo(() => [...reservations].sort((a, b) => a.arrivalDate.localeCompare(b.arrivalDate)), [reservations])
  const upcoming = sortedReservations.filter((reservation) => reservation.arrivalDate >= today())
  const nextStay = upcoming[0]
  const revenue = new Map<string, number>()
  let pricedStays = 0
  for (const stay of upcoming) {
    const nights = dateOffset(stay.departureDate, stay.arrivalDate)
    const rooms = Number(stay.rooms)
    const rate = Number(stay.ratePerRoom)
    if (!(nights > 0 && rooms > 0 && rate >= 0 && Number.isFinite(rate) && stay.ratePerRoom?.trim())) continue
    const currency = stay.currency || 'USD'
    revenue.set(currency, (revenue.get(currency) ?? 0) + nights * rooms * Math.round(rate * 100))
    pricedStays++
  }
  const arrivalsToday = reservations.filter((reservation) => reservation.arrivalDate === today())
  const departuresToday = reservations.filter((reservation) => reservation.departureDate === today())

  const openAdd = () => {
    setActiveReservation(null)
    setDraft(newDraft())
    setVoucher(null)
    setParsing(false)
    setError('')
    if (isSupabaseConfigured && !userEmail) {
      resumeForm.current = 'add'
      setModal('signin')
      return
    }
    setModal('add')
  }

  const openDetails = (reservation: Reservation) => {
    setActiveReservation(reservation)
    setModal('details')
  }

  const beginEdit = (reservation: Reservation) => {
    setActiveReservation(reservation)
    const { id: _id, voucherPath: _voucherPath, ...values } = reservation
    void _id
    void _voucherPath
    setDraft(values)
    setVoucher(null)
    setParsing(false)
    setError('')
    setModal('edit')
  }

  const changeDraft = (key: keyof ReservationDraft, value: string) => setDraft((current) => ({ ...current, [key]: value }))

  const saveLocalReservations = (next: Reservation[]) => {
    setReservations(next)
    try {
      localStorage.setItem('ruwans-homestay-reservations', JSON.stringify(next))
    } catch (storageError) {
      console.error('Could not save local reservations.', storageError)
      setError('Could not save reservations to this browser. Check available storage and privacy settings.')
    }
  }

  const handleVoucher = async (file?: File) => {
    if (!file) return
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please choose a PDF voucher.')
      return
    }
    setError('')
    setVoucher(file)
    setParsing(true)
    try {
      const { extractVoucherDetails } = await import('./lib/pdf')
      const extracted = await extractVoucherDetails(file)
      setDraft((current) => ({ ...current, ...Object.fromEntries(Object.entries(extracted).filter(([, value]) => value)) }))
      setNotice('Voucher details extracted. Please review them before saving.')
      window.setTimeout(() => setNotice(''), 4500)
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : 'Could not read this PDF.')
    } finally {
      setParsing(false)
    }
  }

  const persistReservation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    const id = activeReservation?.id ?? crypto.randomUUID()
    let voucherPath = activeReservation?.voucherPath
    let uploadedVoucherPath: string | undefined
    let followupNotice = ''
    try {
      if (isSupabaseConfigured && supabase) {
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError && !isAuthSessionMissingError(authError)) throw authError
        if (!user) {
          resumeForm.current = activeReservation ? 'edit' : 'add'
          setReservations([])
          setUserEmail('')
          setModal('signin')
          return
        }
        if (voucher) {
          voucherPath = `${user.id}/${id}/${crypto.randomUUID()}.pdf`
          uploadedVoucherPath = voucherPath
          const { error: uploadError } = await supabase.storage.from('reservation-vouchers').upload(voucherPath, voucher, { upsert: true, contentType: 'application/pdf' })
          if (uploadError) throw uploadError
        }
        const row = {
          id,
          user_id: user.id,
          agency: draft.agency || null,
          tour_number: draft.tourNumber || null,
          guest_name: draft.guestName || null,
          arrival_date: draft.arrivalDate || null,
          departure_date: draft.departureDate || null,
          adults: draft.adults ? Number(draft.adults) : null,
          children: draft.children ? Number(draft.children) : null,
          rooms: draft.rooms ? Number(draft.rooms) : null,
          room_type: draft.roomType || null,
          meal_plan: draft.mealPlan || null,
          rate_per_room: draft.ratePerRoom ? Number(draft.ratePerRoom) : null,
          currency: draft.currency || null,
          dietary_requirements: draft.dietaryRequirements || null,
          contact_person: draft.contactPerson || null,
          contact_number: draft.contactNumber || null,
          notes: draft.notes || null,
          voucher_path: voucherPath ?? null,
        }
        const { error: saveError } = await supabase.from('reservations').upsert(row)
        if (saveError) throw saveError
        uploadedVoucherPath = undefined
        if (voucher && activeReservation?.voucherPath) {
          const { error: oldVoucherError } = await supabase.storage.from('reservation-vouchers').remove([activeReservation.voucherPath])
          if (oldVoucherError) followupNotice = `Reservation saved, but the previous voucher could not be removed: ${oldVoucherError.message}`
        }
        await loadCloudReservations()
      } else {
        const updated = { ...draft, id, ...(voucher ? { voucherName: voucher.name } : {}) } as Reservation
        const exists = reservations.some((reservation) => reservation.id === id)
        const next = exists ? reservations.map((reservation) => reservation.id === id ? updated : reservation) : [...reservations, updated]
        saveLocalReservations(next)
      }
      setModal(null)
      setVoucher(null)
      setNotice(followupNotice || (activeReservation ? 'Reservation updated.' : 'Reservation saved.'))
      window.setTimeout(() => setNotice(''), 3500)
    } catch (saveError) {
      let message = saveError instanceof Error ? saveError.message : 'Could not save this reservation.'
      if (uploadedVoucherPath && supabase) {
        const { error: cleanupError } = await supabase.storage.from('reservation-vouchers').remove([uploadedVoucherPath])
        if (cleanupError) message += ` Voucher cleanup also failed: ${cleanupError.message}`
      }
      setError(message)
    } finally {
      setSaving(false)
    }
  }

  const deleteReservation = async (reservation: Reservation) => {
    if (!window.confirm(`Delete the reservation for ${reservation.guestName || 'this guest'}? This cannot be undone.`)) return
    setError('')
    try {
      if (isSupabaseConfigured && supabase) {
        const { error: deleteError } = await supabase.from('reservations').delete().eq('id', reservation.id)
        if (deleteError) throw deleteError
        if (reservation.voucherPath) {
          const { error: storageError } = await supabase.storage.from('reservation-vouchers').remove([reservation.voucherPath])
          if (storageError) setNotice(`Reservation deleted, but its voucher could not be removed: ${storageError.message}`)
        }
        await loadCloudReservations()
      } else {
        saveLocalReservations(reservations.filter((entry) => entry.id !== reservation.id))
      }
      setModal(null)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this reservation.')
    }
  }

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    setSaving(true)
    setError('')
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) throw signInError
      setPassword('')
      setLoading(true)
      setModal(resumeForm.current)
      resumeForm.current = null
      await loadCloudReservations()
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'Could not sign in.')
    } finally {
      setSaving(false)
    }
  }

  const signOut = async () => {
    if (!supabase) return
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) {
      setError(signOutError.message)
      return
    }
  }

  const filteredReservations = sortedReservations.filter((reservation) => {
    const completed = Boolean(reservation.departureDate && reservation.departureDate < today())
    const matchesFilter = filter === 'All' || (filter === 'Upcoming' ? !completed : completed)
    const matchesSearch = `${reservation.guestName} ${reservation.agency} ${reservation.tourNumber}`.toLowerCase().includes(query.toLowerCase())
    return matchesFilter && matchesSearch
  })

  const selectedReservations = reservations.filter((reservation) => reservation.arrivalDate && reservation.departureDate && reservation.arrivalDate <= selectedDate && reservation.departureDate >= selectedDate)
  const notifications = reservations.flatMap((reservation) => {
    const offset = dateOffset(reservation.arrivalDate)
    const reminders = [
      { offset: 7, label: 'arrives in 7 days', tone: 'upcoming' },
      { offset: 3, label: 'arrives in 3 days', tone: 'upcoming' },
      { offset: 1, label: 'arrives tomorrow', tone: 'soon' },
      { offset: 0, label: 'arrives today', tone: 'today' },
    ]
    return [
      ...reminders.filter((reminder) => offset === reminder.offset).map((reminder) => ({ ...reminder, reservation, id: `${reservation.id}-arrival-${reminder.offset}`, date: reservation.arrivalDate })),
      ...(reservation.departureDate === today() ? [{ offset: 0, label: 'checks out today', tone: 'today', reservation, id: `${reservation.id}-departure`, date: reservation.departureDate }] : []),
    ]
  }).sort((a, b) => a.date.localeCompare(b.date))

  const monthLabel = calendarMonth.toLocaleDateString('en', { month: 'long', year: 'numeric' })
  const monthStartOffset = (new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay() + 6) % 7
  const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate()
  const calendarCells = [...Array(monthStartOffset).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)]
  while (calendarCells.length % 7) calendarCells.push(null)

  const pageTitle: Record<Page, string> = { Home: 'A little place to call home', Calendar: 'Reservation calendar', Reservations: 'All reservations', Notifications: 'Upcoming reminders' }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setPage('Home') }}>
          <span className="brand-mark"><Icon name="home" size={19} /></span>
          <span className="brand-name">Ruwan’s <strong>HomeStay</strong></span>
        </a>
        <div className="nav-caption">MENU</div>
        <nav className="side-nav" aria-label="Main navigation">
          {(['Home', 'Calendar', 'Reservations', 'Notifications'] as Page[]).map((item) => (
            <button type="button" className={`nav-item ${page === item ? 'active' : ''}`} key={item} onClick={() => setPage(item)}>
              <Icon name={item.toLowerCase()} size={18} /><span>{item}</span>
              {item === 'Notifications' && notifications.length > 0 && <span className="nav-count">{notifications.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="property-card">
            <span className="property-icon"><Icon name="pin" size={16} /></span>
            <div><strong>Galle, Sri Lanka</strong><small>Your little home by the sea</small></div>
          </div>
          <div className="user-row">
            <div className="avatar">R</div>
            <div className="user-label"><strong>Ruwan</strong><small>{isSupabaseConfigured ? (userEmail || 'Not signed in') : 'Property owner'}</small></div>
            {isSupabaseConfigured && userEmail && <button className="icon-button logout-button" type="button" aria-label="Sign out" onClick={() => void signOut()}><Icon name="logout" size={16} /></button>}
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark"><Icon name="home" size={18} /></span><span>Ruwan’s <strong>HomeStay</strong></span></div>
          <div className="breadcrumb"><span>Home</span><span className="crumb-slash">/</span><strong>{page}</strong></div>
          <div className="topbar-actions">
            {!isSupabaseConfigured && <span className="demo-badge"><span />Local only</span>}
            <button className="icon-button notification-button" aria-label="Open notifications" type="button" onClick={() => setPage('Notifications')}><Icon name="bell" size={19} />{notifications.length > 0 && <i />}</button>
            <div className="top-avatar">R</div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div><div className="eyebrow">{formatDate(today(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div><h1>{pageTitle[page]}</h1></div>
            {page === 'Home' && <button className="primary-button" type="button" onClick={openAdd}><Icon name="plus" size={17} />Add reservation</button>}
          </div>

          {!isSupabaseConfigured && <div className="demo-notice"><span className="demo-dot" /><span><strong>Local only</strong> — reservations are saved in this browser and won’t sync across devices. Configure Supabase for secure, private storage.</span></div>}
          {error && !modal && <div className="inline-error" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError('')}><Icon name="close" size={15} /></button></div>}

          {loading ? <div className="loading-state"><span className="loader" />Loading reservations…</div> : loadError ? (
            <EmptyState title="Reservations unavailable" detail={loadError} action="Retry" onClick={() => {
              setLoading(true)
              void loadCloudReservations()
            }} />
          ) : isSupabaseConfigured && !userEmail ? (
            <EmptyState title="Sign in to see reservations" detail="Use the owner account for this property." action="Sign in" onClick={() => setModal('signin')} />
          ) : <>
            {page === 'Home' && <section className="home-page">
              <div className="stats-grid">
                <article className="stat-card"><div className="stat-top"><span className="stat-icon green"><Icon name="calendar" /></span><span className="stat-trend">On the horizon</span></div><div className="stat-value">{upcoming.length.toString().padStart(2, '0')}</div><div className="stat-label">Upcoming reservations</div><div className="stat-foot">Looking ahead, one stay at a time</div></article>
                <article className="stat-card">
                  <div className="stat-top"><span className="stat-icon sand"><Icon name="bed" /></span><span className="stat-label">Expected revenue</span></div>
                  <div className="stat-value stat-detail">{revenue.size ? Array.from(revenue, ([currency, cents]) => (
                    <div key={currency}>{currency} {(cents / 100).toLocaleString('en', { maximumFractionDigits: 2 })}</div>
                  )) : upcoming.length ? 'Unavailable' : '0'}</div>
                  <div className="stat-foot">{pricedStays} of {upcoming.length} upcoming stays priced</div>
                </article>
                <article className="stat-card">
                  <div className="stat-top"><span className="stat-icon sage"><Icon name="calendar" /></span><span className="stat-label">Next homestay reservation</span></div>
                  <div className="stat-value stat-detail">{nextStay ? nextStay.guestName || 'Guest name not added' : 'No upcoming stays'}</div>
                  {nextStay && <button className="text-button" type="button" onClick={() => openDetails(nextStay)}>
                    {formatDate(nextStay.arrivalDate)} <Icon name="chevronRight" size={14} />
                  </button>}
                </article>
              </div>
              <div className="home-columns">
                <section className="panel upcoming-panel">
                  <div className="section-heading"><div><h2>Coming up</h2><p>Your next guests are on their way</p></div><button className="text-button" type="button" onClick={() => setPage('Reservations')}>View all <Icon name="arrow" size={15} /></button></div>
                  {upcoming.length ? <div className="reservation-list">{upcoming.slice(0, 5).map((reservation) => <ReservationCard key={reservation.id} reservation={reservation} onClick={() => openDetails(reservation)} />)}</div> : <EmptyState title="No upcoming reservations" detail="Add a reservation to see your upcoming guests here." action="Add reservation" onClick={openAdd} />}
                </section>
                <aside className="welcome-card">
                  <div className="welcome-decoration"><span /><span /><span /></div>
                  <div className="welcome-kicker">A WARM WELCOME</div>
                  <h2>Make every stay<br />feel like home.</h2>
                  <p>Your home away from home, made easy to manage.</p>
                  <button type="button" className="welcome-button" onClick={openAdd}><Icon name="plus" size={16} />Add a reservation</button>
                  <div className="welcome-bottom"><span>RUWAN’S HOMESTAY</span><Icon name="home" size={16} /></div>
                </aside>
              </div>
              <div className="home-bottom-row">
                <section className="panel today-panel"><div className="section-heading"><div><h2>Today at a glance</h2><p>{formatDate(today(), { weekday: 'long', month: 'long', day: 'numeric' })}</p></div><button className="text-button" type="button" onClick={() => { setSelectedDate(today()); setPage('Calendar') }}>Open calendar <Icon name="arrow" size={15} /></button></div>
                  <div className="today-events">
                    <div className="event-column"><span className="event-label"><span className="event-dot arrival" />ARRIVALS <b>{arrivalsToday.length}</b></span>{arrivalsToday.length ? arrivalsToday.map((item) => <button key={item.id} type="button" className="event-guest" onClick={() => openDetails(item)}>{item.guestName}<Icon name="chevronRight" size={14} /></button>) : <span className="event-empty">No arrivals today</span>}</div>
                    <div className="event-column"><span className="event-label"><span className="event-dot departure" />DEPARTURES <b>{departuresToday.length}</b></span>{departuresToday.length ? departuresToday.map((item) => <button key={item.id} type="button" className="event-guest" onClick={() => openDetails(item)}>{item.guestName}<Icon name="chevronRight" size={14} /></button>) : <span className="event-empty">No departures today</span>}</div>
                  </div>
                </section>
              </div>
            </section>}

            {page === 'Calendar' && <section className="calendar-layout">
              <div className="panel calendar-panel">
                <div className="calendar-header"><div><h2>{monthLabel}</h2><p>Stay dates are highlighted in green</p></div><div className="month-controls"><button className="icon-button" aria-label="Previous month" type="button" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}><Icon name="chevronLeft" /></button><button className="today-button" type="button" onClick={() => { const date = new Date(); setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1)); setSelectedDate(today()) }}>Today</button><button className="icon-button" aria-label="Next month" type="button" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}><Icon name="chevronRight" /></button></div></div>
                <div className="calendar-grid">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div className="weekday" key={day}>{day}</div>)}
                  {calendarCells.map((day, index) => {
                    if (day === null) return <div key={`empty-${index}`} className="calendar-empty" />
                    const date = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
                    const hasReservation = reservations.some((reservation) => reservation.arrivalDate && reservation.departureDate && reservation.arrivalDate <= date && reservation.departureDate > date)
                    const isToday = date === today()
                    return <button key={date} type="button" className={`calendar-day ${hasReservation ? 'reserved' : ''} ${selectedDate === date ? 'selected' : ''} ${isToday ? 'is-today' : ''}`} onClick={() => setSelectedDate(date)} aria-label={`${formatDate(date)}${hasReservation ? ', reserved' : ''}`}>
                      <span>{day}</span>{hasReservation && <i />}
                    </button>
                  })}
                </div>
                <div className="calendar-legend"><span><i className="legend-dot reserved-dot" />Reserved stay</span><span><i className="legend-dot today-dot" />Today</span></div>
              </div>
              <div className="panel selected-date-panel"><div className="section-heading"><div><h2>{formatDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric' })}</h2><p>{selectedReservations.length} reservation{selectedReservations.length === 1 ? '' : 's'} for this date</p></div></div>
                {selectedReservations.length ? <div className="reservation-list">{selectedReservations.map((reservation) => <ReservationCard key={reservation.id} reservation={reservation} compact onClick={() => openDetails(reservation)} />)}</div> : <EmptyState title="A quiet day" detail="There are no stays scheduled for this date." />}
              </div>
            </section>}

            {page === 'Reservations' && <section className="panel reservations-panel">
              <div className="section-heading reservations-heading"><div><h2>Your reservations</h2><p>All the details, in one easy place</p></div><button className="primary-button" type="button" onClick={openAdd}><Icon name="plus" size={17} />Add reservation</button></div>
              <div className="list-toolbar"><div className="filter-tabs">{(['Upcoming', 'Completed', 'All'] as ReservationFilter[]).map((value) => <button key={value} type="button" className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{value}<span>{value === 'All' ? reservations.length : value === 'Upcoming' ? reservations.filter((item) => !item.departureDate || item.departureDate >= today()).length : reservations.filter((item) => item.departureDate && item.departureDate < today()).length}</span></button>)}</div><label className="search-box"><Icon name="search" size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search guests or agency" /></label></div>
              {filteredReservations.length ? <div className="reservation-list full-list">{filteredReservations.map((reservation) => <ReservationCard key={reservation.id} reservation={reservation} onClick={() => openDetails(reservation)} />)}</div> : <EmptyState title="No reservations found" detail={query ? 'Try another search or adjust your filters.' : 'Reservations matching this filter will appear here.'} />}
            </section>}

            {page === 'Notifications' && <section className="panel notifications-panel">
              <div className="section-heading"><div><h2>Stay in the know</h2><p>Gentle reminders for the days ahead</p></div><span className="reminder-count">{notifications.length} reminder{notifications.length === 1 ? '' : 's'}</span></div>
              {notifications.length ? <div className="notification-list">{notifications.map((item) => <button type="button" key={item.id} className="notification-item" onClick={() => openDetails(item.reservation)}><span className={`notification-icon ${item.tone}`}><Icon name={item.label.includes('checkout') || item.label.includes('checks out') ? 'arrow' : 'calendar'} size={18} /></span><span className="notification-copy"><strong>{item.reservation.guestName || 'Guest'} {item.label}</strong><small>{formatDate(item.date)} · {item.reservation.rooms || '—'} {Number(item.reservation.rooms) === 1 ? 'room' : 'rooms'} · {item.reservation.agency || 'Direct booking'}</small></span><Icon name="chevronRight" size={17} /></button>)}</div> : <EmptyState title="All caught up" detail="Reminders for arrivals in 7 days, 3 days, tomorrow, and today's check-ins or check-outs will appear here." />}
              <div className="reminder-footnote"><Icon name="clock" size={16} /><span>Reminders are based on each guest’s arrival and departure dates.</span></div>
            </section>}
          </>}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">{(['Home', 'Calendar', 'Reservations', 'Notifications'] as Page[]).map((item) => <button key={item} type="button" className={page === item ? 'active' : ''} onClick={() => setPage(item)}><Icon name={item.toLowerCase()} size={19} /><span>{item}</span></button>)}</nav>

      {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}>
        {modal === 'signin' ? <section className="modal-card signin-modal" role="dialog" aria-modal="true" aria-labelledby="signin-title"><button type="button" className="modal-close icon-button" aria-label="Close" onClick={() => setModal(null)}><Icon name="close" /></button><div className="modal-brand"><span className="brand-mark"><Icon name="home" size={18} /></span></div><div className="eyebrow">WELCOME BACK</div><h2 id="signin-title">Sign in to your home</h2><p className="modal-intro">Your reservations are private and available only to you.</p><form onSubmit={signIn} className="reservation-form"><label>Email address<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Password<input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="primary-button full-width" type="submit" disabled={saving}>{saving ? 'Signing in…' : 'Sign in securely'}</button></form></section> :
          modal === 'details' && activeReservation ? <section className="modal-card details-modal" role="dialog" aria-modal="true" aria-labelledby="details-title"><button type="button" className="modal-close icon-button" aria-label="Close" onClick={() => setModal(null)}><Icon name="close" /></button><div className="details-top"><span className="detail-calendar"><Icon name="calendar" size={20} /></span><div><div className="eyebrow">RESERVATION DETAILS</div><h2 id="details-title">{activeReservation.guestName || 'Guest name not added'}</h2></div></div><div className="details-dates"><div><small>CHECK IN</small><strong>{formatDate(activeReservation.arrivalDate)}</strong></div><div className="date-dash">→</div><div><small>CHECK OUT</small><strong>{formatDate(activeReservation.departureDate)}</strong></div></div><div className="details-grid">{[
            ['Travel agency', activeReservation.agency], ['Tour number', activeReservation.tourNumber], ['Guests', guestSummary(activeReservation)], ['Rooms', activeReservation.rooms], ['Room type', activeReservation.roomType], ['Meal plan', activeReservation.mealPlan], ['Rate per room', activeReservation.ratePerRoom ? `${activeReservation.currency} ${activeReservation.ratePerRoom}` : ''], ['Contact person', activeReservation.contactPerson], ['Contact number', activeReservation.contactNumber], ['Dietary requirements', activeReservation.dietaryRequirements], ['Additional notes', activeReservation.notes],
          ].filter(([, value]) => value).map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="details-actions"><button type="button" className="secondary-button danger-button" onClick={() => void deleteReservation(activeReservation)}><Icon name="trash" size={16} />Delete</button><button type="button" className="primary-button" onClick={() => beginEdit(activeReservation)}><Icon name="edit" size={16} />Edit reservation</button></div>{error && <div className="form-error" role="alert">{error}</div>}</section> :
          <section className="modal-card reservation-modal" role="dialog" aria-modal="true" aria-labelledby="reservation-modal-title"><button type="button" className="modal-close icon-button" aria-label="Close" onClick={() => setModal(null)}><Icon name="close" /></button><div className="eyebrow">{modal === 'edit' ? 'UPDATE THE DETAILS' : 'MAKE ROOM FOR SOMEONE NEW'}</div><h2 id="reservation-modal-title">{modal === 'edit' ? 'Edit reservation' : 'Add a reservation'}</h2><p className="modal-intro">A few details now, and you can fill in the rest later.</p>
            {modal === 'add' && <div className="add-options"><button type="button" className="upload-option" disabled={parsing} onClick={() => fileInput.current?.click()}><span className="upload-icon"><Icon name="upload" size={19} /></span><span><strong>{voucher ? voucher.name : 'Upload PDF voucher'}</strong><small>{parsing ? 'Reading voucher…' : voucher ? 'Ready to extract details' : 'We’ll fill in what we can'}</small></span><Icon name={voucher ? 'check' : 'chevronRight'} size={17} /></button><input ref={fileInput} type="file" accept="application/pdf,.pdf" className="visually-hidden" disabled={parsing} onChange={(event) => void handleVoucher(event.target.files?.[0])} /><div className="or-divider"><span />or add the details yourself<span /></div></div>}
            <form className="reservation-form" onSubmit={persistReservation}>
              <div className="form-section-label">THE STAY</div>
              <div className="form-grid"><label className="span-two">Guest name<input value={draft.guestName} onChange={(event) => changeDraft('guestName', event.target.value)} placeholder="Guest’s full name" /></label><label>Arrival date<input type="date" value={draft.arrivalDate} onChange={(event) => changeDraft('arrivalDate', event.target.value)} /></label><label>Departure date<input type="date" min={draft.arrivalDate || undefined} value={draft.departureDate} onChange={(event) => changeDraft('departureDate', event.target.value)} /></label><label>Travel agency<input value={draft.agency} onChange={(event) => changeDraft('agency', event.target.value)} placeholder="e.g. Serendib Travels" /></label><label>Tour number<input value={draft.tourNumber} onChange={(event) => changeDraft('tourNumber', event.target.value)} placeholder="Optional" /></label><label>Adults<input type="number" min="0" value={draft.adults} onChange={(event) => changeDraft('adults', event.target.value)} placeholder="0" /></label><label>Children<input type="number" min="0" value={draft.children} onChange={(event) => changeDraft('children', event.target.value)} placeholder="0" /></label><label>Number of rooms<input type="number" min="0" value={draft.rooms} onChange={(event) => changeDraft('rooms', event.target.value)} placeholder="0" /></label><label>Room type<input value={draft.roomType} onChange={(event) => changeDraft('roomType', event.target.value)} placeholder="e.g. Garden suite" /></label><label>Meal plan<select value={draft.mealPlan} onChange={(event) => changeDraft('mealPlan', event.target.value)}><option value="">Select a meal plan</option><option>Room only</option><option>Bed &amp; breakfast</option><option>Half board</option><option>Full board</option><option>All inclusive</option></select></label><label>Rate per room<input type="number" min="0" step="0.01" value={draft.ratePerRoom} onChange={(event) => changeDraft('ratePerRoom', event.target.value)} placeholder="0.00" /></label><label>Currency<select value={draft.currency} onChange={(event) => changeDraft('currency', event.target.value)}><option>USD</option><option>EUR</option><option>GBP</option><option>LKR</option><option>AUD</option><option>CAD</option></select></label></div>
              <div className="form-section-label contact-label">A FEW MORE DETAILS</div><div className="form-grid"><label>Contact person<input value={draft.contactPerson} onChange={(event) => changeDraft('contactPerson', event.target.value)} placeholder="Name" /></label><label>Contact number<input type="tel" value={draft.contactNumber} onChange={(event) => changeDraft('contactNumber', event.target.value)} placeholder="Phone number" /></label><label className="span-two">Dietary requirements<input value={draft.dietaryRequirements} onChange={(event) => changeDraft('dietaryRequirements', event.target.value)} placeholder="Allergies or preferences" /></label><label className="span-two">Additional notes<textarea rows={2} value={draft.notes} onChange={(event) => changeDraft('notes', event.target.value)} placeholder="Anything else to remember" /></label></div>
              {error && <div className="form-error" role="alert">{error}</div>}
              <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="primary-button" disabled={saving || parsing}>{parsing ? 'Reading voucher…' : saving ? 'Saving…' : 'Save reservation'}</button></div>
            </form>
          </section>}
      </div>}

      {notice && <div className="toast"><span className="toast-check"><Icon name="check" size={14} /></span>{notice}<button type="button" aria-label="Dismiss" onClick={() => setNotice('')}><Icon name="close" size={14} /></button></div>}
    </div>
  )
}

function EmptyState({ title, detail, action, onClick }: { title: string; detail: string; action?: string; onClick?: () => void }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name="calendar" size={21} /></span><strong>{title}</strong><p>{detail}</p>{action && onClick && <button type="button" className="text-button" onClick={onClick}>{action}<Icon name="arrow" size={14} /></button>}</div>
}

export default App
