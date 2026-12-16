import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { useLayoutEffect, useRef } from 'react';
import { StatusBar, ChatHeader } from '../components/Chrome';
import { AiBubble, ChatInput, QuickReplies, TypingBubble, UserBubble, Pill } from '../components/Chat';
import { ProductCard } from '../components/UI';
import {
  ChecksBlock,
  CompareBlock,
  ContentBlock,
  EvidenceBlock,
  ReviewsBlock,
  RoutineBlock,
  SourcesBlock,
} from '../components/AiBlocks';
import { Sparkle, Bulb, Doc, Layers } from '../components/Icons';
import { useChatProduct, useStore } from '../lib/store';
import { useAssistant } from '../lib/useAssistant';
import { openingLine } from '../lib/ai';
import { asset } from '../lib/asset';
import { noOrphan } from '../lib/copy';
import type { QuickReply } from '../lib/types';

/** Starter pills from Figma node 240:26779 — labels are source of truth. */
const STARTERS = [
  ['выбери подарок', 'gift'],
  ['что популярно', 'popular'],
  ['что лучше', 'compare'],
  ['расскажи про новинки', 'popular'],
  ['посоветуй крем', 'cream'],
  ['подбери оттенок', 'shade-help'],
] as const;

const PDP_STARTERS = [
  ['подойдёт мне?', 'suitability'],
  ['есть дешевле?', 'cheaper'],
  ['отзывы', 'reviews'],
  ['что мне купить?', 'q:buy'],
] as const;

const CAPABILITIES = [
  { title: 'подбери\nполезное', icon: <Sparkle />, action: 'q:buy', tag: true },
  { title: 'нужен\nсовет', icon: <Bulb />, action: 'routine' },
  { title: 'как\nпользоваться', icon: <Doc />, action: 'content' },
  { title: 'создай\nподборку', icon: <Layers />, action: 'popular' },
] as const;

const MASCOT = 'chat-mascot';

