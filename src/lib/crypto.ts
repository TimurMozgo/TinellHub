/** Случайный токен сессии для мок-слоя */
export const randomToken = (): string => {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
};
