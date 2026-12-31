/** Correct a stale portrait offset once per layout transition, never on ordinary
 * scrolling, pinch zoom or address-bar resizes. Dialogs own focus until closed. */
export function watchOrientation(compact: MediaQueryList, closeCrew: () => void) {
  let pending = false;
  function realign() {
    if (!pending || document.querySelector("dialog[open]")) return;
    pending = false;
    const body = document.body;
    if (!body.matches(".focused-play:not(.mission-ended,.zoomed-field)") ||
        (window.visualViewport?.scale ?? 1) !== 1) return;
    const upgrades = document.querySelector<HTMLElement>("#upgrade-options:not([hidden])");
    const crew = document.getElementById("commands")!;
    const active = document.activeElement;
    const onCrew = crew.contains(active);
    closeCrew();
    if (compact.matches) {
      if (!upgrades && onCrew) document.getElementById("crew-jump")!.focus({preventScroll:true});
      if (upgrades) crew.scrollTop = 0;
      window.scrollTo({top: 0, behavior: "instant"});
    } else if (!document.querySelector("#overlay:not([hidden])")) {
      const card = crew.querySelector<HTMLElement>(".crew-card.selected");
      const target = upgrades ?? card;
      if (active?.id === "crew-jump" || active?.closest("#command-bar"))
        card?.focus({preventScroll:true});
      target?.scrollIntoView({block:"nearest", inline:"nearest", behavior:"instant"});
    }
  }
  compact.addEventListener("change", () => {
    pending = true;
    requestAnimationFrame(realign);
  });
  return realign;
}
