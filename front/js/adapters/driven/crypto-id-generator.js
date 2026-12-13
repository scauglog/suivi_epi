export function makeCryptoIdGenerator() {
  return {
    newId: function () { return crypto.randomUUID(); },
  };
}
