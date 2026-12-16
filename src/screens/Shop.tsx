import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { StatusBar, HomeIndicator } from '../components/Chrome';
import {
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Close,
  Scan,
  Share,
  Sliders,
  Trash,
  CheckCircle,
  Plus,
  Minus,
  AiTag,
} from '../components/Icons';
import { AiBanner, Button, ProductCard, TabBar } from '../components/UI';
import { IosKeyboard } from '../components/Keyboard';
import { useStore } from '../lib/store';
import { EMPTY_CONVERSATION } from '../lib/ai';
import { EMPTY_SLOTS } from '../lib/recommend';
import { useLiveShell } from '../lib/shell';
import { extractSlots } from '../lib/intent';
import { formatPrice, productLabel, PRODUCTS } from '../data/products';
import { asset } from '../lib/asset';
import { noOrphan } from '../lib/copy';

/* ------------------------------------------------------------ favorites */

export function Favorites() {
  const { push, openSheet, setChatContext, setConversation, resetChat, addToCart } = useStore();
  const ids = ['frangipani', 'clarins', 'procollagen'];

  const openAi = () => {
    resetChat();
    setChatContext({ from: 'favorites' });
    setConversation(EMPTY_CONVERSATION);
    openSheet({ name: 'ai-intro' });
  };

  return (
    <div className="screen shop">
      <StatusBar />
      <div className="shop__topbar shop__topbar--between">
        <button className="press" onClick={() => push({ name: 'search' })} aria-label="Назад">
          <ChevronLeft />
        </button>
        <div className="shop__topbar-actions">
          <button className="press" onClick={openAi} aria-label="AI">
            <AiTag width={48} height={32} />
          </button>
        </div>
      </div>
      <div className="shop__scroll scroll">
        <h1 className="shop__h1">избранное</h1>
        <div className="tabs">
          <button className="tabs__item tabs__item--on" type="button">
            все продукты <span>/ 611</span>
          </button>
          <button className="tabs__item">
            вишлисты <span>/ 0</span>
          </button>
        </div>

        <div className="wishlist">
          <div className="wishlist__thumbs">
            <img src={asset('product-elemis-procollagen.png')} alt="" />
            <img src={asset('product-clarins-body-firming.png')} alt="" />
          </div>
          <div className="wishlist__copy">
            <div className="t-title-17">создайте вишлист</div>
            <div className="t-body-14 wishlist__sub">и делитесь любимым с друзьями</div>
          </div>
          <button className="wishlist__add press" aria-label="Создать">
            <Plus size={20} />
          </button>
        </div>

        <div className="filters">
          <button className="press" aria-label="Фильтры">
            <Sliders />
          </button>
          <div className="filters__count t-body-14">611 продуктов</div>
        </div>

        <div className="chips-row hscroll">
          <button className="chip chip--promo">% ПРОМОКОД</button>
          <button className="chip">СО СКИДКОЙ</button>
          <button className="chip">
            ЦЕНА <ChevronDown size={16} />
          </button>
          <button className="chip">СРОК ДОСТАВКИ</button>
        </div>

        <div className="grid">
          {ids.map((id) => (
            <ProductCard
              key={id}
              productId={id}
              width={166}
              onOpen={() => push({ name: 'pdp', productId: id })}
              onAdd={() => addToCart(id)}
            />
          ))}
        </div>
        <div className="shop__pad" />
      </div>

      <div className="promo-bar promo-bar--blue">До −60% на большой летней распродаже</div>
      <TabBar active="favorites" />
      <HomeIndicator />
      <button type="button" className="floating-ai press" onClick={openAi} aria-label="спросить эксперта">
        <AiBanner variant="expert" />
      </button>
    </div>
  );
}

/* --------------------------------------------------------------- search */

