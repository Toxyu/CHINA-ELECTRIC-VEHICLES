export function parseEnquiryMessage(message: string | null | undefined): {
  vehicleBrief: string;
  country: string;
  cityOrPort: string;
  quantity: number;
  budget: string;
  notes: string;
};
