import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { CompareFacts, ProductBag } from './UI';
import { MinusBadge, PlusBadge, StarRating, TickOk, TickWarn } from './Icons';
import { EDITORIAL, PRODUCTS, formatPrice, plural, productLabel } from '../data/products';
import { useChatProduct, useStore } from '../lib/store';
import type { CheckItem, RoutineLine, Source } from '../lib/types';

const rise = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] as const },
};

/** Shared shell for every structured answer, matching the handoff card. */
function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <motion.div className="aicard" {...rise}>
      {title && <div className="aicard__title t-caption-12">{title}</div>}
      {children}
    </motion.div>
  );
}

/** A tick / warning list — the "твои предпочтения" pattern from the design. */
export function ChecksBlock({ title, items }: { title: string; items: CheckItem[] }) {
  return (
    <Card title={title}>
      <ul className="why__list">
        {items.map((it) => (
          <li key={it.text} className="t-body-14">
            {it.ok ? <TickOk /> : <TickWarn />}
            <span>{it.text}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Scenario 4 — preferences, product facts and what buyers actually say. */
export function EvidenceBlock({ productId, preferences }: { productId: string; preferences: string[] }) {
  const p = PRODUCTS[productId];
  return (
    <Card>
      <div className="aicard__section">
        <div className="aicard__title t-caption-12">твои предпочтения</div>
        <ul className="why__list">
          {preferences.map((x) => (
            <li key={x} className="t-body-14">
              <TickOk />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="aicard__section">
        <div className="aicard__title t-caption-12">о продукте</div>
        <div className="aicard__rating">
          <span className="aicard__star">
            <StarRating size={20} />
            {p.rating}
          </span>
          <span className="t-body-14 aicard__reviews">
            {p.reviews.toLocaleString('ru-RU').replace(/,/g, ' ')} {plural(p.reviews, 'отзыв', 'отзыва', 'отзывов')}
          </span>
        </div>
        <div className="t-body-14 aicard__muted">
          {p.textureLabel} · {p.fragranceLabel}
        </div>
      </div>

      <div className="aicard__section">
        <div className="aicard__title t-caption-12">покупатели чаще отмечают</div>
          {p.pros.map((x) => (
          <div key={x} className="aicard__sign t-body-14">
            <span className="aicard__icon">
              <PlusBadge />
            </span>
            <span>{x}</span>
          </div>
        ))}
        {p.cons.map((x) => (
          <div key={x} className="aicard__sign t-body-14">
            <span className="aicard__icon">
              <MinusBadge />
            </span>
            <span>{x}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Scenario 14 — the review digest. */
export function ReviewsBlock({ productId }: { productId: string }) {
  const p = PRODUCTS[productId];
  return (
    <Card title={`${p.brand} · отзывы`}>
      <div className="aicard__rating">
        <span className="aicard__star">
          <StarRating size={20} />
          {p.rating}
        </span>
        <span className="t-body-14 aicard__reviews">
          {p.reviews.toLocaleString('ru-RU').replace(/,/g, ' ')} {plural(p.reviews, 'отзыв', 'отзыва', 'отзывов')}
        </span>
      </div>
      <div className="aicard__section">
        <div className="aicard__title t-caption-12">позитив</div>
        {p.pros.map((x) => (
          <div key={x} className="aicard__sign t-body-14">
            <span className="aicard__icon">
              <PlusBadge />
            </span>
            <span>{x}</span>
          </div>
        ))}
      </div>
      <div className="aicard__section">
        <div className="aicard__title t-caption-12">негатив</div>
        {p.cons.length ? (
          p.cons.map((x) => (
            <div key={x} className="aicard__sign t-body-14">
              <span className="aicard__icon">
                <MinusBadge />
              </span>
              <span>{x}</span>
            </div>
          ))
        ) : (
          <div className="t-body-14 aicard__muted">повторяющихся минусов в отзывах нет</div>
        )}
      </div>
    </Card>
  );
}

const KIND_LABEL: Record<string, string> = {
  community: 'отзывы покупательниц',
  lab: 'характеристики',
  content: 'редакция и контент',
  profile: 'твой профиль',
};

/** Scenario 5 — the six evidence buckets, each openable. */
export function SourcesBlock({ productId, list }: { productId: string; list: Source[] }) {
  const { openSheet } = useStore();
  return (
    <motion.div className="aicard aicard--flush" {...rise}>
      {list.map((s) => (
        <div className="source" key={s.id}>
          <div className={`source__kind source__kind--${s.kind}`}>{KIND_LABEL[s.kind]}</div>
          <div className="source__title">{s.title}</div>
          <div className="source__detail">{s.detail}</div>
          <div className="source__foot">
            <span className="t-caption-12 source__meta">{s.meta}</span>
            <button className="source__open t-caption-12 press" onClick={() => openSheet({ name: 'sources', productIds: [productId] })}>
              открыть
            </button>
          </div>
        </div>
      ))}
    </motion.div>
  );
}

/** Bookmark from Flacon's publication card — decorative, stays in the prototype. */
function FlaconMark() {
  return (
    <svg width="16" height="18" viewBox="0 0 16 18" fill="none" aria-hidden>
      <path d="M7.6025 12.364L0.75 16.6468V0.75H15.25V16.6468L8.3975 12.364L8 12.1156L7.6025 12.364Z" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/** Scenario 15 — Flacon tiles: rubric → cover → minutes → title → Читать. */
export function ContentBlock({ contentIds }: { contentIds: string[] }) {
  const hasFlacon = contentIds.some((id) => EDITORIAL[id]?.kind === 'flacon');
  const open = (href: string) => {
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  return (
    <motion.div className="aicard aicard--flush flacon" {...rise}>
      <div className="flacon__head">
        <div className="flacon__brand">{hasFlacon ? 'Flacon' : 'Золотое Яблоко'}</div>
        <div className="flacon__tag">{hasFlacon ? 'медиа Золотого Яблока' : 'видео и соцсети'}</div>
      </div>
      {contentIds.map((id) => {
        const e = EDITORIAL[id];
        if (!e) return null;
        return (
          <article className="flacon-card" key={id}>
            <div className="flacon-card__rubrics">
              <span>{e.category}</span>
              <span>{e.section}</span>
            </div>
            <button type="button" className="flacon-card__cover press" onClick={() => open(e.href)} aria-label={e.title}>
              <img src={e.cover} alt="" />
            </button>
            <div className="flacon-card__meta">
              <span>{e.minutes} мин</span>
              <span className="flacon-card__mark">
                <FlaconMark />
              </span>
            </div>
            <div className="flacon-card__title">{e.title}</div>
            <button type="button" className="flacon-card__read press" onClick={() => open(e.href)}>
              Читать
            </button>
          </article>
        );
      })}
    </motion.div>
  );
}

function RoutineProduct({ productId }: { productId: string }) {
  const { openProduct, addProduct } = useChatProduct();
  const product = PRODUCTS[productId];
  if (!product) return null;
  const { brand, title } = productLabel(product);
  return (
    <div className="rt__product">
      <button type="button" className="rt__open press" onClick={() => openProduct(productId)}>
        <span className="rt__photo">
          <img src={product.image} alt="" />
          {product.discount > 0 && <span className="rt__sale">{product.discount}%</span>}
        </span>
        <span className="rt__details">
          <span className="rt__category">{product.category}</span>
          <span className="t-label-14">{brand} {title}</span>
          <span className="rt__price">
            <b>{formatPrice(product.price)}</b>
            {product.oldPrice > product.price && <s>{formatPrice(product.oldPrice)}</s>}
          </span>
        </span>
      </button>
      <ProductBag productId={productId} onAdd={() => addProduct(productId)} />
    </div>
  );
}

/** Scenario 13 — the AM / PM plan. */
export function RoutineBlock({ id, lines }: { id: string; lines: RoutineLine[] }) {
  return (
    <motion.div className="rt" data-routine={id} {...rise}>
      {(['am', 'pm'] as const).map((time) => {
        const rows = lines.filter((l) => l.time === time);
        if (!rows.length) return null;
        return (
          <section className="rt__period" key={time}>
            <header className="rt__head">
              <h3 className="t-headline-24">{time === 'am' ? 'утро' : 'вечер'}</h3>
              <span className="t-body-14">/ {rows.length} {plural(rows.length, 'шаг', 'шага', 'шагов')}</span>
            </header>
            <ol className="rt__steps" role="list">
              {rows.map((row, index) => (
                <li key={row.step} className="rt__step">
                  <span className="rt__num" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <div className="rt__copy">
                    <div className="t-card-15">{row.step.toLocaleLowerCase('ru')}</div>
                    {row.note && <div className="rt__note t-body-14">{row.note}</div>}
                  </div>
                  {row.productId && <RoutineProduct productId={row.productId} />}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </motion.div>
  );
}

/** Scenario 6 — the comparison table, inline in the conversation. */
export function CompareBlock({ productIds }: { productIds: string[] }) {
  const { openSheet } = useStore();
  const { openProduct, addProduct } = useChatProduct();
  const [a, b] = productIds.map((id) => PRODUCTS[id]);
  if (!a || !b) return null;

  const price: [string, string, string] = ['цена', formatPrice(a.price), formatPrice(b.price)];
  const social: [string, string, string][] = [
    ['рейтинг', `${a.rating}`, `${b.rating}`],
    ['отзывы', a.reviews.toLocaleString('ru-RU').replace(/,/g, ' '), b.reviews.toLocaleString('ru-RU').replace(/,/g, ' ')],
  ];
  const rest: [string, string, string][] = [
    ['текстура', a.textureLabel, b.textureLabel],
    ['эффект', a.effects.slice(0, 2).join(', '), b.effects.slice(0, 2).join(', ')],
    ['отдушка', a.fragranceLabel, b.fragranceLabel],
  ];

  return (
    <motion.div className="aicard aicard--cmp" {...rise}>
      <div className="cmp__head">
        {[a, b].map((p) => (
          <div className="cmp__col" key={p.id}>
            <div className="cmp__media">
              <button
                type="button"
                className="cmp__photo press"
                onClick={() => openProduct(p.id)}
                aria-label={p.name}
              >
                <img src={p.image} alt="" />
              </button>
              <ProductBag productId={p.id} onAdd={() => addProduct(p.id)} />
            </div>
            <button type="button" className="cmp__name press" onClick={() => openProduct(p.id)}>
              {p.brand}
            </button>
          </div>
        ))}
      </div>
      <CompareFacts price={price} social={social} rest={rest} />
      <button className="source__open t-label-14 press aicard__more" onClick={() => openSheet({ name: 'compare', productIds })}>
        развернуть сравнение
      </button>
    </motion.div>
  );
}
