import type { LogbookEntry } from "../../src/features/logbook/types/logbook_types";
const pilot = {
    emp_UUID: "pilot-1",
    emp_number: "EMP-01",
    f_name: "Demo",
    l_name: "Pilot",
};
export const sector: LogbookEntry = {
    sector_UUID: "sector-1",
    aircraft: {
        aircraft_UUID: "aircraft-1",
        registration: "RP-C1738",
        status: "Active",
        current_hours: 120,
    },
    flight_date: "2026-10-08",
    route: "RPLL-RPVM",
    flight_status: {
        flight_status_UUID: "completed",
        status_name: "Completed",
    },
    flight_type: { flight_type_UUID: "charter", type_name: "Charter" },
    day_night: "Day",
    pic: pilot,
    sic: null,
    observer: null,
    std: "2026-10-08T08:00:00Z",
    sta: null,
    off_block: null,
    airborne: null,
    touchdown: null,
    on_block: null,
    flight_time: 1,
    pax_count: 2,
    fuel_departure: 25,
    fuel_arrival: 20,
    fuel_used: 5,
    fuel_unit: "gal",
    delay_category: null,
    delay_cause: "Weather",
    qa_check_status: null,
    entered_by: pilot,
    fuel_transactions: [],
};
export const sectors: LogbookEntry[] = [
    sector,
    {
        ...sector,
        sector_UUID: "sector-2",
        aircraft: {
            ...sector.aircraft,
            aircraft_UUID: "aircraft-2",
            registration: "RP-C8333",
        },
        route: "RPVM-RPLL",
        flight_date: "2026-10-09",
    },
];
