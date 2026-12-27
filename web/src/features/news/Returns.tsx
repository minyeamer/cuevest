import { Select } from "../../shared/ui/Controls";
import type { Story } from "../../shared/news/story";
import { delta } from "../../shared/labels";

const horizons = [1, 3, 5, 10, 20] as const;
export function ReturnSort({
  days,
  order,
  select,
  sort,
  unique,
  toggle,
}: {
  days: number;
  order: string;
  select: (n: number) => void;
  sort: (order: string) => void;
  unique: boolean;
  toggle: (value: boolean) => void;
}) {
  return (
    <div className="returnSort">
      <b>뉴스 이후 등락률</b>
      <div role="group" aria-label="등락률 정렬 기간">
        {[0, ...horizons].map((n) => (
          <button
            key={n}
            aria-pressed={days === n}
            className={days === n ? "active" : ""}
            onClick={() => select(n)}
          >
            {n ? n + "일" : "최신순"}
          </button>
        ))}
      </div>
      {days > 0 && (
        <Select
          aria-label="등락률 정렬 방식"
          value={order}
          onChange={(e) => sort(e.target.value)}
        >
          <option value="abs">변동폭 큰 순 (절대값)</option>
          <option value="up">상승률 높은 순</option>
          <option value="down">하락률 높은 순</option>
        </Select>
      )}
      {days > 0 && (
        <label className="uniqueNews">
          <input
            type="checkbox"
            checked={unique}
            onChange={(e) => toggle(e.target.checked)}
          />
          종목별 1건
        </label>
      )}
    </div>
  );
}

export function Returns({ item, days }: { item: Story; days: number }) {
  return (
    <div
      className="newsMoves"
      role="group"
      aria-label={item.symbol + " 뉴스 이후 등락률"}
    >
      {horizons.map((n, i) => {
        const value = item.returns[i];
        return (
          <div key={n} className={days === n ? "rankedMove" : undefined}>
            <span>{n}일</span>
            <b
              className={
                value == null
                  ? "missingMove"
                  : value > 0
                    ? "up"
                    : value < 0
                      ? "down"
                      : undefined
              }
            >
              {delta(value)}
            </b>
          </div>
        );
      })}
    </div>
  );
}
