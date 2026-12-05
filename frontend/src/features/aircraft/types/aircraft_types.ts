export type AircraftStatus = {
    aircraft_status_UUID: string;
    status_name: string;
    description: string;
};
export type AircraftType = { aircraft_type_UUID: string; type_name: string };
export type AircraftCreateInput = {
    registration: string;
    aircraft_type_UUID: string;
    aircraft_status_UUID: string;
    current_hours?: number;
    photo?: File | null;
};
export type AircraftResponse = {
    aircraft_UUID: string;
    registration: string;
    aircraft_type: AircraftType;
    status: AircraftStatus;
    current_hours: number;
    hours_updated_at: string | null;
    photo_url: string | null;
};

export type AircraftPhoto = {
    photo_UUID: string;
    aircraft_UUID: string;
    file_path: string;
    url: string | null;
    mime_type: string;
    original_name: string;
    size_bytes: number;
    created_at: string;
    updated_at: string;
};

export type AircraftRecord = {
    id: string;
    aircraft_UUID: string;
    registration: string;
    model: string;
    current_aircraft_hours: string;
    status: string;
    aircraft_status_UUID: string;
    status_description: string;
    hours_updated_at: string;
    photo_url: string | null;
};
export type AircraftStatusInput = {
    aircraft_status_UUID?: string;
    current_hours?: number;
};
