import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
    fireEvent,
    render,
    screen,
    within,
    waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import { AircraftDocuments } from "../../src/features/aircraft/components/aircraft_documents";
import {
    aircraft_document_service as service,
    type AircraftDocument,
} from "../../src/features/aircraft/services/aircraft_document_service";

vi.mock(
    "../../src/features/aircraft/services/aircraft_document_service",
    async (importOriginal) => {
        const original =
            await importOriginal<
                typeof import("../../src/features/aircraft/services/aircraft_document_service")
            >();
        return {
            ...original,
            aircraft_document_service: {
                list: vi.fn(),
                create: vi.fn(),
                update: vi.fn(),
                remove: vi.fn(),
                download: vi.fn(),
            },
        };
    },
);

const aircraft_id = "aircraft-1";
const record: AircraftDocument = {
    document_UUID: "document-1",
    aircraft_UUID: aircraft_id,
    name: "Registration certificate",
    document_type: "Certificate of Registration",
    reference: "REG-001",
    date_issued: "2026-12-01T00:00:00Z",
    original_name: "registration.pdf",
    mime_type: "application/pdf",
    size_bytes: 1200,
    uploaded_by: "employee-1",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
};
const pdf = () =>
    new File(["%PDF-1.4\n"], "registration.pdf", { type: "application/pdf" });

function show(features = ["Aircraft"]) {
    return render(
        <AuthContext.Provider
            value={{
                user: {
                    account_UUID: "account-1",
                    emp_UUID: "employee-1",
                    username: "test",
                    position: {
                        position_UUID: "position-1",
                        position_name: "Accountable Manager",
                    },
                    features,
                },
                loading: false,
                error: "",
                retry: vi.fn(),
                login: vi.fn().mockResolvedValue(undefined),
                logout: vi.fn().mockResolvedValue(undefined),
            }}
        >
            <AircraftDocuments
                aircraft_id={aircraft_id}
                registration="RP-C200B"
            />
        </AuthContext.Provider>,
    );
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(service.list).mockResolvedValue([]);
    vi.mocked(service.create).mockResolvedValue(record);
    vi.mocked(service.update).mockResolvedValue(record);
    vi.mocked(service.remove).mockResolvedValue({ deleted: true });
    vi.mocked(service.download).mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

async function open_add(person: ReturnType<typeof userEvent.setup>) {
    await screen.findByText("No documents uploaded");
    await person.click(screen.getByRole("button", { name: "Add documents" }));
    return within(screen.getByRole("dialog", { name: "Add documents" }));
}
async function fill_add(
    person: ReturnType<typeof userEvent.setup>,
    form: ReturnType<typeof within>,
) {
    await person.type(form.getByLabelText(/Document name/), record.name);
    await person.type(
        form.getByLabelText(/Document type/),
        record.document_type,
    );
}
async function open_details(person: ReturnType<typeof userEvent.setup>) {
    await person.click(
        await screen.findByRole("button", { name: `View ${record.name}` }),
    );
    return within(
        screen.getByRole("dialog", { name: "Aircraft document details" }),
    );
}

it("does not request documents without Aircraft access", () => {
    show(["Dashboard"]);
    expect(screen.getByText("Access unavailable")).toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: "Add documents" }),
    ).not.toBeInTheDocument();
    expect(service.list).not.toHaveBeenCalled();
});

it("uploads a document for the selected aircraft and refreshes the table", async () => {
    const person = userEvent.setup();
    vi.mocked(service.list)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([record]);
    show();
    const form = await open_add(person);
    await fill_add(person, form);
    const file = pdf();
    await person.upload(form.getByLabelText(/File upload/), file);
    const submit = form.getByRole("button", {
        name: "Add document",
        exact: true,
    });

    expect(submit).toBeEnabled();
    expect(
        (form.getByLabelText(/File upload/) as HTMLInputElement).files?.[0],
    ).toBe(file);

    const add_form = submit.closest("form");
    if (!add_form) throw new Error("Document form not found");

    fireEvent.submit(add_form);
    expect(
        await screen.findByRole("button", { name: `View ${record.name}` }),
    ).toBeInTheDocument();
    expect(service.create).toHaveBeenCalledWith(
        aircraft_id,
        {
            name: record.name,
            document_type: record.document_type,
            reference: "",
            date_issued: "",
        },
        file,
    );
    expect(service.list).toHaveBeenCalledTimes(2);
});

it("rejects unsupported files before sending an upload request", async () => {
    const person = userEvent.setup({ applyAccept: false });
    show();
    const form = await open_add(person);
    await fill_add(person, form);
    await person.upload(
        form.getByLabelText(/File upload/),
        new File(["text"], "invalid.txt", { type: "text/plain" }),
    );
    expect(
        form.getByText("Choose a PDF, JPG or PNG file."),
    ).toBeInTheDocument();
    expect(
        form.getByRole("button", { name: "Add document", exact: true }),
    ).toBeDisabled();
    expect(service.create).not.toHaveBeenCalled();
});

