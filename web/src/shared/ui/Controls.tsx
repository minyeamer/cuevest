import {
  Children,
  isValidElement,
  useRef,
  useState,
  useId,
  useLayoutEffect,
  type ReactNode,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";

export function CloseButton({
  className = "",
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label="닫기"
      title="닫기"
      className={"dismiss " + className}
      {...props}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M5 5L19 19M19 5L5 19"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

type Props = Pick<
  ComponentProps<"button">,
  "aria-label" | "className" | "disabled" | "id" | "children"
> & {
  value: string | number;
  required?: boolean;
  onChange: (event: { target: { value: string } }) => void;
};

function label(node: ReactNode): string {
  return Children.toArray(node)
    .map((x) =>
      isValidElement<{ children: ReactNode }>(x)
        ? label(x.props.children)
        : String(x),
    )
    .join("");
}

export function Select({
  value,
  children,
  onChange,
  className = "",
  required,
  ...props
}: Props) {
  const id = useId(),
    trigger = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const [open, show] = useState(false),
    [query, search] = useState(""),
    [index, highlight] = useState(0);
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement<ComponentProps<"option">>(child)) return [];
    const text = label(child.props.children);
    return [
      {
        text,
        key: String(child.props.value ?? text),
        disabled: child.props.disabled,
      },
    ];
  });
  const current = options.find((o) => o.key === String(value));
  const matches = options.filter(
    (o) =>
      !o.disabled && o.text.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function close() {
    show(false);
    trigger.current?.focus();
  }
  function choose(i: number) {
    const item = matches[i];
    if (!item) return;
    close();
    if (item.key !== String(value)) onChange({ target: { value: item.key } });
  }
  function start() {
    search("");
    highlight(
      Math.max(0, options.filter((o) => !o.disabled).indexOf(current!)),
    );
    show(true);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const box = menu.current!,
      anchor = trigger.current!;
    function place() {
      const r = anchor.getBoundingClientRect(),
        below = innerHeight - r.bottom - 12,
        above = r.top - 12,
        up = below < 280 && above > below;
      const width = Math.min(innerWidth - 20, Math.max(r.width, 270));
      Object.assign(box.style, {
        width: width + "px",
        left: Math.max(10, Math.min(r.left, innerWidth - width - 10)) + "px",
        maxHeight: Math.min(360, up ? above : below) + "px",
        top: up ? "auto" : r.bottom + 5 + "px",
        bottom: up ? innerHeight - r.top + 5 + "px" : "auto",
      });
    }
    function outside(e: Event) {
      if (!box.contains(e.target as Node) && !anchor.contains(e.target as Node))
        show(false);
    }
    place();
    box.querySelector("input")?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  useLayoutEffect(() => {
    if (open)
      document
        .getElementById(id + "-" + index)
        ?.scrollIntoView({ block: "nearest" });
  }, [index, open, query, id]);
  return (
    <>
      <button
        type="button"
        ref={trigger}
        {...props}
        className={"picker " + className}
        role="combobox"
        aria-expanded={open}
        aria-required={required}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close() : start())}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            start();
          }
        }}
      >
        {current?.text ?? "선택"}
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            className="choices"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Tab") {
                close();
                return;
              }
              if (!["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(e.key))
                return;
              e.preventDefault();
              if (e.key === "Escape") close();
              else if (e.key === "Enter") choose(index);
              else
                highlight(
                  Math.max(
                    0,
                    Math.min(
                      matches.length - 1,
                      index + (e.key === "ArrowDown" ? 1 : -1),
                    ),
                  ),
                );
            }}
          >
            <input
              type="search"
              placeholder="검색"
              aria-label="옵션 검색"
              role="combobox"
              aria-expanded="true"
              aria-controls={id}
              aria-activedescendant={
                matches[index] ? id + "-" + index : undefined
              }
              value={query}
              onChange={(e) => {
                search(e.target.value);
                highlight(0);
              }}
            />
            <div role="listbox" id={id}>
              {matches.map((o, i) => (
                <div
                  key={o.key}
                  role="option"
                  id={id + "-" + i}
                  aria-selected={current === o}
                  className={i === index ? "highlight" : ""}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(i)}
                >
                  {o.text}
                  {current === o && <span aria-hidden="true">✓</span>}
                </div>
              ))}
              {!matches.length && <small>검색 결과 없음</small>}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
