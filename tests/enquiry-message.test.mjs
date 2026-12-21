import test from "node:test";
import assert from "node:assert/strict";
import { parseEnquiryMessage } from "../lib/enquiry-message.mjs";

test("parses the enquiry payload stored in the live enquiries.message column", () => {
  assert.deepEqual(parseEnquiryMessage([
    "Vehicle: BYD Seal",
    "Destination country: Kenya",
    "City / port: Mombasa",
    "Quantity: 2",
    "Budget: USD 30,000",
    "Additional notes: Left-hand drive",
  ].join("\n")), {
    vehicleBrief: "BYD Seal",
    country: "Kenya",
    cityOrPort: "Mombasa",
    quantity: 2,
    budget: "USD 30,000",
    notes: "Left-hand drive",
  });
});

test("legacy or incomplete enquiry messages return safe defaults", () => {
  assert.deepEqual(parseEnquiryMessage(null), {
    vehicleBrief: "Vehicle enquiry",
    country: "",
    cityOrPort: "",
    quantity: 1,
    budget: "",
    notes: "",
  });
});
