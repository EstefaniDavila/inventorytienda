export interface StockPresentationLike {
  name: string;
  quantity_in_base_units: number;
  active?: boolean;
  can_be_sold?: boolean;
}

function pluralizeUnit(unit: string, qty: number): string {
  const clean = unit.trim();
  if (!clean) return qty === 1 ? 'unidad' : 'unidades';
  if (qty === 1) return clean;
  if (clean.endsWith('s') || clean.endsWith('S')) return clean;
  return `${clean}s`;
}

export function formatNumberClean(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/**
 * Formats stock in base units and, when a pack presentation exists (e.g. Frasco x 30),
 * returns both the human-friendly container breakdown and the total loose units.
 */
export function formatStockWithPacks(
  currentStock: number,
  baseUnit: string,
  presentations?: StockPresentationLike[]
): { primary: string; detail: string | null } {
  const stock = Number(currentStock) || 0;
  const unitLabel = pluralizeUnit(baseUnit || 'unidad', stock);
  const baseText = `${formatNumberClean(stock)} ${unitLabel}`;

  const packs = (presentations || [])
    .filter((pr) => pr.active !== false && pr.can_be_sold !== false && Number(pr.quantity_in_base_units) > 1)
    .sort((a, b) => Number(b.quantity_in_base_units) - Number(a.quantity_in_base_units));

  if (packs.length === 0 || stock <= 0) {
    return { primary: baseText, detail: null };
  }

  const mainPack = packs[0];
  const packQty = Number(mainPack.quantity_in_base_units);
  const packShortName = mainPack.name.split(/\s+x\s+/i)[0].trim() || mainPack.name;
  const wholePacks = Math.floor(stock / packQty);
  const remainder = Math.round((stock - wholePacks * packQty) * 100) / 100;

  if (wholePacks <= 0) {
    return { primary: baseText, detail: `(< 1 ${packShortName})` };
  }

  const packLabel = pluralizeUnit(packShortName, wholePacks);
  if (remainder <= 0) {
    return {
      primary: `${wholePacks} ${packLabel}`,
      detail: `(${baseText})`,
    };
  }

  return {
    primary: `${wholePacks} ${packLabel} + ${formatNumberClean(remainder)} ${pluralizeUnit(baseUnit, remainder)}`,
    detail: `(${baseText})`,
  };
}
