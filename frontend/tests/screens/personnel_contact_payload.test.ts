import { describe, expect, it, vi } from "vitest";
import {
    create_personnel,
    update_personnel,
} from "../../src/features/personnel/services/personnel_service";
import type { PersonnelInput } from "../../src/features/personnel/types/personnel_types";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("../../src/shared/api/client", () => ({
    api,
    availabilityApi: {},
    documentsApi: {},
    licensesApi: {},
}));
const values: PersonnelInput = {
    emp_number: "",
    f_name: "Demo",
    l_name: "Employee",
    date_of_birth: "1990-01-01",
    sex: "Female",
    date_hired: "2020-01-01",
    department: "Flight Operations",
    base_UUID: "base",
    emp_status_UUID: "status",
    position_UUID: "position",
    personnel_category_UUID: "category",
    record_status: "Active",
    work_email: "demo@example.test",
    contact_number: "+639123456789",
};
const response = {
    ...values,
    emp_UUID: "employee",
    emp_number: "SA-0021",
    contacts: [
        {
            contact: {
                contact_type: "Email",
                contact_value: values.work_email,
            },
        },
        {
            contact: {
                contact_type: "Phone",
                contact_value: values.contact_number,
            },
        },
    ],
};
describe("Personnel contact requests", () => {
    it("omits a new ID, sends contacts, and uses the server-assigned number", async () => {
        api.mockResolvedValueOnce(response);
        const saved = await create_personnel(values);
        const body = JSON.parse(api.mock.lastCall![1].body);
        expect(body).not.toHaveProperty("emp_number");
        expect(body).toMatchObject({
            work_email: values.work_email,
            contact_number: values.contact_number,
        });
        expect(saved.employee_number).toBe("SA-0021");
        expect(saved.email).toBe(values.work_email);
        expect(saved.phone).toBe(values.contact_number);
    });
    it("keeps contact values in multipart requests with a profile photo", async () => {
        api.mockResolvedValueOnce(response);
        await create_personnel(
            values,
            new File(["photo"], "photo.png", { type: "image/png" }),
        );
        const body = api.mock.lastCall![1].body as FormData;
        expect(body.has("emp_number")).toBe(false);
        expect(body.get("work_email")).toBe(values.work_email);
        expect(body.get("contact_number")).toBe(values.contact_number);
        expect(body.get("photo")).toBeInstanceOf(File);
    });
    it("can clear an existing contact without changing the employee ID", async () => {
        api.mockResolvedValueOnce(response);
        await update_personnel("employee", { work_email: null });
        expect(api.mock.lastCall![0]).toBe("/personnel/employees/employee");
        expect(JSON.parse(api.mock.lastCall![1].body)).toEqual({
            work_email: null,
        });
    });
});
