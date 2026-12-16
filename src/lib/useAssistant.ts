import { useCallback, useEffect, useRef } from 'react';
import { runAction, runFreeText, type Ctx } from './ai';
import { LOADING_MS, isResultTurn } from './loading';
import { useStore } from './store';

/** Open PDP/cart after the answer has landed. */
function navDelay(messages: { kind: string }[]): number {
  return (isResultTurn(messages) ? LOADING_MS : 0) + 400;
}

/**
 * Single place where a conversation turn is produced and its app-level side
 * effects (cart, navigation, viewed history) are carried out. Every entry point
 * goes through here so the assistant behaves identically wherever it is opened.
 */
export function useAssistant() {
  const { profile, conversation, chatContext, applyTurn, push, addToCart, setProfile } = useStore();
  const navigationTimers = useRef<number[]>([]);

  useEffect(() => () => navigationTimers.current.forEach(window.clearTimeout), []);

  const run = useCallback(
    (action: string, value?: string) => {
      // A newer choice supersedes a delayed PDP/cart handoff from the old one.
      navigationTimers.current.forEach(window.clearTimeout);
      navigationTimers.current = [];
      const ctx: Ctx = { profile, conv: conversation, chatContext };
      const turn = runAction(action, value, ctx);
      applyTurn(turn);
      const delay = navDelay(turn.messages);

      const [head, id] = action.split(':');
      const navigateLater = (route: Parameters<typeof push>[0]) => {
        const timer = window.setTimeout(() => {
          navigationTimers.current = navigationTimers.current.filter((item) => item !== timer);
          push(route);
        }, delay);
        navigationTimers.current.push(timer);
      };
      if (!id) {
        if (head === 'profile') navigateLater({ name: 'profile' });
        return;
      }

      if (head === 'add' || head === 'repeat') addToCart(id);
      if (head === 'open' || head === 'add' || head === 'repeat') {
        setProfile({ viewed: Array.from(new Set([...profile.viewed, id])) });
      }
      if (head === 'open') navigateLater({ name: 'pdp', productId: id });
      if (head === 'repeat') navigateLater({ name: 'cart' });
    },
    [profile, conversation, chatContext, applyTurn, push, addToCart, setProfile],
  );

  const send = useCallback(
    (text: string) => {
      const ctx: Ctx = { profile, conv: conversation, chatContext };
      const turn = runFreeText(text, ctx);
      applyTurn({ ...turn, userText: text });
    },
    [profile, conversation, chatContext, applyTurn],
  );

  /** Welcome-screen starters: identical to a quick reply, kept separate for clarity. */
  const start = useCallback((action: string) => run(action), [run]);

  return { run, send, start };
}
