export function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function isActivatableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && ["BUTTON", "A"].includes(target.tagName);
}

export function isModifiedOrRepeat(event: KeyboardEvent): boolean {
  return event.metaKey || event.ctrlKey || event.altKey || event.repeat;
}
