/**
 * Слабое устройство: отключаем размытие и фоновые анимации.
 * Telegram на Android сам пишет класс производительности в User-Agent: «…; SDK 33; LOW)».
 */
export const isWeakDevice = (nav: { userAgent: string; deviceMemory?: number; hardwareConcurrency?: number }): boolean => {
  const tg = nav.userAgent.match(/Telegram-Android\/.*;\s*(LOW|AVERAGE|HIGH)\)/);
  if (tg) return tg[1] === 'LOW';
  return (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2;
};

export const markWeakDevice = (): void => {
  if (isWeakDevice(navigator)) document.documentElement.classList.add('lite');
};
