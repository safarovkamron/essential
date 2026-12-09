import { useEffect, useRef } from 'react';

/** Сколько ждать после правильного ответа перед следующим вопросом. */
export const CORRECT_DELAY_MS = 700;

/** Запускает действие с задержкой и отменяет его, если ученик ушёл с экрана. */
export function useLater() {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (action: () => void, ms: number) => {
    timer.current = window.setTimeout(action, ms);
  };
}