function ChatMascot({
  compact = false,
  onExpert,
}: {
  compact?: boolean;
  onExpert?: () => void;
}) {
  return (
    <motion.div
      className={compact ? 'welcome__mascot welcome__mascot--header' : 'welcome__mascot'}
      layoutId={MASCOT}
      style={{ overflow: 'visible' }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      <img src={asset('banner-expert.png')} alt="" />
      {!compact && onExpert && (
        <button
          type="button"
          className="welcome__expert press"
          onClick={onExpert}
          aria-label="спросить эксперта"
        />
      )}
    </motion.div>
  );
}

export default function Chat() {
  const { chat, quickReplies, chatContext, chatPosition, back, openSheet } = useStore();
  const { openProduct, addProduct } = useChatProduct();
  const { run, send, start } = useAssistant();
  const scrollRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const panelRef = useRef<HTMLDivElement>(null);
  const started = chat.length > 0;
  const hasReplies = quickReplies.length > 0;

  // Let messages scroll behind the glass, but always leave room for the last line.
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    const panel = panelRef.current;
    if (!started || !scroll || !panel) return;
    const measure = () => scroll.style.setProperty('--panel-height', panel.offsetHeight + 'px');
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel, { box: 'border-box' });
    return () => observer.disconnect();
  }, [started, hasReplies]);

  const lastId = chat.at(-1)?.id;
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !lastId) return;
    return () => {
      chatPosition.current = {
        lastId,
        top: el.scrollTop,
        rows: Array.from(el.querySelectorAll('.hscroll'), (row) => row.scrollLeft),
      };
    };
  }, [lastId, chatPosition]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !lastId) return;
    const saved = chatPosition.current;
    if (saved?.lastId === lastId) {
      el.scrollTop = saved.top;
      el.querySelectorAll('.hscroll').forEach((row, i) => { row.scrollLeft = saved.rows[i] ?? 0; });
      return;
    }
    const behavior = reduceMotion ? 'auto' : 'smooth';
    // Keep the beginning of a long reply visible. The chat body already
    // includes the header inset, and offsetTop ignores entrance transforms.
    const body = el.querySelector('.chat-body');
    const last = chat[chat.length - 1];
    if (!body || last.kind === 'typing') {
      el.scrollTo({ top: el.scrollHeight, behavior });
      return;
    }
    let first = chat.length - 1;
    while (first > 0 && chat[first - 1].role === 'ai') first--;
    // For recommendations, keep the actual results on screen after the loading beats.
    const index = chat.findIndex((m, i) => i >= first && (m.kind === 'routine' || m.kind === 'products'));
    const start = index < 0 ? first : chat[index].kind === 'routine' ? index : Math.max(first, index - 1);
    const anchor = body.children[start] as HTMLElement | undefined;
    el.scrollTo({ top: anchor?.offsetTop ?? el.scrollHeight, behavior });
  }, [chat, chatPosition, lastId, reduceMotion]);

  const onQuickReply = (r: QuickReply) => run(r.action, r.value, r.label);

  const opening = openingLine(chatContext);
  const starters =
    chatContext.from === 'pdp'
      ? [...PDP_STARTERS, ...STARTERS]
      : chatContext.from === 'search'
        ? ([['подбери по запросу', 'q:buy'], ...STARTERS.slice(1)] as const)
        : STARTERS;

  return (
    <LayoutGroup>
    <div className={started ? 'screen chat chat--started' : 'screen chat'}>
      <StatusBar tone={started ? 'light' : 'clear'} />
      <ChatHeader
        center={started ? <ChatMascot compact /> : undefined}
        onClose={back}
      />

      <div className="chat-scroll scroll" ref={scrollRef}>
        {!started && (
        <div className="welcome">
          <div className="welcome__hero">
            <ChatMascot onExpert={() => openSheet({ name: 'consultant' })} />
            <div className="welcome__texts">
              <div className="t-headline-24">{noOrphan('Привет!\nЯ твой AI-ассистент')}</div>
              <div className="t-body-16 welcome__sub">
                {noOrphan('Помогу выбрать косметику под твой вкус, бюджет и задачи 💚')}
              </div>
            </div>
          </div>

          {opening && (
            <div className="welcome__context">
              <AiBubble>{opening}</AiBubble>
            </div>
          )}

          <div className="welcome-dock">
            <div className="welcome__section">
              <div className="t-title-17 welcome__section-title">{noOrphan('С чего начнём?')}</div>
              <div className="welcome__starter-row hscroll">
                {starters.map(([label, action]) => (
                  <Pill key={label} label={label} onClick={() => start(action)} />
                ))}
              </div>
            </div>
            {!opening && (
            <div className="welcome__section">
              <div className="t-title-17 welcome__section-title">Что умею</div>
              <div className="welcome__caps hscroll">
                {CAPABILITIES.map((c) => (
                  <button key={c.title} className="cap press" onClick={() => start(c.action)}>
                    <span className="cap__icon">{c.icon}</span>
                    {'tag' in c && c.tag && (
                      <img className="cap__tag" src={asset('cap-tag-new.svg')} alt="" />
                    )}
                    <span className="cap__title t-card-15">{c.title}</span>
                  </button>
                ))}
              </div>
            </div>
            )}
          </div>
        </div>
        )}

        {started && (
          /* Keep the typing placeholder out of layout as soon as its answer lands. */
          <AnimatePresence initial={false}>
            <div className="chat-body">
              {chat.map((m) => {
                if (m.kind === 'typing') return <TypingBubble key={m.id} />;
                if (m.role === 'user') return <UserBubble key={m.id} text={m.text} />;

                switch (m.kind) {
                  case 'text':
                    return (
                      <AiBubble
                        key={m.id}
                        text={m.text}
                        linkLabel={m.link?.label}
                        onLink={() => m.link && run(m.link.action)}
                      />
                    );

                  case 'products':
                    return (
                      <motion.div
                        key={m.id}
                        className="pcards hscroll"
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                      >
                        {m.productIds.map((id) => (
                          <ProductCard
                            key={id}
                            inChat
                            productId={id}
                            note={m.notes?.[id]}
                            best={m.bestId === id}
                            onOpen={() => openProduct(id)}
                            onAdd={() => addProduct(id)}
                          />
                        ))}
                      </motion.div>
                    );

                  case 'checks':
                    return <ChecksBlock key={m.id} title={m.title} items={m.items} />;
                  case 'evidence':
                    return <EvidenceBlock key={m.id} productId={m.productId} preferences={m.preferences} />;
                  case 'reviews':
                    return <ReviewsBlock key={m.id} productId={m.productId} />;
                  case 'sources':
                    return <SourcesBlock key={m.id} productId={m.productId} list={m.list} />;
                  case 'content':
                    return <ContentBlock key={m.id} contentIds={m.contentIds} />;
                  case 'routine':
                    return <RoutineBlock key={m.id} id={m.id} lines={m.lines} />;
                  case 'compare':
                    return <CompareBlock key={m.id} productIds={m.productIds} />;
                  case 'handoff':
                    return <HandoffCard key={m.id} rows={m.rows} />;
                  case 'memory':
                    return (
                      <motion.div
                        key={m.id}
                        className="memory memory--chat"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                      >
                        <span className="memory__dot" />
                        <span className="t-body-14">{m.text}</span>
                      </motion.div>
                    );
                  default:
                    return null;
                }
              })}
            </div>
          </AnimatePresence>
        )}
      </div>

      <div className="bottom-container" ref={panelRef}>
        {started && (
          <QuickReplies title="Быстрые ответы" replies={quickReplies} onPick={onQuickReply} />
        )}
        <ChatInput onSend={send} />
      </div>
    </div>
    </LayoutGroup>
  );
}

/** Scenario 19 — everything the human consultant receives, so nothing is repeated. */
function HandoffCard({ rows }: { rows: [string, string][] }) {
  return (
    <motion.div className="handoff" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className="handoff__head">
        <span className="handoff__avatar" />
        <div>
          <div className="t-card-15">Мария, консультант</div>
          <div className="t-caption-12 handoff__status">пример передачи диалога</div>
        </div>
      </div>
      <div className="handoff__ctx t-caption-12">данные для консультанта</div>
      {rows.map(([k, v]) => (
        <div key={k} className="handoff__row">
          <span className="t-caption-12">{k}</span>
          <span className="t-body-14">{v}</span>
        </div>
      ))}
    </motion.div>
  );
}
