import DateRangeCalendar from "../../../shared/components/forms/date_range_calendar";
import { personnel_date } from "../utils/personnel_records";

type Props = {
    start: string;
    end: string | null;
    blocked_dates: readonly string[];
    disabled: boolean;
    on_change: (start: string, end: string | null) => void;
};

export default function AvailabilityRangePicker(props: Props) {
    return (
        <DateRangeCalendar
            {...props}
            label="Availability date range"
            format_date={personnel_date}
        />
    );
}
