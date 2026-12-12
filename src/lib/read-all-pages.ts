import "server-only";

// Keep pages smaller than the PostgREST row cap.
const pageSize = 500;

export async function readAllPages<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await read(offset, offset + pageSize - 1);
    if (offset > 0 && error?.code === "PGRST103") return rows;
    if (error || !data) throw new Error("No se pudieron consultar todos los registros del presupuesto.");
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}
