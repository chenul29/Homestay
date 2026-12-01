export interface ReservationDraft {
  agency: string
  tourNumber: string
  guestName: string
  arrivalDate: string
  departureDate: string
  adults: string
  children: string
  rooms: string
  roomType: string
  mealPlan: string
  ratePerRoom: string
  currency: string
  dietaryRequirements: string
  contactPerson: string
  contactNumber: string
  notes: string
}

export interface Reservation extends ReservationDraft {
  id: string
  voucherPath?: string
  voucherName?: string
}
