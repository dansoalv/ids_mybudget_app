import { expect, test } from "@playwright/test";

test("cuadra el plan quincenal y muestra un mes sin presupuesto", async ({ page }) => {
  await page.goto("/plan");
  const summary = page.getByRole("region", { name: "Resumen del presupuesto" });
  await expect(summary.getByText("$12,300.00", { exact: true })).toBeVisible();
  await expect(summary.getByText("$7,700.00", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Apartados por cobro" }).getByText("$6,150.00", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Gasto vs. presupuesto" }).getByText("$600.00 disponibles")).toBeVisible();
  await page.getByRole("link", { name: "Mes anterior" }).click();
  await expect(summary.getByText("Configura tu ingreso")).toBeVisible();
  await expect(page.getByRole("table", { name: "Historial de seis meses" }).getByText("Sin plan").first()).toBeVisible();
});
