import { useCallback } from 'react';
import { runAction, runFreeText, type Ctx } from './ai';
import { useStore } from './store';

/**
 * Single place where a conversation turn is produced and its app-level side
 * effects (cart, navigation, viewed history) are carried out. Every entry point
 * goes through here so the assistant behaves identically wherever it is opened.
 */
export function useAssistant() {
  const { profile, conversation, chatContext, applyTurn, push, addToCart } = useStore();

  const run = useCallback(
    (action: string, value?: string, label?: string) => {
      const ctx: Ctx = { profile, conv: conversation, chatContext };
      const turn = runAction(action, value, ctx);
      applyTurn(label && turn.userText ? { ...turn, userText: label } : turn);
      const [head, id] = action.split(':');
      if (head === 'profile') push({ name: 'profile' });
      if (!id) return;
      if (head === 'add' || head === 'repeat') addToCart(id);
      if (head === 'open') push({ name: 'pdp', productId: id });
      if (head === 'repeat') push({ name: 'cart' });
    },
    [profile, conversation, chatContext, applyTurn, push, addToCart],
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
