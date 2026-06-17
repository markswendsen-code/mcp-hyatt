#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const index_js_1 = require("@modelcontextprotocol/sdk/server/index.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/server/stdio.js");
const types_js_1 = require("@modelcontextprotocol/sdk/types.js");
const zod_1 = require("zod");
const browser_js_1 = require("./browser.js");
const server = new index_js_1.Server({
    name: '@striderlabs/mcp-hyatt',
    version: '1.0.0',
}, {
    capabilities: {
        tools: {},
    },
});
const tools = [
    {
        name: 'hyatt_login',
        description: 'Log in to a Hyatt / World of Hyatt account. Must be called before using account-specific tools.',
        inputSchema: {
            type: 'object',
            properties: {
                email: { type: 'string', description: 'Hyatt account email address' },
                password: { type: 'string', description: 'Hyatt account password' },
            },
            required: ['email', 'password'],
        },
    },
    {
        name: 'hyatt_search_hotels',
        description: 'Search for Hyatt hotels by location and dates.',
        inputSchema: {
            type: 'object',
            properties: {
                location: { type: 'string', description: 'City, airport code, or address to search near' },
                check_in: { type: 'string', description: 'Check-in date in YYYY-MM-DD format' },
                check_out: { type: 'string', description: 'Check-out date in YYYY-MM-DD format' },
                guests: { type: 'number', description: 'Number of guests (default: 1)', default: 1 },
                brand: {
                    type: 'string',
                    description: 'Optional Hyatt brand filter (e.g., "Park Hyatt", "Grand Hyatt", "Hyatt Regency", "Hyatt Place", "Hyatt House", "Alila", "Andaz", "Thompson Hotels", "Caption by Hyatt")',
                },
            },
            required: ['location', 'check_in', 'check_out'],
        },
    },
    {
        name: 'hyatt_get_hotel_details',
        description: 'Get detailed information about a specific Hyatt hotel.',
        inputSchema: {
            type: 'object',
            properties: {
                hotel_id: { type: 'string', description: 'Hotel ID or slug from search results' },
            },
            required: ['hotel_id'],
        },
    },
    {
        name: 'hyatt_get_room_rates',
        description: 'Get available room types and rates for a hotel on specific dates.',
        inputSchema: {
            type: 'object',
            properties: {
                hotel_id: { type: 'string', description: 'Hotel ID or slug' },
                check_in: { type: 'string', description: 'Check-in date in YYYY-MM-DD format' },
                check_out: { type: 'string', description: 'Check-out date in YYYY-MM-DD format' },
                guests: { type: 'number', description: 'Number of guests (default: 1)', default: 1 },
            },
            required: ['hotel_id', 'check_in', 'check_out'],
        },
    },
    {
        name: 'hyatt_book_room',
        description: 'Book a hotel room at a Hyatt property. Requires login first. PAID/IRREVERSIBLE: call once without confirm to preview; re-call with confirm:true to actually book.',
        inputSchema: {
            type: 'object',
            properties: {
                hotel_id: { type: 'string', description: 'Hotel ID or slug' },
                room_type: { type: 'string', description: 'Room type name (from hyatt_get_room_rates)' },
                check_in: { type: 'string', description: 'Check-in date in YYYY-MM-DD format' },
                check_out: { type: 'string', description: 'Check-out date in YYYY-MM-DD format' },
                confirm: { type: 'boolean', description: 'Must be true to actually book. If omitted/false, returns a preview only and does NOT book.', default: false },
                guest_info: {
                    type: 'object',
                    description: 'Primary guest information',
                    properties: {
                        firstName: { type: 'string', description: 'First name' },
                        lastName: { type: 'string', description: 'Last name' },
                        email: { type: 'string', description: 'Email address' },
                        phone: { type: 'string', description: 'Phone number (optional)' },
                        specialRequests: { type: 'string', description: 'Special requests (optional)' },
                    },
                    required: ['firstName', 'lastName', 'email'],
                },
            },
            required: ['hotel_id', 'room_type', 'check_in', 'check_out', 'guest_info'],
        },
    },
    {
        name: 'hyatt_get_reservations',
        description: 'Get all upcoming and past reservations for the logged-in account.',
        inputSchema: {
            type: 'object',
            properties: {},
            required: [],
        },
    },
    {
        name: 'hyatt_get_reservation_details',
        description: 'Get detailed information about a specific reservation.',
        inputSchema: {
            type: 'object',
            properties: {
                confirmation_number: { type: 'string', description: 'Reservation confirmation number' },
            },
            required: ['confirmation_number'],
        },
    },
    {
        name: 'hyatt_cancel_reservation',
        description: 'Cancel an existing reservation. Requires login. IRREVERSIBLE: call once without confirm to preview; re-call with confirm:true to actually cancel.',
        inputSchema: {
            type: 'object',
            properties: {
                confirmation_number: { type: 'string', description: 'Reservation confirmation number to cancel' },
                confirm: { type: 'boolean', description: 'Must be true to actually cancel. If omitted/false, returns a preview only and does NOT cancel.', default: false },
            },
            required: ['confirmation_number'],
        },
    },
    {
        name: 'hyatt_modify_reservation',
        description: 'Modify an existing reservation (dates, guests, room type, special requests). Requires login. IRREVERSIBLE: call once without confirm to preview; re-call with confirm:true to actually modify.',
        inputSchema: {
            type: 'object',
            properties: {
                confirmation_number: { type: 'string', description: 'Reservation confirmation number' },
                confirm: { type: 'boolean', description: 'Must be true to actually modify. If omitted/false, returns a preview only and does NOT modify.', default: false },
                changes: {
                    type: 'object',
                    description: 'Fields to change',
                    properties: {
                        checkIn: { type: 'string', description: 'New check-in date (YYYY-MM-DD)' },
                        checkOut: { type: 'string', description: 'New check-out date (YYYY-MM-DD)' },
                        guests: { type: 'number', description: 'New number of guests' },
                        roomType: { type: 'string', description: 'New room type' },
                        specialRequests: { type: 'string', description: 'Updated special requests' },
                    },
                },
            },
            required: ['confirmation_number', 'changes'],
        },
    },
    {
        name: 'hyatt_get_world_of_hyatt_balance',
        description: 'Get the World of Hyatt points balance, tier status, and qualifying nights for the logged-in account.',
        inputSchema: {
            type: 'object',
            properties: {},
            required: [],
        },
    },
    {
        name: 'hyatt_get_rewards_history',
        description: 'Get the World of Hyatt points earning and redemption history.',
        inputSchema: {
            type: 'object',
            properties: {},
            required: [],
        },
    },
    {
        name: 'hyatt_redeem_points',
        description: 'Check award availability and redeem World of Hyatt points for a hotel stay. PAID/IRREVERSIBLE when confirm:true. Call once without confirm to preview award availability and points cost; re-call with confirm:true to actually redeem.',
        inputSchema: {
            type: 'object',
            properties: {
                hotel_id: { type: 'string', description: 'Hotel ID or slug' },
                check_in: { type: 'string', description: 'Check-in date in YYYY-MM-DD format' },
                check_out: { type: 'string', description: 'Check-out date in YYYY-MM-DD format' },
                guests: { type: 'number', description: 'Number of guests (default: 1)', default: 1 },
                confirm: { type: 'boolean', description: 'Must be true to actually redeem points. If omitted/false, returns award availability preview only and does NOT redeem.', default: false },
            },
            required: ['hotel_id', 'check_in', 'check_out'],
        },
    },
];
server.setRequestHandler(types_js_1.ListToolsRequestSchema, async () => ({ tools }));
server.setRequestHandler(types_js_1.CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
        switch (name) {
            case 'hyatt_login': {
                const { email, password } = zod_1.z.object({
                    email: zod_1.z.string(),
                    password: zod_1.z.string(),
                }).parse(args);
                const result = await (0, browser_js_1.login)(email, password);
                return {
                    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                };
            }
            case 'hyatt_search_hotels': {
                const params = zod_1.z.object({
                    location: zod_1.z.string(),
                    check_in: zod_1.z.string(),
                    check_out: zod_1.z.string(),
                    guests: zod_1.z.number().optional().default(1),
                    brand: zod_1.z.string().optional(),
                }).parse(args);
                const results = await (0, browser_js_1.searchHotels)({
                    location: params.location,
                    checkIn: params.check_in,
                    checkOut: params.check_out,
                    guests: params.guests,
                    brand: params.brand,
                });
                return {
                    content: [{ type: 'text', text: JSON.stringify(results, null, 2) }],
                };
            }
            case 'hyatt_get_hotel_details': {
                const { hotel_id } = zod_1.z.object({ hotel_id: zod_1.z.string() }).parse(args);
                const details = await (0, browser_js_1.getHotelDetails)(hotel_id);
                return {
                    content: [{ type: 'text', text: JSON.stringify(details, null, 2) }],
                };
            }
            case 'hyatt_get_room_rates': {
                const params = zod_1.z.object({
                    hotel_id: zod_1.z.string(),
                    check_in: zod_1.z.string(),
                    check_out: zod_1.z.string(),
                    guests: zod_1.z.number().optional().default(1),
                }).parse(args);
                const rates = await (0, browser_js_1.getRoomRates)({
                    hotelId: params.hotel_id,
                    checkIn: params.check_in,
                    checkOut: params.check_out,
                    guests: params.guests,
                });
                return {
                    content: [{ type: 'text', text: JSON.stringify(rates, null, 2) }],
                };
            }
            case 'hyatt_book_room': {
                const params = zod_1.z.object({
                    hotel_id: zod_1.z.string(),
                    room_type: zod_1.z.string(),
                    check_in: zod_1.z.string(),
                    check_out: zod_1.z.string(),
                    confirm: zod_1.z.boolean().optional().default(false),
                    guest_info: zod_1.z.object({
                        firstName: zod_1.z.string(),
                        lastName: zod_1.z.string(),
                        email: zod_1.z.string(),
                        phone: zod_1.z.string().optional(),
                        specialRequests: zod_1.z.string().optional(),
                    }),
                }).parse(args);
                if (params.confirm !== true) {
                    return {
                        content: [{ type: 'text', text: JSON.stringify({
                                    preview: true,
                                    action: 'book_room',
                                    warning: 'This will book a PAID hotel reservation. No booking has been made.',
                                    details: {
                                        hotel_id: params.hotel_id,
                                        room_type: params.room_type,
                                        check_in: params.check_in,
                                        check_out: params.check_out,
                                        guest: `${params.guest_info.firstName} ${params.guest_info.lastName}`,
                                    },
                                    next_step: 're-call hyatt_book_room with confirm:true to actually book this room.',
                                }, null, 2) }],
                    };
                }
                const confirmation = await (0, browser_js_1.bookRoom)({
                    hotelId: params.hotel_id,
                    roomType: params.room_type,
                    checkIn: params.check_in,
                    checkOut: params.check_out,
                    guestInfo: params.guest_info,
                });
                return {
                    content: [{ type: 'text', text: JSON.stringify(confirmation, null, 2) }],
                };
            }
            case 'hyatt_get_reservations': {
                const reservations = await (0, browser_js_1.getReservations)();
                return {
                    content: [{ type: 'text', text: JSON.stringify(reservations, null, 2) }],
                };
            }
            case 'hyatt_get_reservation_details': {
                const { confirmation_number } = zod_1.z.object({ confirmation_number: zod_1.z.string() }).parse(args);
                const details = await (0, browser_js_1.getReservationDetails)(confirmation_number);
                return {
                    content: [{ type: 'text', text: JSON.stringify(details, null, 2) }],
                };
            }
            case 'hyatt_cancel_reservation': {
                const cp = zod_1.z.object({
                    confirmation_number: zod_1.z.string(),
                    confirm: zod_1.z.boolean().optional().default(false),
                }).parse(args);
                const confirmation_number = cp.confirmation_number;
                if (cp.confirm !== true) {
                    return {
                        content: [{ type: 'text', text: JSON.stringify({
                                    preview: true,
                                    action: 'cancel_reservation',
                                    warning: 'This will CANCEL a reservation. This may be irreversible and may incur fees. No cancellation has been made.',
                                    details: { confirmation_number },
                                    next_step: 're-call hyatt_cancel_reservation with confirm:true to actually cancel.',
                                }, null, 2) }],
                    };
                }
                const result = await (0, browser_js_1.cancelReservation)(confirmation_number);
                return {
                    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                };
            }
            case 'hyatt_modify_reservation': {
                const params = zod_1.z.object({
                    confirmation_number: zod_1.z.string(),
                    confirm: zod_1.z.boolean().optional().default(false),
                    changes: zod_1.z.object({
                        checkIn: zod_1.z.string().optional(),
                        checkOut: zod_1.z.string().optional(),
                        guests: zod_1.z.number().optional(),
                        roomType: zod_1.z.string().optional(),
                        specialRequests: zod_1.z.string().optional(),
                    }),
                }).parse(args);
                if (params.confirm !== true) {
                    return {
                        content: [{ type: 'text', text: JSON.stringify({
                                    preview: true,
                                    action: 'modify_reservation',
                                    warning: 'This will MODIFY an existing reservation and may change the price. No changes have been made.',
                                    details: { confirmation_number: params.confirmation_number, changes: params.changes },
                                    next_step: 're-call hyatt_modify_reservation with confirm:true to actually apply these changes.',
                                }, null, 2) }],
                    };
                }
                const result = await (0, browser_js_1.modifyReservation)(params.confirmation_number, params.changes);
                return {
                    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                };
            }
            case 'hyatt_get_world_of_hyatt_balance': {
                const balance = await (0, browser_js_1.getWorldOfHyattBalance)();
                return {
                    content: [{ type: 'text', text: JSON.stringify(balance, null, 2) }],
                };
            }
            case 'hyatt_get_rewards_history': {
                const history = await (0, browser_js_1.getRewardsHistory)();
                return {
                    content: [{ type: 'text', text: JSON.stringify(history, null, 2) }],
                };
            }
            case 'hyatt_redeem_points': {
                const params = zod_1.z.object({
                    hotel_id: zod_1.z.string(),
                    check_in: zod_1.z.string(),
                    check_out: zod_1.z.string(),
                    guests: zod_1.z.number().optional().default(1),
                    confirm: zod_1.z.boolean().optional().default(false),
                }).parse(args);
                if (params.confirm !== true) {
                    const preview = await (0, browser_js_1.redeemPoints)({
                        hotelId: params.hotel_id,
                        checkIn: params.check_in,
                        checkOut: params.check_out,
                        guests: params.guests,
                    });
                    return {
                        content: [{ type: 'text', text: JSON.stringify({
                                    preview: true,
                                    action: 'redeem_points',
                                    warning: 'This previews award availability and points cost. No points have been redeemed.',
                                    availability: preview,
                                    next_step: 're-call hyatt_redeem_points with confirm:true to proceed with points redemption.',
                                }, null, 2) }],
                    };
                }
                const result = await (0, browser_js_1.redeemPoints)({
                    hotelId: params.hotel_id,
                    checkIn: params.check_in,
                    checkOut: params.check_out,
                    guests: params.guests,
                });
                return {
                    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                };
            }
            default:
                throw new Error(`Unknown tool: ${name}`);
        }
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
            content: [{ type: 'text', text: `Error: ${message}` }],
            isError: true,
        };
    }
});
// Cleanup on exit
process.on('SIGINT', async () => {
    await (0, browser_js_1.closeSession)();
    process.exit(0);
});
process.on('SIGTERM', async () => {
    await (0, browser_js_1.closeSession)();
    process.exit(0);
});
async function main() {
    const transport = new stdio_js_1.StdioServerTransport();
    await server.connect(transport);
    console.error('@striderlabs/mcp-hyatt server running on stdio');
}
main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map