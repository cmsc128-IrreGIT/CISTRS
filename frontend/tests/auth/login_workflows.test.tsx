import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import AuthProvider from "../../src/features/auth/components/auth_provider";
import LoginPage from "../../src/features/auth/pages/login_page";
import SignupPage from "../../src/features/auth/pages/signup_page";
import ForgotPasswordPage from "../../src/features/auth/pages/forgot_password_page";
import { get_token } from "../../src/shared/api/client";

function mount() {
    render(
        <MemoryRouter initialEntries={["/login"]}>
            <AuthProvider>
                <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/signup" element={<SignupPage />} />
                    <Route
                        path="/forgot-password"
                        element={<ForgotPasswordPage />}
                    />
                </Routes>
            </AuthProvider>
        </MemoryRouter>,
    );
}

afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

it("shows each missing field, focuses the first error and clears only the edited field", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    mount();
    const person = userEvent.setup();
    const username = screen.getByLabelText("Username");
    const password = screen.getByLabelText("Password");
    await person.click(screen.getByRole("button", { name: "Log in" }));
    expect(username).toHaveFocus();
    expect(username).toHaveAttribute("aria-invalid", "true");
    expect(password).toHaveAccessibleDescription("Password is required.");
    await person.type(username, "pilot.one");
    expect(username).not.toHaveAttribute("aria-invalid");
    expect(password).toHaveAttribute("aria-invalid", "true");
    await person.click(screen.getByRole("button", { name: "Log in" }));
    expect(password).toHaveFocus();
    expect(fetcher).not.toHaveBeenCalled();
});

it.each([
    [401, "Invalid username or password", "Invalid username or password."],
    [
        403,
        "This account is not active. Contact an administrator.",
        "Your account is inactive and cannot sign in. Contact your administrator for help restoring access.",
    ],
    [
        403,
        "Internal private account information",
        "Your account cannot sign in. Contact your administrator.",
    ],
])(
    "shows safe sign-in feedback for HTTP %s (%s)",
    async (status, message, expected) => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(Response.json({ message }, { status })),
        );
        mount();
        const person = userEvent.setup();
        await person.type(screen.getByLabelText("Username"), "pilot.one");
        await person.type(screen.getByLabelText("Password"), "wrong-password");
        await person.click(screen.getByRole("button", { name: "Log in" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(expected);
        const inactive =
            status === 403 &&
            message === "This account is not active. Contact an administrator.";
        const submit = screen.getByRole("button", { name: "Log in" });
        if (inactive) {
            expect(submit).toBeDisabled();
            expect(
                screen.getByRole("link", { name: "Contact administrator" }),
            ).toBeInTheDocument();
        } else {
            expect(submit).toBeEnabled();
            expect(
                screen.queryByRole("link", { name: "Contact administrator" }),
            ).not.toBeInTheDocument();
        }
        expect(get_token()).toBeNull();
        expect(screen.getByLabelText("Username")).not.toHaveAttribute(
            "aria-invalid",
        );
        expect(screen.getByLabelText("Password")).not.toHaveAttribute(
            "aria-invalid",
        );
    },
);

it.each(["Contact your Administrator", "Forgot password?"])(
    "opens %s with an approved email link and returns to login",
    async (name) => {
        vi.stubEnv("VITE_SUPPORT_WHATSAPP", "");
        vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid");
        mount();
        const person = userEvent.setup();
        await person.click(screen.getByRole("link", { name }));
        const email_trigger = await screen.findByRole("button", {
            name: "Email support@example.invalid",
        });
        expect(email_trigger).toHaveAttribute("aria-expanded", "false");
        expect(
            screen.queryByRole("group", { name: "Email options" }),
        ).not.toBeInTheDocument();
        await userEvent.click(email_trigger);
        expect(email_trigger).toHaveAttribute("aria-expanded", "true");
        expect(
            screen.getByRole("link", { name: "Open email app" }),
        ).toHaveAttribute("href", "mailto:support@example.invalid");
        const gmail = screen.getByRole("link", { name: /Open in Gmail/ });
        expect(gmail).toHaveAttribute(
            "href",
            "https://mail.google.com/mail/?view=cm&fs=1&to=support%40example.invalid",
        );
        expect(gmail).toHaveAttribute("target", "_blank");
        expect(gmail).toHaveAttribute("rel", "noopener noreferrer");
        expect(gmail).toHaveAttribute("referrerpolicy", "no-referrer");
        expect(
            screen.getByText(/Never share your password/),
        ).toBeInTheDocument();
        await person.click(screen.getByRole("link", { name: "Back to login" }));
        expect(
            await screen.findByRole("button", { name: "Log in" }),
        ).toBeInTheDocument();
    },
);

it.each(["", "support@example.invalid?body=secret"])(
    "does not show an unconfigured or malformed contact (%s)",
    async (email) => {
        vi.stubEnv("VITE_SUPPORT_WHATSAPP", "");
        vi.stubEnv("VITE_SUPPORT_EMAIL", email);
        mount();
        await userEvent.click(
            screen.getByRole("link", { name: "Forgot password?" }),
        );
        expect(
            await screen.findByText(/email address has not been configured/),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: /^Email / }),
        ).not.toBeInTheDocument();
        expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    },
);

