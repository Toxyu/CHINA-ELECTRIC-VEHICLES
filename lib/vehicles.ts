type DbCar = Record<string, any>;

export function mapCar(row: DbCar, includePrivate = false) {
  const rawImages = Array.isArray(row.images) ? row.images : [];
  const images = rawImages.flatMap((item) => {
    if (typeof item === "string" && item.trim()) return [{ url: item, alt: `${row.make} ${row.model}` }];
    if (item && typeof item.url === "string") return [{ url: item.url, alt: typeof item.alt === "string" ? item.alt : `${row.make} ${row.model}` }];
    return [];
  });
  if (!images.length && typeof row.photo_url === "string" && row.photo_url) {
    images.push({ url: row.photo_url, alt: `${row.make} ${row.model}` });
  }
  return {
    id: row.id,
    stockReference: row.stock_reference || row.id,
    model: row.model,
    trim: row.trim ?? null,
    year: row.year,
    condition: row.condition || "NEW",
    mileageKm: row.mileage_km ?? 0,
    batteryKwh: row.battery_kwh ?? null,
    rangeKm: row.range_km ?? null,
    chargingSpec: row.charging_spec ?? null,
    driveConfiguration: row.drive_configuration ?? null,
    transmission: row.transmission ?? null,
    exteriorColour: row.exterior_colour ?? null,
    interiorColour: row.interior_colour ?? null,
    ...(includePrivate ? { vin: row.vin ?? null, supplierId: row.supplier_id ?? null } : {}),
    description: row.description || "",
    bodyType: row.body_type || "SUV",
    currency: row.currency || (row.price_kes ? "KES" : "USD"),
    exportPrice: String(row.export_price ?? (row.currency === "KES" ? row.price_kes : row.price_usd) ?? 0),
    manufacturer: { name: row.make },
    images,
    availability: row.availability,
    verifiedAt: row.verified_at ?? null,
    verified: Boolean(row.is_verified),
    createdAt: row.created_at,
  };
}

export function carToDb(value: Record<string, any>) {
  const currency = String(value.currency || "USD").toUpperCase();
  const price = Number(value.exportPrice);
  const verified = Boolean(value.verified);
  const availability = String(value.availability || "PENDING_VERIFICATION");
  const images = Array.isArray(value.images) ? value.images : [];
  return {
    stock_reference: value.stockReference,
    make: value.manufacturer,
    model: value.model,
    trim: value.trim || null,
    year: Number(value.year),
    condition: value.condition,
    mileage_km: Number(value.mileageKm || 0),
    battery_kwh: value.batteryKwh ?? null,
    range_km: value.rangeKm ?? null,
    charging_spec: value.chargingSpec || null,
    drive_configuration: value.driveConfiguration || null,
    transmission: value.transmission || null,
    exterior_colour: value.exteriorColour || null,
    interior_colour: value.interiorColour || null,
    vin: value.vin || null,
    description: value.description,
    body_type: value.bodyType,
    currency,
    export_price: price,
    price_kes: currency === "KES" ? price : null,
    price_usd: currency === "USD" ? price : null,
    availability,
    is_verified: verified,
    verified_at: verified ? new Date().toISOString() : null,
    is_active: verified && availability === "AVAILABLE",
    images,
    photo_url: images[0]?.url || null,
    supplier_id: value.supplierId || null,
    specs: {
      driveConfiguration: value.driveConfiguration || null,
      chargingSpec: value.chargingSpec || null,
      transmission: value.transmission || null,
    },
  };
}
