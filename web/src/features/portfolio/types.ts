export type Kind =
  | "fx_buy"
  | "fx_sell"
  | "deposit"
  | "withdrawal"
  | "dividend"
  | "fee"
  | "tax"
  | "buy"
  | "sell";
export type Movement = {
  id: number | null;
  revision: number | null;
  day: string;
  kind: Kind;
  amount: string;
  symbol: string;
  memo: string;
  balance: number;
  currency: "USD" | "KRW";
  krw: string;
  won_balance: number;
  clock: string;
  rate: string;
  commission: string;
};

export type Rate = { day: string; rate: number };
export type Daily = {
  fx?: Rate;
  negative?: boolean;
  day: string;
  value: number | null;
  factor: number | null;
  cash: number;
  stocks: number | null;
  sp500: number | null;
  nasdaq100: number | null;
};