it("rejects an oversized password without sending it to the API", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    mount();
    const person = userEvent.setup();
    await person.type(screen.getByLabelText("Username"), "pilot.one");
    const password = screen.getByLabelText("Password");
    fireEvent.change(password, { target: { value: "x".repeat(1025) } });
    await person.click(screen.getByRole("button", { name: "Log in" }));
    expect(password).toHaveFocus();
    expect(password).toHaveAccessibleDescription(
        "Password must be 1,024 characters or fewer.",
    );
    expect(fetcher).not.toHaveBeenCalled();
});

it("shows safe retry feedback for rate-limited sign-in", async () => {
    vi.stubGlobal(
        "fetch",
        vi
            .fn()
            .mockResolvedValue(
                Response.json(
                    { message: "internal throttling detail" },
                    { status: 429 },
                ),
            ),
    );
    mount();
    const person = userEvent.setup();
    await person.type(screen.getByLabelText("Username"), "pilot.one");
    await person.type(screen.getByLabelText("Password"), "wrong-password");
    await person.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
        "Too many sign-in attempts. Wait a moment and try again.",
    );
    expect(get_token()).toBeNull();
});

it("clears only the username and restores focus without submitting", async () => {
    const fetcher = vi
        .fn()
        .mockResolvedValue(
            Response.json(
                { message: "Invalid username or password" },
                { status: 401 },
            ),
        );
    vi.stubGlobal("fetch", fetcher);
    mount();
    const person = userEvent.setup();
    const username = screen.getByLabelText("Username");
    const password = screen.getByLabelText("Password");
    expect(
        screen.queryByRole("button", { name: "Clear username" }),
    ).not.toBeInTheDocument();
    await person.type(username, "pilot.one");
    await person.type(password, "wrong-password");
    await person.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
        "Invalid username or password.",
    );
    await person.click(screen.getByRole("button", { name: "Clear username" }));
    expect(username).toHaveValue("");
    expect(username).toHaveFocus();
    expect(password).toHaveValue("wrong-password");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: "Clear username" }),
    ).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
});

it.each(["Contact your Administrator", "Forgot password?"])(
    "offers approved public contact methods on %s without sending data",
    async (name) => {
        // Reserved fictional US number; no real staff contact or network request.
        vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid");
        vi.stubEnv("VITE_SUPPORT_WHATSAPP", "+12025550142");
        const fetcher = vi.fn();
        vi.stubGlobal("fetch", fetcher);
        mount();
        const person = userEvent.setup();
        await person.type(screen.getByLabelText("Username"), "private-user");
        await person.type(
            screen.getByLabelText("Password"),
            "private-password",
        );
        await person.click(screen.getByRole("link", { name }));
        const email_trigger = await screen.findByRole("button", {
            name: "Email support@example.invalid",
        });
        expect(email_trigger).toHaveAttribute("aria-expanded", "false");
        expect(
            screen.queryByRole("group", { name: "Email options" }),
        ).not.toBeInTheDocument();
        await userEvent.click(email_trigger);
        expect(email_trigger).toHaveAttribute("aria-expanded", "true");
        expect(
            screen.getByRole("link", { name: "Open email app" }),
        ).toHaveAttribute("href", "mailto:support@example.invalid");
        const gmail = screen.getByRole("link", { name: /Open in Gmail/ });
        expect(gmail).toHaveAttribute(
            "href",
            "https://mail.google.com/mail/?view=cm&fs=1&to=support%40example.invalid",
        );
        expect(gmail).toHaveAttribute("target", "_blank");
        expect(gmail).toHaveAttribute("rel", "noopener noreferrer");
        expect(gmail).toHaveAttribute("referrerpolicy", "no-referrer");
        const whatsapp = screen.getByRole("link", { name: /Chat on WhatsApp/ });
        expect(whatsapp).toHaveAttribute(
            "href",
            "https://api.whatsapp.com/send?phone=12025550142",
        );
        expect(whatsapp).toHaveTextContent("+12025550142");
        expect(whatsapp).toHaveAttribute("target", "_blank");
        expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");
        expect(whatsapp).toHaveAttribute("referrerpolicy", "no-referrer");
        expect(whatsapp.getAttribute("href")).not.toContain("private-");
        expect(fetcher).not.toHaveBeenCalled();
        expect(get_token()).toBeNull();
    },
);