it("preserves form values after a failed upload", async () => {
    const person = userEvent.setup();
    vi.mocked(service.create).mockRejectedValueOnce(new Error("Upload failed"));
    show();
    const form = await open_add(person);
    await fill_add(person, form);
    const file = pdf();
    const input = form.getByLabelText(/File upload/) as HTMLInputElement;
    await person.upload(input, file);
    const submit = form.getByRole("button", {
        name: "Add document",
        exact: true,
    });

    expect(submit).toBeEnabled();
    expect(
        (form.getByLabelText(/File upload/) as HTMLInputElement).files?.[0],
    ).toBe(file);

    const add_form = submit.closest("form");
    if (!add_form) throw new Error("Document form not found");

    fireEvent.submit(add_form);
    expect(await form.findByRole("alert")).toHaveTextContent("Upload failed");
    expect(form.getByLabelText(/Document name/)).toHaveValue(record.name);
    expect(form.getByLabelText(/Document type/)).toHaveValue(
        record.document_type,
    );
    expect(input.files?.[0]).toBe(file);
    expect(
        form.getByRole("button", { name: "Add document", exact: true }),
    ).toBeEnabled();
});

it("displays document details and requests a download for that document", async () => {
    const person = userEvent.setup();
    vi.mocked(service.list).mockResolvedValue([record]);
    show();
    const details = await open_details(person);
    expect(details.getByText(record.original_name)).toBeInTheDocument();
    expect(details.getByText("RP-C200B")).toBeInTheDocument();
    await person.click(details.getByRole("button", { name: "Download file" }));
    expect(service.download).toHaveBeenCalledWith(aircraft_id, record);
});

it("edits document metadata without requiring a replacement file", async () => {
    const person = userEvent.setup();
    const updated = { ...record, name: "Updated certificate" };
    vi.mocked(service.list)
        .mockResolvedValueOnce([record])
        .mockResolvedValueOnce([updated]);
    vi.mocked(service.update).mockResolvedValue(updated);
    show();
    const details = await open_details(person);
    await person.click(details.getByRole("button", { name: "Edit details" }));
    const form = within(screen.getByRole("dialog", { name: "Edit document" }));
    const date = form.getByLabelText(/Date issued/);
    expect(date).toHaveAttribute("data-date", "2026-12-01");
    await person.click(date);
    await person.click(form.getByRole("button", { name: "2026-12-02" }));
    expect(date).toHaveAttribute("data-date", "2026-12-02");
    const name = form.getByLabelText(/Document name/);
    expect(name).toHaveValue(record.name);
    await person.clear(name);
    await person.type(name, updated.name);
    await person.click(form.getByRole("button", { name: "Save changes" }));
    expect(
        await screen.findByRole("button", { name: `View ${updated.name}` }),
    ).toBeInTheDocument();
    expect(service.update).toHaveBeenCalledWith(
        aircraft_id,
        record.document_UUID,
        {
            name: updated.name,
            document_type: record.document_type,
            reference: record.reference,
            date_issued: "2026-12-02",
        },
        undefined,
    );
});

it("allows a replacement file when editing a document", async () => {
    const person = userEvent.setup();
    vi.mocked(service.list).mockResolvedValue([record]);
    show();
    const details = await open_details(person);
    await person.click(details.getByRole("button", { name: "Edit details" }));
    const form = within(screen.getByRole("dialog", { name: "Edit document" }));
    const file = new File(["%PDF-1.7\n"], "replacement.pdf", {
        type: "application/pdf",
    });
    await person.upload(form.getByLabelText(/Replace file/), file);
    await person.click(form.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
        expect(service.update).toHaveBeenCalledWith(
            aircraft_id,
            record.document_UUID,
            expect.objectContaining({ name: record.name }),
            file,
        ),
    );
    await screen.findByRole("button", { name: `View ${record.name}` });
});

it("requires confirmation before removing a document", async () => {
    const person = userEvent.setup();
    vi.mocked(service.list)
        .mockResolvedValueOnce([record])
        .mockResolvedValueOnce([]);
    show();
    const details = await open_details(person);
    await person.click(
        details.getByRole("button", { name: "Remove", exact: true }),
    );
    const confirmation = within(
        screen.getByRole("dialog", { name: "Remove aircraft document?" }),
    );
    expect(service.remove).not.toHaveBeenCalled();
    await person.click(
        confirmation.getByRole("button", { name: "Remove document" }),
    );
    expect(
        await screen.findByText("No documents uploaded"),
    ).toBeInTheDocument();
    expect(service.remove).toHaveBeenCalledWith(
        aircraft_id,
        record.document_UUID,
    );
});

it("can retry after the document list fails to load", async () => {
    const person = userEvent.setup();
    vi.mocked(service.list).mockRejectedValueOnce(new Error("Network failure"));
    show();
    expect(await screen.findByText("Network failure")).toBeInTheDocument();
    await person.click(screen.getByRole("button", { name: "Try Again" }));
    expect(
        await screen.findByText("No documents uploaded"),
    ).toBeInTheDocument();
    expect(service.list).toHaveBeenCalledTimes(2);
});

// Native dialog methods are unavailable in the test environment.
if (typeof HTMLDialogElement.prototype.showModal !== "function") {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
        configurable: true,
        value: function (this: HTMLDialogElement) {
            this.open = true;
        },
    });
}

if (typeof HTMLDialogElement.prototype.close !== "function") {
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
        configurable: true,
        value: function (this: HTMLDialogElement) {
            this.open = false;
        },
    });
}
