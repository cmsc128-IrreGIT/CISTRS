import DataTable from "../../../shared/components/ui/data_table";
import { useAircraftStatusHistory } from "../hooks/use_aircraft";
import AircraftStatusBadge from "./aircraft_status_badge";

const document_types = [
    { id: "registration", name: "Certificate of Registration" },
    { id: "airworthiness", name: "Certificate of Airworthiness" },
];

export function AircraftStatusHistory({
    aircraft_id,
}: {
    aircraft_id: string;
}) {
    const history = useAircraftStatusHistory();
    return (
        <DataTable
            bounded
            inventory
            caption="Status history"
            rows={history.filter((entry) => entry.aircraft_id === aircraft_id)}
            get_row_key={(entry) => entry.id}
            empty_title="No status updates recorded"
            columns={[
                {
                    id: "date",
                    header: "Effective date",
                    render: (entry) => entry.effective_date || "Not recorded",
                },
                {
                    id: "previous",
                    header: "Previous status",
                    render: (entry) => (
                        <AircraftStatusBadge status={entry.previous_status} />
                    ),
                },
                {
                    id: "status",
                    header: "New status",
                    render: (entry) => (
                        <AircraftStatusBadge status={entry.status} />
                    ),
                },
                {
                    id: "reason",
                    header: "Reason",
                    render: (entry) => entry.reason || "—",
                },
                {
                    id: "notes",
                    header: "Notes",
                    render: (entry) => entry.notes || "—",
                },
            ]}
        />
    );
}

export function AircraftCompliance() {
    return (
        <DataTable
            bounded
            inventory
            caption="Aircraft compliance"
            rows={document_types}
            get_row_key={(row) => row.id}
            columns={[
                {
                    id: "requirement",
                    header: "Requirement",
                    render: (row) => row.name,
                },
                {
                    id: "expiry",
                    header: "Expiry date",
                    render: () => "Not recorded",
                },
                {
                    id: "status",
                    header: "Recorded status",
                    render: () => "Not available",
                },
            ]}
        />
    );
}

export { AircraftDocuments } from "./aircraft_documents";
