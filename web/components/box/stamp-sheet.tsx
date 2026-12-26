import { keysOf, states, type StateCode } from "@/lib/catalog";
import { cn } from "@/lib/utils";

/**
 * Column and row of each state on a sheet of stamps. Roughly where it lies, and every one the same size.
 * It is deliberately not a map: there are no borders to get wrong, and Goa counts as much as Rajasthan.
 */
const places: Record<StateCode, [number, number]> = {
  JK: [2, 1], LA: [3, 1],
  PB: [2, 2], HP: [3, 2],
  CH: [2, 3], HR: [3, 3], UK: [4, 3], SK: [7, 3], AR: [9, 3],
  RJ: [2, 4], DL: [3, 4], UP: [4, 4], BR: [5, 4], ML: [7, 4], AS: [8, 4], NL: [9, 4],
  GJ: [1, 5], MP: [3, 5], CG: [4, 5], JH: [5, 5], WB: [6, 5], TR: [7, 5], MZ: [8, 5], MN: [9, 5],
  DH: [1, 6], MH: [2, 6], TS: [3, 6], OD: [5, 6],
  GA: [2, 7], KA: [3, 7], AP: [4, 7],
  LD: [1, 8], KL: [3, 8], TN: [4, 8], PY: [5, 8], AN: [8, 8],
};

export function StampSheet({ counts, className }: { counts: Partial<Record<StateCode, number>>; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-9 gap-1.5 sm:gap-2", className)}>
      {keysOf(places).map((code) => {
        const count = counts[code] ?? 0;
        const [column, row] = places[code];
        return (
          <li
            key={code}
            title={states[code]}
            style={{ gridColumn: column, gridRow: row }}
            className={cn(
              "grid aspect-5/6 place-content-center rounded-[2px] text-center text-sm leading-tight font-bold sm:text-lg",
              count ? "bg-berry text-white outline-[3px] -outline-offset-2 outline-paper outline-dotted sm:outline-[4px]" : "border-2 border-dashed border-kraft-deep text-mute",
            )}
          >
            <span aria-hidden>{code}</span>
            {count > 0 && <span aria-hidden className="hidden text-sm font-normal sm:block">{count}</span>}
            <span className="sr-only">{states[code]}: {count === 1 ? "1 box" : `${count} boxes`}</span>
          </li>
        );
      })}
    </ul>
  );
}
