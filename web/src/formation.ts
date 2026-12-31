import { ENEMIES, ROWS, type EnemyKind, type Wave } from "./game/content";

/** Only the authored relative schedule enters the diagram. No shuffled rows or spawn seeds. */
export function formationPlan(wave: Wave) {
  const arrivals = wave.enemies.map((kind, i) => ({
    kind,
    offset: Number((wave.entries?.[i].offset ?? i * 1.8).toFixed(2)),
    group: String.fromCharCode(65 + (wave.entries?.[i].laneSlot ?? i % ROWS)),
  }));
  const end = arrivals.at(-1)?.offset ?? 0;
  const firstGroup = arrivals.filter(a => a.group === arrivals[0].group);
  const gap = firstGroup.length > 1 ? firstGroup[1].offset - firstGroup[0].offset : 0;
  const label = gap > 0 && gap < 3
    ? (gap <= 1 ? "Compact" : "Spread") + " · " + Number(gap.toFixed(2)) + "s first gap"
    : arrivals.length + " arrivals";
  return { arrivals, end, label };
}

const legend: Record<EnemyKind, string> = {
  scout: "Scout", grunt: "Grunt", sprinter: "Sprinter", tank: "Tank",
  manhunter: "ManHunter", gargantua: "Gargantua",
};

export function formation(wave: Wave, compact = false) {
  const strip = document.createElement("span");
  strip.className = "formation";
  const { arrivals, end, label } = formationPlan(wave);
  const header = document.createElement("small");
  header.textContent = label + " · Groups A–F ≠ lanes";
  const plot = document.createElement("span");
  plot.className = "wave-plot";
  plot.setAttribute("role", "img");
  plot.setAttribute("aria-label", "Arrival groups, not lane numbers. " + arrivals.map(a =>
    ENEMIES[a.kind].name + " in group " + a.group + " at +" + a.offset + "s").join(". "));
  for (let row = 0; row < ROWS; row++) {
    const group = document.createElement("b");
    group.textContent = String.fromCharCode(65 + row);
    group.style.top = ((row + 0.5) / ROWS) * 100 + "%";
    plot.append(group);
  }
  for (const { kind, offset, group } of arrivals) {
    const dot = document.createElement("i");
    dot.className = kind;
    dot.style.left = 2 + 96 * offset / Math.max(1, end) + "%";
    dot.style.top = (group.charCodeAt(0) - 65 + 0.5) / ROWS * 100 + "%";
    dot.style.animationDelay = offset * 0.06 + "s";
    dot.title = ENEMIES[kind].name + " +" + offset + "s";
    plot.append(dot);
  }
  const axis = document.createElement("small");
  axis.className = "wave-axis";
  const last = document.createElement("b");
  last.textContent = "+" + end + "s";
  const middle = document.createElement("b");
  middle.textContent = "+" + Number((end / 2).toFixed(2)) + "s";
  axis.append("0s", middle, last);
  const key = document.createElement("small");
  key.className = "wave-key";
  for (const kind of new Set(wave.enemies)) {
    const tag = document.createElement("span");
    const mark = document.createElement("i");
    mark.className = kind;
    tag.append(mark, legend[kind]);
    key.append(tag);
  }
  strip.append(header, plot, axis, key);
  if (!compact) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "arrival-toggle";
    toggle.textContent = "Arrival Times";
    toggle.setAttribute("aria-label", "Arrival Times · " + wave.title);
    toggle.setAttribute("aria-expanded", "false");
    const times = document.createElement("span");
    times.className = "arrival-times";
    times.hidden = true;
    toggle.addEventListener("click", () => {
      if (!times.childElementCount) for (const { kind, offset, group } of arrivals) {
        const item = document.createElement("span");
        item.textContent = "+" + offset + "s · Group " + group + " · " + ENEMIES[kind].name;
        times.append(item);
      }
      times.hidden = !times.hidden;
      toggle.setAttribute("aria-expanded", String(!times.hidden));
    });
    strip.append(toggle, times);
  }
  return strip;
}