export function Search() {
  const { push, openSheet, setChatContext, setConversation, resetChat } = useStore();
  const live = useLiveShell();
  const [q, setQ] = useState('крем');
  const [kb, setKb] = useState(true);

  const suggestions = ['крем для лица', 'крем для лица увлажняющий', 'крем для тела', 'крем для рук', 'крем для кожи вокруг глаз'];
  const brands = ['FOR ME BY GOLD APPLE', 'TIGI BED HEAD', 'RATED GREEN'];
  const normalizedQuery = q.trim().toLocaleLowerCase('ru-RU');
  const queryTokens = normalizedQuery.split(/\s+/).filter((token) => token && !['для', 'и', 'на', 'с'].includes(token));
  const matchingProducts = queryTokens.length
    ? Object.values(PRODUCTS).filter((product) => {
        const searchable = `${product.brand} ${product.name} ${product.category}`.toLocaleLowerCase('ru-RU');
        return queryTokens.every((token) => searchable.includes(token));
      })
    : [];
  const showSuggestedQueries = normalizedQuery === 'крем';

  // The search query is a request in itself, so it pre-fills the slots.
  const openAi = () => {
    resetChat();
    setChatContext({ from: 'search', query: q });
    setConversation({
      ...EMPTY_CONVERSATION,
      state: 'UNDERSTANDING_REQUEST',
      slots: { ...EMPTY_SLOTS, ...extractSlots(q) },
    });
    openSheet({ name: 'ai-intro' });
  };

  return (
    <div className="screen shop">
      <StatusBar />
      <div className="shop__topbar shop__topbar--between">
        <button className="press" onClick={() => push({ name: 'favorites' })} aria-label="Назад">
          <ChevronLeft />
        </button>
        <button className="press" aria-label="Сканировать">
          <Scan />
        </button>
      </div>

      <div className="search-field">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setKb(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (matchingProducts[0]) push({ name: 'pdp', productId: matchingProducts[0].id });
              else setKb(false);
            }
          }}
          aria-label="Поиск продуктов"
        />
        <button className="search-field__clear press" onClick={() => setQ('')} aria-label="Очистить">
          <Close size={16} color="#fff" />
        </button>
      </div>

      <div className="chips-row chips-row--soft hscroll">
        {['для лица', 'увлажняющий', 'для тела', 'для рук'].map((c) => (
          <button key={c} className="chip chip--soft" onClick={() => setQ(`крем ${c}`)}>
            {c}
          </button>
        ))}
      </div>

      <div className="search-list scroll" style={{ paddingBottom: live ? 120 : kb ? 360 : 120 }}>
        {showSuggestedQueries ? suggestions.map((s) => (
          <button key={s} className="search-list__row press" onClick={() => setQ(s)}>
            <b>крем</b>{s.slice(4)}
          </button>
        )) : matchingProducts.length ? matchingProducts.slice(0, 5).map((product) => (
          <button key={product.id} className="search-list__row press" onClick={() => push({ name: 'pdp', productId: product.id })}>
            <b>{product.brand}</b>
            {' '}{product.name.replace(new RegExp(product.brand, 'i'), '').trim()}
          </button>
        )) : normalizedQuery ? (
          <div className="cart__empty t-body-16">по запросу «{q}» ничего не найдено</div>
        ) : suggestions.map((s) => (
          <button key={s} className="search-list__row press" onClick={() => setQ(s)}>
            <b>крем</b>{s.slice(4)}
          </button>
        ))}
        <div className="search-list__brands">
          {brands.map((b) => (
            <button key={b} className="search-list__brand press">
              {b}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`search-banner press${live || !kb ? ' search-banner--ground' : ''}`}
        role="button"
        tabIndex={0}
        onClick={openAi}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openAi();
          }
        }}
      >
        <AiBanner variant="search" />
      </div>

      <AnimatePresence>
        {kb && !live && (
          <IosKeyboard
            onKey={(ch) => setQ((v) => v + ch)}
            onBackspace={() => setQ((v) => v.slice(0, -1))}
            onSubmit={() => setKb(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ----------------------------------------------------------------- cart */

export function Cart() {
  const { cart, setQty, push, resetTo } = useStore();
  const total = cart.reduce((sum, l) => sum + PRODUCTS[l.productId].price * l.qty, 0);
  const count = cart.reduce((n, l) => n + l.qty, 0);

  return (
    <div className="screen shop">
      <StatusBar />
      <div className="shop__scroll scroll">
        <div className="cart__head">
          <h1 className="shop__h1 shop__h1--tight">корзина</h1>
          <div className="cart__head-actions">
            <button className="press" onClick={() => cart.forEach((line) => setQty(line.productId, 0))} aria-label="Очистить корзину" disabled={!cart.length}>
              <Trash />
            </button>
            <button className="press" aria-label="Поделиться">
              <Share size={24} />
            </button>
            <CheckCircle />
          </div>
        </div>

        <div className="cart__free">бесплатная доставка</div>

        {cart.length === 0 && <div className="cart__empty t-body-16">пока пусто — добавь что-нибудь из подборки</div>}

        {cart.map((l) => {
          const p = PRODUCTS[l.productId];
          const { brand, title } = productLabel(p);
          return (
            <div className="cart-line" key={l.productId}>
              <img className="cart-line__img press" src={p.image} alt="" onClick={() => push({ name: 'pdp', productId: p.id })} />
              <div className="cart-line__main">
                <div className="cart-line__brand">{brand}</div>
                <div className="cart-line__name">{title}</div>
                <div className="cart-line__vol">{p.volume}</div>
              </div>
              <CheckCircle />
              <div className="cart-line__foot">
                <div className="stepper">
                  <button className="press" onClick={() => setQty(p.id, l.qty - 1)} aria-label="Меньше">
                    <Minus />
                  </button>
                  <span>{l.qty}</span>
                  <button className="press" onClick={() => setQty(p.id, l.qty + 1)} aria-label="Больше">
                    <Plus />
                  </button>
                </div>
                <div className="cart-line__prices">
                  <div className="cart-line__save">скидка {formatPrice((p.oldPrice - p.price) * l.qty)}</div>
                  <div>
                    <s>{formatPrice(p.oldPrice * l.qty)}</s>
                    <b>{formatPrice(p.price * l.qty)}</b>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        <div className="cart__section-title">нет в наличии</div>
        <div className="cart-line cart-line--off">
          <div className="cart-line__img cart-line__img--ghost" />
          <div className="cart-line__main">
            <div className="cart-line__brand">CELIMAX</div>
            <div className="cart-line__name">relief madecica ph balancing</div>
            <div className="cart-line__vol">150 мл</div>
          </div>
          <div className="cart-line__foot">
            <div className="stepper stepper--off">
              <button aria-label="Меньше">
                <Minus color="#c4c4c4" />
              </button>
              <span>0</span>
              <button aria-label="Больше">
                <Plus color="#c4c4c4" />
              </button>
            </div>
            <div className="cart-line__oos t-label-14">нет в наличии</div>
          </div>
        </div>

        <div className="promo-input">ВВЕДИТЕ ПРОМОКОД <span><ChevronRight size={16} color="#b3b3b3" /></span></div>
        <div className="promo-card">
          <div>
            <div className="promo-card__brand">ФОМИШКА</div>
            <div className="promo-card__title">скидка −25%</div>
            <div className="promo-card__note">только до 23 августа</div>
          </div>
          <button type="button" className="promo-card__apply press">
            ПРИМЕНИТЬ
          </button>
        </div>
        <div className="shop__pad" />
      </div>

      <div className="cart__footer">
        <div className="cart__total">
          <div className="cart__total-label">итого</div>
          <div className="cart__total-value">{formatPrice(total)}</div>
        </div>
        <Button onClick={() => resetTo({ name: 'profile' })} disabled={count === 0}>
          ОФОРМИТЬ ЗАКАЗ · {count} ШТ.
        </Button>
      </div>

      <TabBar active="cart" />
      <HomeIndicator />
    </div>
  );
}

/* -------------------------------------------------------------- profile */

/** Not present in the Figma file — built from the same tokens and copy voice. */
export function Profile() {
  const { profile, cart, push, openSheet, setChatContext, setConversation, resetChat, resetTo } = useStore();
  const bought = profile.purchases.length ? profile.purchases : cart.map((l) => l.productId);

  return (
    <div className="screen shop">
      <StatusBar />
      <div className="shop__scroll scroll">
        <div className="shop__topbar">
          <button className="press" onClick={() => resetTo({ name: 'favorites' })} aria-label="Назад">
            <ChevronLeft />
          </button>
        </div>
        <h1 className="shop__h1">мой бьюти-профиль</h1>

        <div className="profile__hero">
          <img src={asset('mascot-head-glossy.png')} alt="" />
          <div className="t-body-16 profile__hero-copy">
            {profile.learned.length
              ? 'вот что я про тебя запомнила. чем больше говоришь — тем точнее подбираю'
              : 'мы ещё не знакомы. пройди знакомство — и я начну подбирать под тебя'}
          </div>
        </div>

        {!profile.onboarded && (
          <div className="profile__cta">
            <Button onClick={() => push({ name: 'onboarding' })}>пройти знакомство</Button>
          </div>
        )}

        {profile.learned.length > 0 && (
          <Section title="что я знаю">
            <AnimatePresence initial={false}>
              {profile.learned.map((l) => (
                <motion.div
                  key={l}
                  className="memory"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24 }}
                >
                  <span className="memory__dot" />
                  <span className="t-body-14">{l}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </Section>
        )}

        {bought.length > 0 && (
          <Section title="покупки">
            {bought.map((id) => (
              <button key={id} className="profile__row press" onClick={() => openSheet({ name: 'feedback', productId: id })}>
                <img src={PRODUCTS[id].image} alt="" />
                <div>
                  <div className="t-card-15">{PRODUCTS[id].name}</div>
                  <div className="t-caption-12 profile__row-sub">оценить покупку</div>
                </div>
                <ChevronRight color="#b3b3b3" />
              </button>
            ))}
          </Section>
        )}

        <Section title="спросить ассистента">
          <button
            className="profile__ask press"
            onClick={() => {
              resetChat();
              setChatContext({ from: 'home' });
              setConversation(EMPTY_CONVERSATION);
              push({ name: 'chat' });
            }}
          >
            <span className="t-card-15">открыть ассистента</span>
            <ChevronRight color="#b3b3b3" />
          </button>
        </Section>
        <div className="shop__pad" />
      </div>
      <TabBar active="profile" />
      <HomeIndicator />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="section">
      <div className="section__title t-title-17">{noOrphan(title)}</div>
      <div className="section__body">{children}</div>
    </div>
  );
}
