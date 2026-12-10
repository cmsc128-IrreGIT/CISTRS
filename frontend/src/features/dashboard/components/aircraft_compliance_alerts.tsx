import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
    aircraft_compliance_service,
    type ComplianceRecord,
} from "../../aircraft/services/aircraft_compliance_service";
import type { AircraftRecord } from "../../aircraft/types/aircraft_types";
import StatusBadge from "../../../shared/components/ui/status_badge";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import Button from "../../../shared/components/ui/button";
import DashboardDate from "./dashboard_date";
import DashboardTable from "./dashboard_table";
import { expiry_alert } from "../utils/dashboard_alerts";

type Alert = {
    aircraft: AircraftRecord;
    record: ComplianceRecord;
    severity: "expired" | "expiring";
};
export default function AircraftComplianceAlerts({
    aircraft,
}: {
    aircraft: AircraftRecord[];
}) {
    const [attempt, set_attempt] = useState(0);
    const [result, set_result] = useState<{
        aircraft: AircraftRecord[];
        attempt: number;
        alerts: Alert[];
        error: boolean;
    }>();
    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            try {
                const alerts: Alert[] = [];
                // Only load on selection; bound concurrent requests for larger fleets.
                for (let i = 0; i < aircraft.length; i += 4) {
                    const batches = await Promise.all(
                        aircraft.slice(i, i + 4).map(async (row) => {
                            const records =
                                await aircraft_compliance_service.list(
                                    row.aircraft_UUID,
                                    controller.signal,
                                );
                            return records.flatMap((record): Alert[] => {
                                const severity = expiry_alert(
                                    record.expiry_date,
                                );
                                return severity
                                    ? [{ aircraft: row, record, severity }]
                                    : [];
                            });
                        }),
                    );
                    if (controller.signal.aborted) return;
                    alerts.push(...batches.flat());
                }
                if (!controller.signal.aborted)
                    set_result({ aircraft, attempt, alerts, error: false });
            } catch {
                if (!controller.signal.aborted)
                    set_result({ aircraft, attempt, alerts: [], error: true });
            }
        }
        void load();
        return () => controller.abort();
    }, [aircraft, attempt]);
    const current =
        result?.aircraft === aircraft && result.attempt === attempt
            ? result
            : undefined;
    if (!current)
        return <ScreenLoading compact label="Loading compliance alerts..." />;
    if (current.error)
        return (
            <div role="alert">
                <p className="text-sm text-red-700">
                    Compliance alerts could not be loaded.
                </p>
                <Button
                    variant="ghost"
                    onClick={() => set_attempt((value) => value + 1)}
                >
                    Retry compliance
                </Button>
            </div>
        );
    return (
        <DashboardTable
            caption="Compliance alerts"
            headers={["Aircraft / requirement", "Expiry", "Status"]}
            scroll
            empty="No recorded expiry alerts within 30 days."
            rows={[...current.alerts]
                .sort((a, b) =>
                    (a.record.expiry_date ?? "").localeCompare(
                        b.record.expiry_date ?? "",
                    ),
                )
                .map(({ aircraft: row, record, severity }) => ({
                    id: record.compliance_UUID,
                    cells: [
                        <div>
                            <Link
                                className="text-link"
                                to={`/aircraft/${row.aircraft_UUID}?tab=compliance`}
                            >
                                {row.registration}
                            </Link>
                            <p className="text-xs text-slate-600">
                                {record.requirement}
                            </p>
                        </div>,
                        <DashboardDate value={record.expiry_date ?? ""} />,
                        <StatusBadge
                            tone={severity === "expired" ? "danger" : "warning"}
                        >
                            {severity === "expired" ? "Expired" : "Expiring"}
                        </StatusBadge>,
                    ],
                }))}
        />
    );
}