it.each([
    "",
    "https://evil.example",
    "12025550142?text=secret",
    "12025550142/other",
    "0001234567",
    "12025550142123456",
])("rejects malformed or missing WhatsApp contact (%s)", async (number) => {
    vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid?body=secret");
    vi.stubEnv("VITE_SUPPORT_WHATSAPP", number);
    mount();
    await userEvent.click(
        screen.getByRole("link", { name: "Forgot password?" }),
    );
    expect(
        await screen.findByText(/email address has not been configured/),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: /Chat on WhatsApp/ }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: /^Email / }),
    ).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
});

it("shows WhatsApp alone when email is missing", async () => {
    vi.stubEnv("VITE_SUPPORT_EMAIL", "");
    vi.stubEnv("VITE_SUPPORT_WHATSAPP", "12025550142");
    mount();
    await userEvent.click(
        screen.getByRole("link", { name: "Contact your Administrator" }),
    );
    expect(
        await screen.findByRole("link", { name: /Chat on WhatsApp/ }),
    ).toHaveAttribute(
        "href",
        "https://api.whatsapp.com/send?phone=12025550142",
    );
    expect(
        screen.queryByRole("button", { name: /^Email / }),
    ).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
});

it("keeps an approved email when WhatsApp configuration is invalid", async () => {
    vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid");
    vi.stubEnv("VITE_SUPPORT_WHATSAPP", "javascript:alert(1)");
    mount();
    await userEvent.click(
        screen.getByRole("link", { name: "Forgot password?" }),
    );
    const email_trigger = await screen.findByRole("button", {
        name: "Email support@example.invalid",
    });
    expect(email_trigger).toHaveAttribute("aria-expanded", "false");
    expect(
        screen.queryByRole("group", { name: "Email options" }),
    ).not.toBeInTheDocument();
    await userEvent.click(email_trigger);
    expect(email_trigger).toHaveAttribute("aria-expanded", "true");
    expect(
        screen.getByRole("link", { name: "Open email app" }),
    ).toHaveAttribute("href", "mailto:support@example.invalid");
    const gmail = screen.getByRole("link", { name: /Open in Gmail/ });
    expect(gmail).toHaveAttribute(
        "href",
        "https://mail.google.com/mail/?view=cm&fs=1&to=support%40example.invalid",
    );
    expect(gmail).toHaveAttribute("target", "_blank");
    expect(gmail).toHaveAttribute("rel", "noopener noreferrer");
    expect(gmail).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(
        screen.queryByRole("link", { name: /Chat on WhatsApp/ }),
    ).not.toBeInTheDocument();
});

it("opens email options with the keyboard and restores focus on Escape", async () => {
    vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid");
    vi.stubEnv("VITE_SUPPORT_WHATSAPP", "12025550142");
    mount();
    const person = userEvent.setup();
    await person.click(screen.getByRole("link", { name: "Forgot password?" }));
    const trigger = screen.getByRole("button", {
        name: "Email support@example.invalid",
    });
    trigger.focus();
    await person.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await person.tab();
    expect(screen.getByRole("link", { name: /Open in Gmail/ })).toHaveFocus();
    await person.tab();
    expect(screen.getByRole("link", { name: "Open email app" })).toHaveFocus();
    await person.tab();
    expect(
        screen.getByRole("button", { name: "Copy email address" }),
    ).toHaveFocus();
    await person.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
        screen.queryByRole("group", { name: "Email options" }),
    ).not.toBeInTheDocument();
});

it("dismisses email options on outside click and when focus leaves", async () => {
    vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid");
    vi.stubEnv("VITE_SUPPORT_WHATSAPP", "12025550142");
    mount();
    const person = userEvent.setup();
    await person.click(
        screen.getByRole("link", { name: "Contact your Administrator" }),
    );
    const trigger = screen.getByRole("button", {
        name: "Email support@example.invalid",
    });
    await person.click(trigger);
    await person.click(screen.getByText("Administrator contact"));
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await person.click(trigger);
    await person.tab();
    await person.tab();
    await person.tab();
    await person.tab();
    expect(
        screen.getByRole("link", { name: /Chat on WhatsApp/ }),
    ).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
});

