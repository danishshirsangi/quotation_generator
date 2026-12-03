export type QuotationItem = {
  id: string;
  plantName: string;
  quantity: number | null;
  rate: number | null;
  amount: number | null;
  handwrittenAmount?: number | null;
  confidence?: number | null;
  note?: string;
  approved?: boolean;
  discrepancyAcknowledged?: boolean;
};

export type CompanyDetails = {
  name: string;
  address: string;
  phone: string;
  email: string;
};

export type Quotation = {
  id?: string;
  headline: string;
  project: string;
  date: string;
  customerName: string;
  customerAddress: string;
  items: QuotationItem[];
  transport: number;
  notes: string;
  company: CompanyDetails;
  createdAt?: string;
};

export const DEFAULT_COMPANY: CompanyDetails = {
  name: "SK INSTANT LANDSCAPE GARDENING",
  address: "Belgaum – 590001",
  phone: "9008714542",
  email: "sklandscapers@gmail.com",
};

export const DEFAULT_ITEMS: QuotationItem[] = [
  { id: "1", plantName: "Fencing Bamboo", quantity: 45, rate: 1200, amount: 54000 },
  { id: "2", plantName: "Foxtail Palm", quantity: 25, rate: 2000, amount: 50000 },
  { id: "3", plantName: "Ficus benghalensis", quantity: 15, rate: 1550, amount: 23250 },
];
