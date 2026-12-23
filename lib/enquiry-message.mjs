const valueFor = (lines, prefix) => {
  const line = lines.find(item => item.startsWith(prefix));
  return line ? line.slice(prefix.length).trim() : "";
};

export function parseEnquiryMessage(message) {
  const lines = String(message ?? "").split(/\r?\n/);
  const quantityValue = Number(valueFor(lines, "Quantity: "));
  return {
    vehicleBrief: valueFor(lines, "Vehicle: ") || "Vehicle enquiry",
    country: valueFor(lines, "Destination country: "),
    cityOrPort: valueFor(lines, "City / port: "),
    quantity: Number.isSafeInteger(quantityValue) && quantityValue > 0 ? quantityValue : 1,
    budget: valueFor(lines, "Budget: "),
    notes: valueFor(lines, "Additional notes: "),
  };
}
