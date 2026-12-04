export function makeSystemClock() {
  return {
    now: function () { return new Date(); },
  };
}
