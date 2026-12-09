import { beforeEach, describe, expect, it, vi } from "vitest";

const { deleteRow, eq, from, redirect, requireUser, upsert } = vi.hoisted(() => ({
  deleteRow: vi.fn(),
  eq: vi.fn(),
  from: vi.fn(),
  redirect: vi.fn(),
  requireUser: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/auth", () => ({ requireUser }));

import { deleteTransferAccount, saveTransferAccount } from "./actions";

describe("transfer account actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    upsert.mockResolvedValue({ error: null });
    eq.mockResolvedValue({ error: null });
    deleteRow.mockReturnValue({ eq });
    from.mockReturnValue({ delete: deleteRow, upsert });
    requireUser.mockResolvedValue({
      supabase: { from },
      user: { id: "f76642c1-64db-4dd1-8b42-5ba89092b63f" },
    });
    redirect.mockImplementation((path: string) => {
      throw new Error(`REDIRECT:${path}`);
    });
  });

  it("guarda únicamente la cuenta del usuario autenticado", async () => {
    const formData = new FormData();
    formData.set("accountHolderName", "Daniel Sosa");
    formData.set("bankName", "Banco de prueba");
    formData.set("clabe", "123 456 78901234567 3");

    await expect(saveTransferAccount(formData)).rejects.toThrow(
      "REDIRECT:/profile?transfer=saved#transfer-account",
    );
    expect(from).toHaveBeenCalledWith("transfer_accounts");
    expect(upsert).toHaveBeenCalledWith({
      user_id: "f76642c1-64db-4dd1-8b42-5ba89092b63f",
      account_holder_name: "Daniel Sosa",
      bank_name: "Banco de prueba",
      clabe: "123456789012345673",
    }, { onConflict: "user_id" });
  });

  it("rechaza una CLABE con dígito verificador incorrecto", async () => {
    const formData = new FormData();
    formData.set("accountHolderName", "Daniel Sosa");
    formData.set("bankName", "Banco de prueba");
    formData.set("clabe", "123456789012345674");

    await expect(saveTransferAccount(formData)).rejects.toThrow(
      "REDIRECT:/profile?transfer=invalid#transfer-account",
    );
    expect(requireUser).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("permite eliminar los datos bancarios propios", async () => {
    await expect(deleteTransferAccount()).rejects.toThrow(
      "REDIRECT:/profile?transfer=deleted#transfer-account",
    );
    expect(deleteRow).toHaveBeenCalledOnce();
    expect(eq).toHaveBeenCalledWith(
      "user_id",
      "f76642c1-64db-4dd1-8b42-5ba89092b63f",
    );
  });
});
