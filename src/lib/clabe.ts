const clabeLength = 18;
const checksumWeights = [3, 7, 1] as const;

export function normalizeClabe(value: string) {
  return value.replace(/\D/g, "");
}

export function isValidClabe(value: string) {
  const clabe = normalizeClabe(value);
  if (!/^\d{18}$/.test(clabe)) return false;

  const checksum = clabe
    .slice(0, clabeLength - 1)
    .split("")
    .reduce((total, digit, index) => {
      const weight = checksumWeights[index % checksumWeights.length]!;
      return total + Number(digit) * weight;
    }, 0);
  const expectedDigit = (10 - (checksum % 10)) % 10;

  return expectedDigit === Number(clabe.at(-1));
}

export function maskClabe(value: string) {
  const clabe = normalizeClabe(value);
  return clabe.length === clabeLength ? `•••• ${clabe.slice(-4)}` : "Sin CLABE";
}
