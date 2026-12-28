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

type Position = {
  symbol: string;
  name: string;
  qty: number;
  cost: number;
  average: number;
  day: string | null;
  close: number | null;
  value: number | null;
  pnl: number | null;
  rate: number | null;
  weight: number | null;
};
export type Stat = {
  scope: "period" | "symbol" | "total";
  label: string;
  profit: number;
  rate: number;
  trades: number;
  wins: number;
  losses: number;
  win_rate: number;
  avg_win: number | null;
  avg_loss: number | null;
  payoff: number | null;
  profit_factor: number | null;
};
export type Report = {
  rates: Rate[];
  history: Daily[];
  cash: Movement[];
  positions: Position[];
  stats: Stat[];
  symbols: { symbol: string }[];
  today: string;
};
