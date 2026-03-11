import { Browser, BrowserContext, Page } from 'playwright';
export interface BrowserSession {
    browser: Browser;
    context: BrowserContext;
    page: Page;
}
export interface HotelSearchResult {
    id: string;
    name: string;
    brand: string;
    location: string;
    address: string;
    rating: number | null;
    reviewCount: number | null;
    lowestRate: number | null;
    currency: string;
    pointsRate: number | null;
    imageUrl: string | null;
    url: string;
}
export interface HotelDetails {
    id: string;
    name: string;
    brand: string;
    address: string;
    phone: string | null;
    description: string | null;
    amenities: string[];
    checkInTime: string | null;
    checkOutTime: string | null;
    rating: number | null;
    reviewCount: number | null;
    coordinates: {
        lat: number;
        lng: number;
    } | null;
    imageUrls: string[];
}
export interface RoomRate {
    roomType: string;
    roomCode: string;
    description: string | null;
    rateType: string;
    pricePerNight: number | null;
    totalPrice: number | null;
    currency: string;
    pointsRequired: number | null;
    maxGuests: number | null;
    bedType: string | null;
    amenities: string[];
    cancellationPolicy: string | null;
    isAvailable: boolean;
}
export interface BookingConfirmation {
    confirmationNumber: string;
    hotelName: string;
    roomType: string;
    checkIn: string;
    checkOut: string;
    totalPrice: number | null;
    currency: string;
    guestName: string;
    status: string;
}
export interface Reservation {
    confirmationNumber: string;
    hotelName: string;
    hotelId: string | null;
    checkIn: string;
    checkOut: string;
    roomType: string | null;
    status: string;
    totalPrice: number | null;
    currency: string;
    guests: number | null;
}
export interface ReservationDetails extends Reservation {
    guestName: string | null;
    guestEmail: string | null;
    phone: string | null;
    hotelAddress: string | null;
    hotelPhone: string | null;
    specialRequests: string | null;
    amenities: string[];
    cancellationPolicy: string | null;
    modifiable: boolean;
    cancellable: boolean;
}
export interface WorldOfHyattBalance {
    memberName: string | null;
    memberId: string | null;
    tier: string | null;
    points: number | null;
    nightsToNextTier: number | null;
    qualifyingNights: number | null;
    expirationDate: string | null;
}
export interface RewardsHistoryEntry {
    date: string;
    description: string;
    points: number;
    type: 'earn' | 'redeem' | 'adjustment';
    hotelName: string | null;
    confirmationNumber: string | null;
}
export declare function getOrCreateSession(headless?: boolean): Promise<BrowserSession>;
export declare function closeSession(): Promise<void>;
export declare function navigateWithRetry(page: Page, url: string, maxRetries?: number): Promise<void>;
export declare function waitForSelector(page: Page, selector: string, timeout?: number): Promise<boolean>;
export declare function login(email: string, password: string): Promise<{
    success: boolean;
    message: string;
}>;
export declare function searchHotels(params: {
    location: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    brand?: string;
}): Promise<HotelSearchResult[]>;
export declare function getHotelDetails(hotelId: string): Promise<HotelDetails>;
export declare function getRoomRates(params: {
    hotelId: string;
    checkIn: string;
    checkOut: string;
    guests?: number;
}): Promise<RoomRate[]>;
export declare function bookRoom(params: {
    hotelId: string;
    roomType: string;
    checkIn: string;
    checkOut: string;
    guestInfo: {
        firstName: string;
        lastName: string;
        email: string;
        phone?: string;
        specialRequests?: string;
    };
}): Promise<BookingConfirmation>;
export declare function getReservations(): Promise<Reservation[]>;
export declare function getReservationDetails(confirmationNumber: string): Promise<ReservationDetails>;
export declare function cancelReservation(confirmationNumber: string): Promise<{
    success: boolean;
    message: string;
}>;
export declare function modifyReservation(confirmationNumber: string, changes: {
    checkIn?: string;
    checkOut?: string;
    guests?: number;
    roomType?: string;
    specialRequests?: string;
}): Promise<{
    success: boolean;
    message: string;
    newConfirmationNumber?: string;
}>;
export declare function getWorldOfHyattBalance(): Promise<WorldOfHyattBalance>;
export declare function getRewardsHistory(): Promise<RewardsHistoryEntry[]>;
export declare function redeemPoints(params: {
    hotelId: string;
    checkIn: string;
    checkOut: string;
    guests?: number;
}): Promise<{
    available: boolean;
    pointsRequired: number | null;
    rooms: RoomRate[];
    message: string;
}>;
//# sourceMappingURL=browser.d.ts.map