it.each([true, false])(
    "reports clipboard result without sending data (success: %s)",
    async (success) => {
        vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid");
        vi.stubEnv("VITE_SUPPORT_WHATSAPP", "");
        const fetcher = vi.fn();
        vi.stubGlobal("fetch", fetcher);
        mount();
        const person = userEvent.setup();
        const write = vi.spyOn(navigator.clipboard, "writeText");
        if (success) write.mockResolvedValue(undefined);
        else write.mockRejectedValue(new Error("Clipboard denied"));
        try {
            await person.click(
                screen.getByRole("link", { name: "Forgot password?" }),
            );
            const trigger = screen.getByRole("button", {
                name: "Email support@example.invalid",
            });
            await person.click(trigger);
            await person.click(
                screen.getByRole("button", { name: "Copy email address" }),
            );
            expect(write).toHaveBeenCalledExactlyOnceWith(
                "support@example.invalid",
            );
            expect(
                await screen.findByText(
                    success
                        ? "Email copied to clipboard."
                        : "Could not copy the email. Please copy it manually.",
                ),
            ).toBeInTheDocument();
            expect(trigger).toHaveFocus();
            expect(trigger).toHaveAttribute("aria-expanded", "false");
            expect(fetcher).not.toHaveBeenCalled();
            expect(get_token()).toBeNull();
        } finally {
            write.mockRestore();
        }
    },
);

it.each(["Username", "Password"])(
    "blocks inactive-account resubmission until %s is edited",
    async (field) => {
        const fetcher = vi.fn().mockResolvedValue(
            Response.json(
                {
                    message:
                        "This account is not active. Contact an administrator.",
                },
                { status: 403 },
            ),
        );
        vi.stubGlobal("fetch", fetcher);
        mount();
        const person = userEvent.setup();
        await person.type(screen.getByLabelText("Username"), "pilot.one");
        await person.type(screen.getByLabelText("Password"), "test-password");
        const submit = screen.getByRole("button", { name: "Log in" });
        await person.click(submit);
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Account inactive",
        );
        expect(submit).toBeDisabled();
        const form = submit.closest("form");
        if (!form) throw new Error("Login form missing");
        fireEvent.submit(form);
        expect(fetcher).toHaveBeenCalledTimes(1);
        await person.type(screen.getByLabelText(field), "x");
        expect(submit).toBeEnabled();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(get_token()).toBeNull();
    },
);

it("opens account reactivation assistance without transferring credentials", async () => {
    vi.stubEnv("VITE_SUPPORT_EMAIL", "support@example.invalid");
    vi.stubEnv("VITE_SUPPORT_WHATSAPP", "12025550142");
    const fetcher = vi.fn().mockResolvedValue(
        Response.json(
            {
                message:
                    "This account is not active. Contact an administrator.",
            },
            { status: 403 },
        ),
    );
    vi.stubGlobal("fetch", fetcher);
    mount();
    const person = userEvent.setup();
    await person.type(screen.getByLabelText("Username"), "private-user");
    await person.type(screen.getByLabelText("Password"), "private-password");
    await person.click(screen.getByRole("button", { name: "Log in" }));
    const contact = await screen.findByRole("link", {
        name: "Contact administrator",
    });
    expect(contact).toHaveAttribute("href", "/forgot-password?reason=inactive");
    await person.click(contact);
    expect(
        await screen.findByRole("heading", { name: "Restore account access" }),
    ).toBeInTheDocument();
    expect(
        screen.getByText(
            "Contact your administrator to request account reactivation.",
        ),
    ).toBeInTheDocument();
    const email = screen.getByRole("button", {
        name: "Email support@example.invalid",
    });
    await person.click(email);
    expect(
        screen.getByRole("link", { name: "Open email app" }),
    ).toHaveAttribute("href", "mailto:support@example.invalid");
    expect(screen.getByRole("link", { name: /Open in Gmail/ })).toHaveAttribute(
        "href",
        "https://mail.google.com/mail/?view=cm&fs=1&to=support%40example.invalid",
    );
    expect(
        screen.getByRole("link", { name: /Chat on WhatsApp/ }),
    ).toHaveAttribute(
        "href",
        "https://api.whatsapp.com/send?phone=12025550142",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(get_token()).toBeNull();
    await person.click(screen.getByRole("link", { name: "Back to login" }));
    expect(await screen.findByRole("button", { name: "Log in" })).toBeEnabled();
    expect(screen.getByLabelText("Username")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
});
