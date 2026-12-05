import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignupForm } from "./signup-form";

const navigation = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => navigation }));

describe("SignupForm", () => {
  beforeEach(() => {
    navigation.replace.mockReset();
    navigation.refresh.mockReset();
    vi.unstubAllGlobals();
  });

  it("collects a display name and the approved account credentials", () => {
    render(<SignupForm />);
    expect(screen.getByLabelText("Display Name")).toBeRequired();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Confirm Password")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Create Account" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/phone|verification/i)).not.toBeInTheDocument();
  });

  it("keeps Password and Confirm Password visibility independent", async () => {
    const user = userEvent.setup();
    render(<SignupForm />);
    const password = screen.getByLabelText("Password");
    const confirmation = screen.getByLabelText("Confirm Password");
    const toggles = screen.getAllByRole("button", { name: "Show password" });
    expect(toggles).toHaveLength(2);
    await user.click(toggles[0]!);
    expect(password).toHaveAttribute("type", "text");
    expect(confirmation).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-controls", "signup-password");
    await user.click(toggles[1]!);
    expect(confirmation).toHaveAttribute("type", "text");
  });

  it("blocks mismatched and short passwords before the request and focuses the first invalid field", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    const user = userEvent.setup();
    render(<SignupForm />);
    await user.type(screen.getByLabelText("Display Name"), "Raiyan");
    await user.type(screen.getByLabelText("Email"), "raiyan@test.io");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.type(screen.getByLabelText("Confirm Password"), "different");
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    expect(await screen.findByText("Password must be at least 8 characters.")).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Password")).toHaveFocus();
  });

  it("shows registration capacity errors without navigating away", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ error: "New account registration is temporarily at capacity. Please try again later." }),
      { status: 503, headers: { "content-type": "application/json" } },
    )));
    const user = userEvent.setup();
    render(<SignupForm />);
    await user.type(screen.getByLabelText("Display Name"), "New member");
    await user.type(screen.getByLabelText("Email"), "other@test.io");
    await user.type(screen.getByLabelText("Password"), "new-password");
    await user.type(screen.getByLabelText("Confirm Password"), "new-password");
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("New account registration is temporarily at capacity.");
    expect(screen.getByLabelText("Email")).toHaveFocus();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("offers Sign in and reset actions for an existing account", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ code: "ACCOUNT_EXISTS", error: "An account already exists for this email. Sign in or reset your password." }),
      { status: 409, headers: { "content-type": "application/json" } },
    )));
    const user = userEvent.setup();
    render(<SignupForm />);
    await user.type(screen.getByLabelText("Display Name"), "Raiyan");
    await user.type(screen.getByLabelText("Email"), "raiyan@test.io");
    await user.type(screen.getByLabelText("Password"), "new-password");
    await user.type(screen.getByLabelText("Confirm Password"), "new-password");
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "reset your password" })).toHaveAttribute("href", "/forgot-password");
  });

  it("takes new users to verification after signup", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ status: "verification-required", verificationEmailSent: true }),
      { status: 201, headers: { "content-type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SignupForm />);
    await user.type(screen.getByLabelText("Email"), "raiyan@test.io");
    await user.type(screen.getByLabelText("Password"), "new-password");
    await user.type(screen.getByLabelText("Confirm Password"), "new-password");
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    expect(await screen.findByText("Enter your display name.")).toBeInTheDocument();
    expect(screen.getByLabelText("Display Name")).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Display Name"), "  রাইয়ান  ");
    await user.click(screen.getByRole("button", { name: "Create Account" }));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/verify-email"));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ displayName: "রাইয়ান" });
  });
});
