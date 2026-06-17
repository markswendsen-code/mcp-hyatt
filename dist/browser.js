"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOrCreateSession = getOrCreateSession;
exports.closeSession = closeSession;
exports.navigateWithRetry = navigateWithRetry;
exports.waitForSelector = waitForSelector;
exports.login = login;
exports.searchHotels = searchHotels;
exports.getHotelDetails = getHotelDetails;
exports.getRoomRates = getRoomRates;
exports.bookRoom = bookRoom;
exports.getReservations = getReservations;
exports.getReservationDetails = getReservationDetails;
exports.cancelReservation = cancelReservation;
exports.modifyReservation = modifyReservation;
exports.getWorldOfHyattBalance = getWorldOfHyattBalance;
exports.getRewardsHistory = getRewardsHistory;
exports.redeemPoints = redeemPoints;
const playwright_1 = require("playwright");
const HYATT_BASE_URL = 'https://www.hyatt.com';
const HYATT_LOGIN_URL = `${HYATT_BASE_URL}/en-US/login`;
const HYATT_SEARCH_URL = `${HYATT_BASE_URL}/en-US/hotel/search`;
const HYATT_RESERVATIONS_URL = `${HYATT_BASE_URL}/en-US/reservations`;
const HYATT_WORLD_OF_HYATT_URL = `${HYATT_BASE_URL}/en-US/world-of-hyatt/activity`;
let sharedSession = null;
async function getOrCreateSession(headless = true) {
    if (sharedSession) {
        try {
            // Verify session is still alive
            await sharedSession.page.title();
            return sharedSession;
        }
        catch {
            sharedSession = null;
        }
    }
    const browser = await playwright_1.chromium.launch({
        headless,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu',
        ],
    });
    const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: { width: 1280, height: 800 },
        locale: 'en-US',
        timezoneId: 'America/New_York',
    });
    const page = await context.newPage();
    // Block unnecessary resources to speed up automation
    await page.route('**/*.{png,jpg,jpeg,gif,svg,ico,woff,woff2,ttf,eot}', (route) => {
        route.abort();
    });
    sharedSession = { browser, context, page };
    return sharedSession;
}
async function closeSession() {
    if (sharedSession) {
        await sharedSession.browser.close();
        sharedSession = null;
    }
}
async function navigateWithRetry(page, url, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
            return;
        }
        catch (err) {
            if (attempt === maxRetries)
                throw err;
            await page.waitForTimeout(2000 * attempt);
        }
    }
}
async function waitForSelector(page, selector, timeout = 15000) {
    try {
        await page.waitForSelector(selector, { timeout });
        return true;
    }
    catch {
        return false;
    }
}
async function login(email, password) {
    const { page } = await getOrCreateSession();
    try {
        await navigateWithRetry(page, HYATT_LOGIN_URL);
        // Wait for login form
        const formVisible = await waitForSelector(page, 'input[type="email"], input[name="email"], #email', 10000);
        if (!formVisible) {
            // Try alternate login path
            await navigateWithRetry(page, `${HYATT_BASE_URL}/woh/login`);
            await waitForSelector(page, 'input[type="email"], input[name="email"]', 10000);
        }
        // Fill email
        const emailSelectors = ['input[type="email"]', 'input[name="email"]', '#email', 'input[placeholder*="email" i]'];
        let emailFilled = false;
        for (const sel of emailSelectors) {
            try {
                await page.fill(sel, email);
                emailFilled = true;
                break;
            }
            catch { /* try next */ }
        }
        if (!emailFilled)
            throw new Error('Could not find email input field');
        // Fill password
        const passwordSelectors = ['input[type="password"]', 'input[name="password"]', '#password'];
        let passwordFilled = false;
        for (const sel of passwordSelectors) {
            try {
                await page.fill(sel, password);
                passwordFilled = true;
                break;
            }
            catch { /* try next */ }
        }
        if (!passwordFilled)
            throw new Error('Could not find password input field');
        // Submit form
        const submitSelectors = ['button[type="submit"]', 'input[type="submit"]', 'button:has-text("Sign In")', 'button:has-text("Log In")', '[data-testid="login-submit"]'];
        let submitted = false;
        for (const sel of submitSelectors) {
            try {
                await page.click(sel);
                submitted = true;
                break;
            }
            catch { /* try next */ }
        }
        if (!submitted)
            throw new Error('Could not find submit button');
        // Wait for navigation or error
        await page.waitForTimeout(3000);
        // Check for error messages
        const errorSelectors = ['.error-message', '[data-testid="error"]', '.alert-danger', '[role="alert"]'];
        for (const sel of errorSelectors) {
            const errorEl = await page.$(sel);
            if (errorEl) {
                const errorText = await errorEl.textContent();
                if (errorText && errorText.trim()) {
                    return { success: false, message: `Login failed: ${errorText.trim()}` };
                }
            }
        }
        // Check if logged in by looking for account elements
        const loggedInIndicators = [
            '[data-testid="account-menu"]',
            '.account-name',
            '[href*="/profile"]',
            'a:has-text("My Account")',
            '.member-name',
        ];
        for (const sel of loggedInIndicators) {
            const el = await page.$(sel);
            if (el) {
                return { success: true, message: 'Successfully logged in to Hyatt account' };
            }
        }
        // Check URL for success indicators
        const currentUrl = page.url();
        if (currentUrl.includes('/profile') || currentUrl.includes('/dashboard') || currentUrl.includes('/my-account')) {
            return { success: true, message: 'Successfully logged in to Hyatt account' };
        }
        return { success: true, message: 'Login submitted - please verify session is active' };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { success: false, message: `Login error: ${message}` };
    }
}
async function searchHotels(params) {
    const { page } = await getOrCreateSession();
    try {
        // Build search URL
        const searchParams = new URLSearchParams({
            location: params.location,
            checkinDate: params.checkIn,
            checkoutDate: params.checkOut,
            adults: String(params.guests),
        });
        if (params.brand) {
            searchParams.set('brand', params.brand);
        }
        const searchUrl = `${HYATT_SEARCH_URL}?${searchParams.toString()}`;
        await navigateWithRetry(page, searchUrl);
        // Wait for results
        await page.waitForTimeout(3000);
        const resultsLoaded = await waitForSelector(page, '[data-testid="hotel-card"], .hotel-card, .property-card, [class*="HotelCard"], [class*="hotel-list-item"]', 10000);
        if (!resultsLoaded) {
            // Try clicking search if results not loaded
            const searchBtn = await page.$('button:has-text("Search"), [data-testid="search-button"]');
            if (searchBtn) {
                await searchBtn.click();
                await page.waitForTimeout(3000);
            }
        }
        // Extract hotel cards
        const hotels = await page.evaluate(() => {
            const results = [];
            const cards = document.querySelectorAll('[data-testid="hotel-card"], .hotel-card, .property-card, [class*="HotelCard"], [class*="hotel-list"]');
            cards.forEach((card, index) => {
                const nameEl = card.querySelector('[data-testid="hotel-name"], .hotel-name, h2, h3, [class*="name"]');
                const priceEl = card.querySelector('[data-testid="price"], .price, [class*="rate"], [class*="price"]');
                const ratingEl = card.querySelector('[data-testid="rating"], .rating, [class*="rating"]');
                const locationEl = card.querySelector('[data-testid="location"], .location, [class*="location"], [class*="address"]');
                const linkEl = card.querySelector('a[href*="/hotel"]');
                const imgEl = card.querySelector('img');
                const brandEl = card.querySelector('[data-testid="brand"], .brand, [class*="brand"]');
                const name = nameEl?.textContent?.trim() || `Hotel ${index + 1}`;
                const href = linkEl?.href || '';
                const idMatch = href.match(/\/hotel\/([^/?]+)/);
                const id = idMatch ? idMatch[1] : `hotel-${index}`;
                const priceText = priceEl?.textContent || '';
                const priceMatch = priceText.match(/[\d,]+/);
                const price = priceMatch ? parseInt(priceMatch[0].replace(',', '')) : null;
                const ratingText = ratingEl?.textContent || '';
                const ratingMatch = ratingText.match(/[\d.]+/);
                const rating = ratingMatch ? parseFloat(ratingMatch[0]) : null;
                results.push({
                    id,
                    name,
                    brand: brandEl?.textContent?.trim() || 'Hyatt',
                    location: locationEl?.textContent?.trim() || '',
                    address: locationEl?.textContent?.trim() || '',
                    rating,
                    reviewCount: null,
                    lowestRate: price,
                    currency: 'USD',
                    pointsRate: null,
                    imageUrl: imgEl?.src || null,
                    url: href,
                });
            });
            return results;
        });
        return hotels;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Hotel search failed: ${message}`);
    }
}
async function getHotelDetails(hotelId) {
    const { page } = await getOrCreateSession();
    try {
        const hotelUrl = `${HYATT_BASE_URL}/en-US/hotel/${hotelId}`;
        await navigateWithRetry(page, hotelUrl);
        await page.waitForTimeout(2000);
        const details = await page.evaluate((id) => {
            const nameEl = document.querySelector('h1, [data-testid="hotel-name"], .hotel-title');
            const descEl = document.querySelector('[data-testid="description"], .hotel-description, .property-description, [class*="description"]');
            const addressEl = document.querySelector('[data-testid="address"], .hotel-address, address, [class*="address"]');
            const phoneEl = document.querySelector('[data-testid="phone"], a[href^="tel:"], .phone-number');
            const checkInEl = document.querySelector('[data-testid="check-in-time"], [class*="checkIn"], [class*="check-in"]');
            const checkOutEl = document.querySelector('[data-testid="check-out-time"], [class*="checkOut"], [class*="check-out"]');
            const ratingEl = document.querySelector('[data-testid="overall-rating"], [class*="rating"]');
            const amenityEls = document.querySelectorAll('[data-testid="amenity"], .amenity-item, [class*="amenity"], [class*="feature"]');
            const amenities = [];
            amenityEls.forEach(el => {
                const text = el.textContent?.trim();
                if (text)
                    amenities.push(text);
            });
            const imgEls = document.querySelectorAll('img[src*="assets.hyatt.com"], img[src*="hyatt"], .hotel-image img');
            const imageUrls = [];
            imgEls.forEach((img) => {
                const src = img.src;
                if (src && !imageUrls.includes(src))
                    imageUrls.push(src);
            });
            const phoneHref = document.querySelector('a[href^="tel:"]')?.href;
            const phone = phoneHref ? phoneHref.replace('tel:', '') : phoneEl?.textContent?.trim() || null;
            const ratingText = ratingEl?.textContent || '';
            const ratingMatch = ratingText.match(/[\d.]+/);
            return {
                id,
                name: nameEl?.textContent?.trim() || id,
                brand: 'Hyatt',
                address: addressEl?.textContent?.trim() || '',
                phone,
                description: descEl?.textContent?.trim() || null,
                amenities: amenities.slice(0, 20),
                checkInTime: checkInEl?.textContent?.trim() || null,
                checkOutTime: checkOutEl?.textContent?.trim() || null,
                rating: ratingMatch ? parseFloat(ratingMatch[0]) : null,
                reviewCount: null,
                coordinates: null,
                imageUrls: imageUrls.slice(0, 10),
            };
        }, hotelId);
        return details;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to get hotel details: ${message}`);
    }
}
async function getRoomRates(params) {
    const { page } = await getOrCreateSession();
    try {
        const ratesUrl = `${HYATT_BASE_URL}/en-US/hotel/${params.hotelId}/rooms?checkinDate=${params.checkIn}&checkoutDate=${params.checkOut}&adults=${params.guests || 1}`;
        await navigateWithRetry(page, ratesUrl);
        await page.waitForTimeout(3000);
        await waitForSelector(page, '[data-testid="room-card"], .room-card, [class*="RoomCard"], [class*="room-type"]', 10000);
        const rates = await page.evaluate(() => {
            const results = [];
            const roomCards = document.querySelectorAll('[data-testid="room-card"], .room-card, [class*="RoomCard"], [class*="room-type"], [class*="roomType"]');
            roomCards.forEach((card) => {
                const nameEl = card.querySelector('[data-testid="room-name"], .room-name, h3, h4, [class*="name"]');
                const priceEl = card.querySelector('[data-testid="price"], .price, [class*="price"], [class*="rate"]');
                const descEl = card.querySelector('[data-testid="description"], .description, [class*="description"]');
                const bedEl = card.querySelector('[data-testid="bed-type"], .bed-type, [class*="bed"]');
                const cancelEl = card.querySelector('[data-testid="cancellation"], .cancellation-policy, [class*="cancel"]');
                const pointsEl = card.querySelector('[data-testid="points"], .points-rate, [class*="points"]');
                const priceText = priceEl?.textContent || '';
                const priceMatch = priceText.match(/[\d,]+/);
                const price = priceMatch ? parseInt(priceMatch[0].replace(',', '')) : null;
                const pointsText = pointsEl?.textContent || '';
                const pointsMatch = pointsText.match(/[\d,]+/);
                const pointsRequired = pointsMatch ? parseInt(pointsMatch[0].replace(',', '')) : null;
                const roomName = nameEl?.textContent?.trim() || 'Standard Room';
                const amenityEls = card.querySelectorAll('[class*="amenity"], [class*="feature"], li');
                const amenities = [];
                amenityEls.forEach(el => {
                    const text = el.textContent?.trim();
                    if (text && text.length < 100)
                        amenities.push(text);
                });
                results.push({
                    roomType: roomName,
                    roomCode: roomName.toLowerCase().replace(/\s+/g, '-'),
                    description: descEl?.textContent?.trim() || null,
                    rateType: 'standard',
                    pricePerNight: price,
                    totalPrice: price,
                    currency: 'USD',
                    pointsRequired,
                    maxGuests: null,
                    bedType: bedEl?.textContent?.trim() || null,
                    amenities: amenities.slice(0, 5),
                    cancellationPolicy: cancelEl?.textContent?.trim() || null,
                    isAvailable: true,
                });
            });
            return results;
        });
        return rates;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to get room rates: ${message}`);
    }
}
async function bookRoom(params) {
    const { page } = await getOrCreateSession();
    try {
        // Navigate to hotel rooms page
        const ratesUrl = `${HYATT_BASE_URL}/en-US/hotel/${params.hotelId}/rooms?checkinDate=${params.checkIn}&checkoutDate=${params.checkOut}&adults=1`;
        await navigateWithRetry(page, ratesUrl);
        await page.waitForTimeout(3000);
        // Find and click the matching room type
        const roomCards = await page.$$('[data-testid="room-card"], .room-card, [class*="RoomCard"]');
        let targetCard = null;
        for (const card of roomCards) {
            const nameEl = await card.$('[data-testid="room-name"], .room-name, h3, h4');
            if (nameEl) {
                const name = await nameEl.textContent();
                if (name && (name.toLowerCase().includes(params.roomType.toLowerCase()) ||
                    params.roomType.toLowerCase().includes(name.toLowerCase()))) {
                    targetCard = card;
                    break;
                }
            }
        }
        if (!targetCard && roomCards.length > 0) {
            targetCard = roomCards[0]; // Fall back to first room
        }
        if (targetCard) {
            const bookBtn = await targetCard.$('button:has-text("Book"), button:has-text("Reserve"), [data-testid="book-button"]');
            if (bookBtn)
                await bookBtn.click();
        }
        await page.waitForTimeout(2000);
        // Fill guest information
        const fillField = async (selectors, value) => {
            for (const sel of selectors) {
                try {
                    await page.fill(sel, value);
                    return;
                }
                catch { /* try next */ }
            }
        };
        await fillField(['input[name="firstName"]', '#firstName', 'input[placeholder*="first" i]'], params.guestInfo.firstName);
        await fillField(['input[name="lastName"]', '#lastName', 'input[placeholder*="last" i]'], params.guestInfo.lastName);
        await fillField(['input[type="email"]', 'input[name="email"]', '#email'], params.guestInfo.email);
        if (params.guestInfo.phone) {
            await fillField(['input[type="tel"]', 'input[name="phone"]', '#phone'], params.guestInfo.phone);
        }
        if (params.guestInfo.specialRequests) {
            await fillField(['textarea[name="specialRequests"]', '#specialRequests', 'textarea'], params.guestInfo.specialRequests);
        }
        // Submit booking
        const submitSelectors = ['button:has-text("Complete Reservation")', 'button:has-text("Book Now")', 'button[type="submit"]'];
        for (const sel of submitSelectors) {
            try {
                await page.click(sel);
                break;
            }
            catch { /* try next */ }
        }
        await page.waitForTimeout(5000);
        // Extract confirmation
        const confirmation = await page.evaluate(() => {
            const confirmEl = document.querySelector('[data-testid="confirmation-number"], .confirmation-number, [class*="confirmation"]');
            const confirmText = confirmEl?.textContent || '';
            const confirmMatch = confirmText.match(/[A-Z0-9]{6,}/);
            const totalEl = document.querySelector('[data-testid="total-price"], .total-price, [class*="total"]');
            const totalText = totalEl?.textContent || '';
            const totalMatch = totalText.match(/[\d,]+\.?\d*/);
            return {
                confirmationNumber: confirmMatch ? confirmMatch[0] : 'PENDING',
                totalPrice: totalMatch ? parseFloat(totalMatch[0].replace(',', '')) : null,
            };
        });
        // VERIFY-OR-FAIL-LOUD: only report success if a REAL confirmation number was read from the page.
        if (!confirmation.confirmationNumber || confirmation.confirmationNumber === 'PENDING') {
            throw new Error('Booking could not be verified: no confirmation number was found on the page after submission. ' +
                'The reservation may NOT have been created. Check your Hyatt account reservations before retrying.');
        }
        return {
            confirmationNumber: confirmation.confirmationNumber,
            hotelName: params.hotelId,
            roomType: params.roomType,
            checkIn: params.checkIn,
            checkOut: params.checkOut,
            totalPrice: confirmation.totalPrice,
            currency: 'USD',
            guestName: `${params.guestInfo.firstName} ${params.guestInfo.lastName}`,
            status: 'confirmed',
        };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Booking failed: ${message}`);
    }
}
async function getReservations() {
    const { page } = await getOrCreateSession();
    try {
        await navigateWithRetry(page, HYATT_RESERVATIONS_URL);
        await page.waitForTimeout(3000);
        await waitForSelector(page, '[data-testid="reservation-card"], .reservation-card, [class*="ReservationCard"], [class*="reservation-item"]', 10000);
        const reservations = await page.evaluate(() => {
            const results = [];
            const cards = document.querySelectorAll('[data-testid="reservation-card"], .reservation-card, [class*="reservation-item"], [class*="ReservationCard"]');
            cards.forEach((card) => {
                const confirmEl = card.querySelector('[data-testid="confirmation"], .confirmation-number, [class*="confirmation"]');
                const hotelEl = card.querySelector('[data-testid="hotel-name"], .hotel-name, h3, [class*="name"]');
                const checkInEl = card.querySelector('[data-testid="check-in"], .check-in-date, [class*="checkIn"]');
                const checkOutEl = card.querySelector('[data-testid="check-out"], .check-out-date, [class*="checkOut"]');
                const statusEl = card.querySelector('[data-testid="status"], .status, [class*="status"]');
                const priceEl = card.querySelector('[data-testid="price"], .price, [class*="price"]');
                const roomEl = card.querySelector('[data-testid="room-type"], .room-type, [class*="room"]');
                const confirmText = confirmEl?.textContent?.trim() || '';
                const confirmMatch = confirmText.match(/[A-Z0-9]{6,}/);
                const priceText = priceEl?.textContent || '';
                const priceMatch = priceText.match(/[\d,]+\.?\d*/);
                results.push({
                    confirmationNumber: confirmMatch ? confirmMatch[0] : confirmText,
                    hotelName: hotelEl?.textContent?.trim() || 'Unknown Hotel',
                    hotelId: null,
                    checkIn: checkInEl?.textContent?.trim() || '',
                    checkOut: checkOutEl?.textContent?.trim() || '',
                    roomType: roomEl?.textContent?.trim() || null,
                    status: statusEl?.textContent?.trim() || 'unknown',
                    totalPrice: priceMatch ? parseFloat(priceMatch[0].replace(',', '')) : null,
                    currency: 'USD',
                    guests: null,
                });
            });
            return results;
        });
        return reservations;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to get reservations: ${message}`);
    }
}
async function getReservationDetails(confirmationNumber) {
    const { page } = await getOrCreateSession();
    try {
        await navigateWithRetry(page, HYATT_RESERVATIONS_URL);
        await page.waitForTimeout(2000);
        // Try to find and click the specific reservation
        const confirmLinks = await page.$$(`a:has-text("${confirmationNumber}"), [data-confirmation="${confirmationNumber}"]`);
        if (confirmLinks.length > 0) {
            await confirmLinks[0].click();
            await page.waitForTimeout(2000);
        }
        else {
            // Try direct URL
            await navigateWithRetry(page, `${HYATT_RESERVATIONS_URL}/${confirmationNumber}`);
            await page.waitForTimeout(2000);
        }
        const details = await page.evaluate((confNum) => {
            const hotelEl = document.querySelector('[data-testid="hotel-name"], h1, h2, .hotel-name');
            const checkInEl = document.querySelector('[data-testid="check-in"], .check-in-date, [class*="checkIn"]');
            const checkOutEl = document.querySelector('[data-testid="check-out"], .check-out-date, [class*="checkOut"]');
            const statusEl = document.querySelector('[data-testid="status"], .reservation-status');
            const roomEl = document.querySelector('[data-testid="room-type"], .room-type');
            const guestNameEl = document.querySelector('[data-testid="guest-name"], .guest-name');
            const guestEmailEl = document.querySelector('[data-testid="guest-email"], .guest-email');
            const hotelPhoneEl = document.querySelector('[data-testid="hotel-phone"], .hotel-phone, a[href^="tel:"]');
            const hotelAddressEl = document.querySelector('[data-testid="hotel-address"], .hotel-address, address');
            const cancelPolicyEl = document.querySelector('[data-testid="cancel-policy"], .cancellation-policy');
            const specialReqEl = document.querySelector('[data-testid="special-requests"], .special-requests');
            const priceEl = document.querySelector('[data-testid="total-price"], .total-price');
            const priceText = priceEl?.textContent || '';
            const priceMatch = priceText.match(/[\d,]+\.?\d*/);
            const modifyBtn = document.querySelector('button:has-text("Modify"), a:has-text("Modify"), [data-testid="modify-btn"]');
            const cancelBtn = document.querySelector('button:has-text("Cancel"), a:has-text("Cancel Reservation"), [data-testid="cancel-btn"]');
            return {
                confirmationNumber: confNum,
                hotelName: hotelEl?.textContent?.trim() || 'Unknown Hotel',
                hotelId: null,
                checkIn: checkInEl?.textContent?.trim() || '',
                checkOut: checkOutEl?.textContent?.trim() || '',
                roomType: roomEl?.textContent?.trim() || null,
                status: statusEl?.textContent?.trim() || 'unknown',
                totalPrice: priceMatch ? parseFloat(priceMatch[0].replace(',', '')) : null,
                currency: 'USD',
                guests: null,
                guestName: guestNameEl?.textContent?.trim() || null,
                guestEmail: guestEmailEl?.textContent?.trim() || null,
                phone: null,
                hotelAddress: hotelAddressEl?.textContent?.trim() || null,
                hotelPhone: hotelPhoneEl?.href?.replace('tel:', '') || null,
                specialRequests: specialReqEl?.textContent?.trim() || null,
                amenities: [],
                cancellationPolicy: cancelPolicyEl?.textContent?.trim() || null,
                modifiable: !!modifyBtn,
                cancellable: !!cancelBtn,
            };
        }, confirmationNumber);
        return details;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to get reservation details: ${message}`);
    }
}
async function cancelReservation(confirmationNumber) {
    const { page } = await getOrCreateSession();
    try {
        await navigateWithRetry(page, `${HYATT_RESERVATIONS_URL}/${confirmationNumber}`);
        await page.waitForTimeout(2000);
        const cancelBtn = await page.$('button:has-text("Cancel Reservation"), a:has-text("Cancel Reservation"), [data-testid="cancel-btn"]');
        if (!cancelBtn) {
            return { success: false, message: 'Cancel button not found. Reservation may not be cancellable online.' };
        }
        await cancelBtn.click();
        await page.waitForTimeout(2000);
        // Handle confirmation dialog
        const confirmBtn = await page.$('button:has-text("Confirm"), button:has-text("Yes"), [data-testid="confirm-cancel"]');
        if (confirmBtn) {
            await confirmBtn.click();
            await page.waitForTimeout(3000);
        }
        // VERIFY-OR-FAIL-LOUD: only report success if a real success/cancellation indicator is present.
        const successEl = await page.$('[data-testid="success"], .success-message, [class*="success"]');
        if (successEl) {
            const successText = await successEl.textContent();
            return { success: true, message: successText?.trim() || 'Reservation cancelled successfully' };
        }
        return {
            success: false,
            message: `Cancellation could not be verified for reservation ${confirmationNumber}: no success confirmation was found on the page. The reservation may still be active. Verify in your Hyatt account before retrying.`,
        };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { success: false, message: `Cancellation failed: ${message}` };
    }
}
async function modifyReservation(confirmationNumber, changes) {
    const { page } = await getOrCreateSession();
    try {
        await navigateWithRetry(page, `${HYATT_RESERVATIONS_URL}/${confirmationNumber}`);
        await page.waitForTimeout(2000);
        const modifyBtn = await page.$('button:has-text("Modify"), a:has-text("Modify Reservation"), [data-testid="modify-btn"]');
        if (!modifyBtn) {
            return { success: false, message: 'Modify button not found. Reservation may not be modifiable online.' };
        }
        await modifyBtn.click();
        await page.waitForTimeout(2000);
        // Update dates if provided
        if (changes.checkIn) {
            const checkInSelectors = ['input[name="checkinDate"]', '#checkIn', 'input[placeholder*="check-in" i]'];
            for (const sel of checkInSelectors) {
                try {
                    await page.fill(sel, changes.checkIn);
                    break;
                }
                catch { /* try next */ }
            }
        }
        if (changes.checkOut) {
            const checkOutSelectors = ['input[name="checkoutDate"]', '#checkOut', 'input[placeholder*="check-out" i]'];
            for (const sel of checkOutSelectors) {
                try {
                    await page.fill(sel, changes.checkOut);
                    break;
                }
                catch { /* try next */ }
            }
        }
        if (changes.guests) {
            const guestSelectors = ['select[name="adults"]', '#adults'];
            for (const sel of guestSelectors) {
                try {
                    await page.selectOption(sel, String(changes.guests));
                    break;
                }
                catch { /* try next */ }
            }
        }
        if (changes.specialRequests) {
            const reqSelectors = ['textarea[name="specialRequests"]', '#specialRequests', 'textarea'];
            for (const sel of reqSelectors) {
                try {
                    await page.fill(sel, changes.specialRequests);
                    break;
                }
                catch { /* try next */ }
            }
        }
        // Submit modification
        const submitSelectors = ['button:has-text("Save Changes")', 'button:has-text("Update")', 'button[type="submit"]'];
        for (const sel of submitSelectors) {
            try {
                await page.click(sel);
                break;
            }
            catch { /* try next */ }
        }
        await page.waitForTimeout(3000);
        // VERIFY-OR-FAIL-LOUD: require a real on-page success indicator before reporting success.
        const confirmEl = await page.$('[data-testid="confirmation-number"], .confirmation-number');
        const newConfNum = confirmEl ? (await confirmEl.textContent())?.trim() : undefined;
        const successEl = await page.$('[data-testid="success"], .success-message, [class*="success"]');
        if (!confirmEl && !successEl) {
            return {
                success: false,
                message: `Modification could not be verified for reservation ${confirmationNumber}: no confirmation or success indicator was found on the page. Changes may NOT have been applied. Verify in your Hyatt account before retrying.`,
            };
        }
        return {
            success: true,
            message: 'Reservation modification submitted successfully',
            newConfirmationNumber: newConfNum || confirmationNumber,
        };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { success: false, message: `Modification failed: ${message}` };
    }
}
async function getWorldOfHyattBalance() {
    const { page } = await getOrCreateSession();
    try {
        await navigateWithRetry(page, HYATT_WORLD_OF_HYATT_URL);
        await page.waitForTimeout(3000);
        const balance = await page.evaluate(() => {
            const nameEl = document.querySelector('[data-testid="member-name"], .member-name, [class*="memberName"]');
            const memberIdEl = document.querySelector('[data-testid="member-id"], .member-id, [class*="memberId"]');
            const tierEl = document.querySelector('[data-testid="tier"], .tier-name, [class*="tier"]');
            const pointsEl = document.querySelector('[data-testid="points-balance"], .points-balance, [class*="points"]');
            const nightsEl = document.querySelector('[data-testid="qualifying-nights"], .qualifying-nights, [class*="nights"]');
            const expiryEl = document.querySelector('[data-testid="expiration"], .expiration-date, [class*="expir"]');
            const pointsText = pointsEl?.textContent || '';
            const pointsMatch = pointsText.match(/[\d,]+/);
            const points = pointsMatch ? parseInt(pointsMatch[0].replace(',', '')) : null;
            const nightsText = nightsEl?.textContent || '';
            const nightsMatch = nightsText.match(/\d+/);
            return {
                memberName: nameEl?.textContent?.trim() || null,
                memberId: memberIdEl?.textContent?.trim() || null,
                tier: tierEl?.textContent?.trim() || null,
                points,
                nightsToNextTier: null,
                qualifyingNights: nightsMatch ? parseInt(nightsMatch[0]) : null,
                expirationDate: expiryEl?.textContent?.trim() || null,
            };
        });
        return balance;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to get World of Hyatt balance: ${message}`);
    }
}
async function getRewardsHistory() {
    const { page } = await getOrCreateSession();
    try {
        await navigateWithRetry(page, `${HYATT_WORLD_OF_HYATT_URL}/statement`);
        await page.waitForTimeout(3000);
        await waitForSelector(page, '[data-testid="activity-row"], .activity-row, [class*="activityRow"], [class*="transaction"]', 10000);
        const history = await page.evaluate(() => {
            const results = [];
            const rows = document.querySelectorAll('[data-testid="activity-row"], .activity-row, [class*="activityRow"], [class*="transaction-row"], tbody tr');
            rows.forEach((row) => {
                const dateEl = row.querySelector('[data-testid="date"], .date, td:first-child');
                const descEl = row.querySelector('[data-testid="description"], .description, td:nth-child(2)');
                const pointsEl = row.querySelector('[data-testid="points"], .points, td:last-child');
                const hotelEl = row.querySelector('[data-testid="hotel"], .hotel, [class*="hotel"]');
                const confirmEl = row.querySelector('[data-testid="confirmation"], .confirmation, [class*="confirm"]');
                const pointsText = pointsEl?.textContent || '';
                const pointsMatch = pointsText.match(/-?[\d,]+/);
                const pointsValue = pointsMatch ? parseInt(pointsMatch[0].replace(',', '')) : 0;
                const desc = descEl?.textContent?.trim() || '';
                const type = pointsValue > 0 ? 'earn' : pointsValue < 0 ? 'redeem' : 'adjustment';
                results.push({
                    date: dateEl?.textContent?.trim() || '',
                    description: desc,
                    points: pointsValue,
                    type,
                    hotelName: hotelEl?.textContent?.trim() || null,
                    confirmationNumber: confirmEl?.textContent?.trim() || null,
                });
            });
            return results;
        });
        return history;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to get rewards history: ${message}`);
    }
}
async function redeemPoints(params) {
    const { page } = await getOrCreateSession();
    try {
        const ratesUrl = `${HYATT_BASE_URL}/en-US/hotel/${params.hotelId}/rooms?checkinDate=${params.checkIn}&checkoutDate=${params.checkOut}&adults=${params.guests || 1}&usePoints=true`;
        await navigateWithRetry(page, ratesUrl);
        await page.waitForTimeout(3000);
        await waitForSelector(page, '[data-testid="room-card"], .room-card, [class*="RoomCard"]', 10000);
        const result = await page.evaluate(() => {
            const roomCards = document.querySelectorAll('[data-testid="room-card"], .room-card, [class*="RoomCard"]');
            const rooms = [];
            let totalPointsRequired = null;
            roomCards.forEach((card) => {
                const nameEl = card.querySelector('[data-testid="room-name"], .room-name, h3, h4');
                const pointsEl = card.querySelector('[data-testid="points-rate"], .points-rate, [class*="points"]');
                const availEl = card.querySelector('[data-testid="availability"], .availability, [class*="avail"]');
                const pointsText = pointsEl?.textContent || '';
                const pointsMatch = pointsText.match(/[\d,]+/);
                const pointsRequired = pointsMatch ? parseInt(pointsMatch[0].replace(',', '')) : null;
                if (pointsRequired && (!totalPointsRequired || pointsRequired < totalPointsRequired)) {
                    totalPointsRequired = pointsRequired;
                }
                const roomName = nameEl?.textContent?.trim() || 'Standard Room';
                rooms.push({
                    roomType: roomName,
                    roomCode: roomName.toLowerCase().replace(/\s+/g, '-'),
                    description: null,
                    rateType: 'points',
                    pricePerNight: null,
                    totalPrice: null,
                    currency: 'USD',
                    pointsRequired,
                    maxGuests: null,
                    bedType: null,
                    amenities: [],
                    cancellationPolicy: null,
                    isAvailable: !availEl?.textContent?.toLowerCase().includes('unavailable'),
                });
            });
            return { rooms, totalPointsRequired };
        });
        return {
            available: result.rooms.length > 0,
            pointsRequired: result.totalPointsRequired,
            rooms: result.rooms,
            message: result.rooms.length > 0
                ? `Found ${result.rooms.length} rooms available for points redemption`
                : 'No award availability found for the selected dates',
        };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to check points redemption: ${message}`);
    }
}
//# sourceMappingURL=browser.js.map