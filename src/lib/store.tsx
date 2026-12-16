import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { EMPTY_CONVERSATION, type AiTurn } from './ai';
import { LOADING_MS, isResultTurn } from './loading';
import { EMPTY_PROFILE } from './profile';
import { extractSlots } from './intent';
import { uid } from './uid';
import type { BeautyProfile, CartLine, ChatContext, ChatMessage, Conversation, QuickReply } from './types';

export { uid };

export type Route =
  | { name: 'favorites' }
  | { name: 'search' }
  | { name: 'pdp'; productId: string }
  | { name: 'cart' }
  | { name: 'profile' }
  | { name: 'chat' }
  | { name: 'onboarding' };

/** How the last stack change should be staged on screen. */
export type NavKind = 'push' | 'back' | 'tab' | 'expand';

export type Sheet =
  | { name: 'ai-intro' }
  | { name: 'share'; productId: string }
  | { name: 'why'; productIds: string[] }
  | { name: 'sources'; productIds: string[] }
  | { name: 'compare'; productIds: string[] }
  | { name: 'feedback'; productId: string }
  | { name: 'consultant' };

/** How long the loading sequence runs before the answer lands. */
const TYPING_MS = LOADING_MS;

type Store = {
  route: Route;
  stack: Route[];
  navKind: NavKind;
  sheet: Sheet | null;
  push: (r: Route, kind?: NavKind) => void;
  replace: (r: Route, kind?: NavKind) => void;
  back: () => void;
  resetTo: (r: Route) => void;
  openSheet: (s: Sheet) => void;
  closeSheet: () => void;

  profile: BeautyProfile;
  setProfile: (patch: Partial<BeautyProfile>) => void;
  learn: (line: string) => void;

  cart: CartLine[];
  addToCart: (productId: string) => void;
  setQty: (productId: string, qty: number) => void;
  cartCount: number;

  favorites: string[];
  toggleFavorite: (productId: string) => void;

  chat: ChatMessage[];
  chatPosition: MutableRefObject<{ lastId: string; top: number; rows: number[] } | null>;
  quickReplies: QuickReply[];
  chatContext: ChatContext;
  chatStarted: boolean;
  conversation: Conversation;
  openAssistant: (context: ChatContext) => void;
  setConversation: (patch: Partial<Conversation>) => void;
  pushUser: (text: string) => void;
  pushAi: (messages: ChatMessage[], replies: QuickReply[]) => void;
  /** Applies a whole assistant turn: copy, replies, memory, state and sheets. */
  applyTurn: (turn: AiTurn) => void;

  restart: () => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([{ name: 'favorites' }]);
  const [navKind, setNavKind] = useState<NavKind>('tab');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [profile, setProfileState] = useState<BeautyProfile>(EMPTY_PROFILE);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [chatContext, setChatContext] = useState<ChatContext>({ from: 'favorites' });
  const [conversation, setConversationState] = useState<Conversation>(EMPTY_CONVERSATION);
  const chatPosition: Store['chatPosition'] = useRef(null);
  const timers = useRef(new Set<number>());
  const pendingSheet = useRef<number | undefined>(undefined);

  const cancelSheet = useCallback(() => {
    window.clearTimeout(pendingSheet.current);
    pendingSheet.current = undefined;
  }, []);
  const cancelTurn = useCallback(() => {
    cancelSheet();
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.clear();
  }, [cancelSheet]);
  useEffect(() => cancelTurn, [cancelTurn]);

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      callback();
    }, delay);
    timers.current.add(timer);
  }, []);

  const route = stack[stack.length - 1];

  // Navigating always dismisses whatever sheet is open, like a real app.
  const push = useCallback((r: Route, kind: NavKind = 'push') => {
    setSheet(null);
    setNavKind(kind);
    setStack((s) => [...s, r]);
  }, []);
  const replace = useCallback((r: Route, kind: NavKind = 'push') => {
    setSheet(null);
    setNavKind(kind);
    setStack((s) => [...s.slice(0, -1), r]);
  }, []);
  const resetTo = useCallback((r: Route) => {
    setSheet(null);
    setNavKind('tab');
    setStack([r]);
  }, []);
  const back = useCallback(() => {
    cancelSheet();
    if (sheet) {
      setSheet(null);
      return;
    }
    setNavKind('back');
    setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  }, [sheet, cancelSheet]);

  // Never open a delayed feedback / consultant sheet over a different screen.
  useEffect(() => cancelSheet, [route, cancelSheet]);
  const openSheet = useCallback((s: Sheet) => {
    cancelSheet();
    setSheet(s);
  }, [cancelSheet]);
  const closeSheet = useCallback(() => setSheet(null), []);

  const setProfile = useCallback(
    (patch: Partial<BeautyProfile>) => setProfileState((p) => ({ ...p, ...patch })),
    [],
  );
  const learn = useCallback(
    (line: string) =>
      setProfileState((p) => (p.learned.includes(line) ? p : { ...p, learned: [...p.learned, line] })),
    [],
  );

  const setConversation = useCallback(
    (patch: Partial<Conversation>) => setConversationState((c) => ({ ...c, ...patch })),
    [],
  );

  const addToCart = useCallback((productId: string) => {
    setCart((c) => {
      const found = c.find((l) => l.productId === productId);
      if (found) return c.map((l) => (l.productId === productId ? { ...l, qty: l.qty + 1 } : l));
      return [...c, { productId, qty: 1 }];
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    setCart((c) =>
      qty <= 0
        ? c.filter((l) => l.productId !== productId)
        : c.map((l) => (l.productId === productId ? { ...l, qty } : l)),
    );
  }, []);

  const toggleFavorite = useCallback(
    (productId: string) =>
      setFavorites((f) => (f.includes(productId) ? f.filter((x) => x !== productId) : [...f, productId])),
    [],
  );

  const pushUser = useCallback((text: string) => {
    setChat((c) => [...c, { id: uid('u'), role: 'user', kind: 'text', text }]);
  }, []);

  /**
   * Clarifiers appear immediately. The loading beats play only when this turn
   * is the recommendation itself (cards, routine, compare, editorial).
   */
  const pushAi = useCallback((messages: ChatMessage[], replies: QuickReply[]) => {
    setQuickReplies([]);
    if (!isResultTurn(messages)) {
      setChat((c) => [...c, ...messages]);
      setQuickReplies(replies);
      return;
    }
    const typingId = uid('typing');
    setChat((c) => [...c, { id: typingId, role: 'ai', kind: 'typing' }]);
    schedule(() => {
      setChat((c) => [...c.filter((m) => m.id !== typingId), ...messages]);
      setQuickReplies(replies);
    }, TYPING_MS);
  }, [schedule]);

  const applyTurn = useCallback(
    (turn: AiTurn) => {
      // A new request supersedes unfinished results. Reading a sheet doesn't.
      if (turn.userText || turn.messages.length || turn.replies.length) {
        cancelTurn();
        setChat((c) => c.some((m) => m.kind === 'typing') ? c.filter((m) => m.kind !== 'typing') : c);
      }
      function play(beat: AiTurn) {
        const speaks = beat.messages.length > 0 || beat.replies.length > 0;
        const thinking = isResultTurn(beat.messages);
        if (beat.userText) pushUser(beat.userText);
        if (speaks) pushAi(beat.messages, beat.replies);
        if (beat.profile) setProfile(beat.profile);
        beat.learn?.forEach(learn);
        if (beat.conversation) setConversation(beat.conversation);
        const { sheet: nextSheet, then: next } = beat;
        if (nextSheet) {
          if (!speaks) openSheet(nextSheet);
          else pendingSheet.current = window.setTimeout(() => openSheet(nextSheet), (thinking ? TYPING_MS : 0) + 260);
        }
        if (next) schedule(() => play(next), thinking ? TYPING_MS + 320 : 480);
      }
      play(turn);
    },
    [cancelTurn, pushUser, pushAi, setProfile, learn, setConversation, openSheet, schedule],
  );

  const openAssistant = useCallback((context: ChatContext) => {
    // A detail page opened from the assistant has the whole conversation underneath.
    if (stack.at(-2)?.name === 'chat') {
      if (context.from === 'pdp') setConversation({ focusId: context.productId });
      setSheet(null);
      setNavKind('back');
      setStack((s) => s.slice(0, -1));
      return;
    }
    const sameEntry = context.from === chatContext.from &&
      (context.from !== 'pdp' || (chatContext.from === 'pdp' && context.productId === chatContext.productId)) &&
      (context.from !== 'search' || (chatContext.from === 'search' && context.query === chatContext.query)) &&
      (context.from !== 'content' || (chatContext.from === 'content' && context.title === chatContext.title));
    if (chat.length && sameEntry) {
      push({ name: 'chat' });
      return;
    }

    cancelTurn();
    chatPosition.current = null;
    setChat([]);
    setQuickReplies([]);
    setChatContext(context);
    const initial = { ...EMPTY_CONVERSATION };
    if (context.from === 'pdp') {
      initial.state = 'PRODUCT_DETAIL';
      initial.focusId = context.productId;
      initial.lastIds = [context.productId];
    } else if (context.from === 'search') {
      initial.state = 'UNDERSTANDING_REQUEST';
      initial.slots = { ...initial.slots, ...extractSlots(context.query) };
    }
    setConversationState(initial);
    if (context.from === 'home') push({ name: 'chat' });
    else openSheet({ name: 'ai-intro' });
  }, [stack, chatContext, chat.length, setConversation, cancelTurn, push, openSheet]);

  const restart = useCallback(() => {
    cancelTurn();
    chatPosition.current = null;
    setNavKind('tab');
    setStack([{ name: 'favorites' }]);
    setSheet(null);
    setProfileState(EMPTY_PROFILE);
    setCart([]);
    setFavorites([]);
    setChat([]);
    setQuickReplies([]);
    setConversationState(EMPTY_CONVERSATION);
    setChatContext({ from: 'favorites' });
  }, [cancelTurn]);

  const cartCount = cart.reduce((n, l) => n + l.qty, 0);

  const value = useMemo<Store>(
    () => ({
      route,
      stack,
      navKind,
      sheet,
      push,
      replace,
      back,
      resetTo,
      openSheet,
      closeSheet,
      profile,
      setProfile,
      learn,
      cart,
      addToCart,
      setQty,
      cartCount,
      favorites,
      toggleFavorite,
      chat,
      chatPosition,
      quickReplies,
      chatContext,
      chatStarted: chat.length > 0,
      conversation,
      openAssistant,
      setConversation,
      pushUser,
      pushAi,
      applyTurn,
      restart,
    }),
    [
      route,
      stack,
      navKind,
      sheet,
      push,
      replace,
      back,
      resetTo,
      openSheet,
      closeSheet,
      profile,
      setProfile,
      learn,
      cart,
      addToCart,
      setQty,
      cartCount,
      favorites,
      toggleFavorite,
      chat,
      quickReplies,
      chatContext,
      openAssistant,
      conversation,
      setConversation,
      pushUser,
      pushAi,
      applyTurn,
      restart,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

/** A card tap changes the subject of follow-up questions without sending a message. */
export function useChatProduct() {
  const { conversation, setConversation, push, addToCart } = useStore();
  const focus = (id: string) => {
    const related = conversation.lastIds.includes(id) ? conversation.lastIds : [];
    const compareIds = [id, ...related.filter((other) => other !== id)].slice(0, 2);
    setConversation({ focusId: id, compareIds });
  };
  return {
    openProduct(id: string) {
      focus(id);
      push({ name: 'pdp', productId: id });
    },
    addProduct(id: string) {
      focus(id);
      addToCart(id);
    },
  };
}
