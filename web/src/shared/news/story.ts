export type Story = {
  id: number;
  title: string;
  link: string;
  stamp: string;
  edited: boolean;
  stars: 1 | 2 | 3;
  symbol: string;
  reason: string;
  related: string[];
  returns: (number | null)[];
};

const eastern = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
});
export function newsDay(stamp: string | Date) {
  return eastern.format(new Date(stamp));
}
export function recentDays(days: number, now = new Date()) {
  const to = newsDay(now);
  const first = new Date(to + "T00:00:00Z");
  first.setUTCDate(first.getUTCDate() - days + 1);
  return { from: first.toISOString().slice(0, 10), to };
}

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const korea = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "medium",
  timeStyle: "short",
});
export function publicationTime(stamp: string) {
  const date = new Date(stamp);
  return {
    et: newsDay(date) + " " + clock.format(date) + " ET",
    kst: korea.format(date) + " KST",
  };
}
