import { CATALOG, PRODUCTS, formatPrice } from '../data/products';
import type { BeautyProfile, Product, Slots, TextureKey } from './types';

export type Match = {
  /** soft — ask before widening the budget. none — impossible. */
  kind: 'ok' | 'soft' | 'none';
  ids: string[];
  bestId: string | null;
  notes: Record<string, string>;
  /** Explanation the assistant reads out when it cannot fully satisfy the request. */
  reason: string;
};

export const EMPTY_SLOTS: Slots = {
  group: null,
  type: null,
  need: null,
  needLabel: null,
  priority: null,
  budgetMax: null,
  budgetLabel: null,
  texture: null,
  avoid: [],
  giftFor: null,
};

/** Real constraints only — `'none'` means the user skipped the question. */
export function namedAvoid(slots: Slots, profile: BeautyProfile) {
  return [...slots.avoid, ...profile.dislikes].filter((a) => a && a !== 'none');
}

/** Texture the user already named — in this request or earlier in the profile. */
export function effectiveTexture(slots: Slots, profile: BeautyProfile): TextureKey | null {
  if (slots.texture) return slots.texture;
  if (profile.preferences.some((p) => /лёгк|легк/i.test(p))) return 'light';
  if (profile.preferences.some((p) => /плотн/i.test(p))) return 'rich';
  return null;
}

/* ------------------------------------------------------------- filtering */

/** Constraints the assistant refuses to break, because the user named them. */
function passesHardFilters(p: Product, slots: Slots, profile: BeautyProfile): boolean {
  if (profile.dislikedProducts.includes(p.id)) return false;

  const avoid = namedAvoid(slots, profile);
  const avoidsFragrance = avoid.some((a) => /отдушк|запах|аромат/i.test(a));
  const avoidsRich = avoid.some((a) => /плотн|густ|тяжёл|тяжел/i.test(a));
  const avoidsLight = avoid.some((a) => /лёгк|легк/i.test(a));

  if (avoid.includes('любые отдушки') && p.fragrance !== 'none') return false;
  if (avoidsFragrance && p.fragrance === 'strong') return false;
  if (avoidsRich && p.texture === 'rich') return false;
  if (avoidsLight && p.texture === 'light') return false;
  if (slots.group && p.group !== slots.group) return false;
  if (slots.type && p.type !== slots.type) return false;
  return true;
}

function score(p: Product, slots: Slots, profile: BeautyProfile): number {
  let s = p.rating * 1.2 + Math.log10(Math.max(p.reviews, 1)) * 1.4;

  const texture = effectiveTexture(slots, profile);
  if (texture && p.texture === texture) s += 4;
  else if (texture === 'light' && p.texture === 'rich') s -= 3;
  else if (texture === 'rich' && p.texture === 'light') s -= 2;

  const skin = slots.need ?? profile.skinType;
  if (skin) {
    if (p.skinTypes.includes(skin)) s += 3;
    else if (!p.skinTypes.includes('все типы')) s -= 2;
  }

  const budget = slots.budgetMax ?? profile.budgetMax;
  if (budget) s += p.price <= budget ? 2.5 : -Math.min(4, (p.price - budget) / budget * 4);

  switch ((slots.priority ?? profile.priorities[0] ?? '').toLowerCase()) {
    case 'цена':
      s += Math.max(0, 4 - p.price / 2500);
      break;
    case 'отзывы':
      s += Math.log10(Math.max(p.reviews, 1)) * 1.6;
      break;
    case 'эффект':
      s += p.effects.length * 0.8;
      break;
    case 'состав':
      s += p.ingredients.length * 0.8;
      break;
    case 'текстура':
      s += p.texture === 'light' ? 1.5 : 0;
      break;
    case 'новинка':
    case 'новинки и тренды':
      s += p.tags.includes('новинка') ? 3 : 0;
      break;
  }

  // Anything the assistant has already learned nudges the order.
  if (profile.likedProducts.some((id) => PRODUCTS[id]?.texture === p.texture)) s += 1.5;
  if (profile.likedProducts.some((id) => PRODUCTS[id]?.brand === p.brand)) s += 1;
  if (profile.dislikedProducts.some((id) => PRODUCTS[id]?.brand === p.brand)) s -= 2;
  if (profile.learned.some((l) => /чувствительна к цене/i.test(l))) s += Math.max(0, 3 - p.price / 2500);
  for (const id of profile.dislikedProducts) {
    const d = PRODUCTS[id];
    if (!d || d.id === p.id) continue;
    s -= p.effects.filter((e) => d.effects.includes(e)).length * 0.6;
    s -= Math.min(2, p.ingredients.filter((i) => d.ingredients.includes(i)).length * 0.4);
  }
  if (p.reviews < 20) s -= 1.5;

  return s;
}

/** One short line per card, explaining why it made the list. */
function noteFor(p: Product, slots: Slots, profile: BeautyProfile): string {
  const budget = slots.budgetMax ?? profile.budgetMax;
  if (budget && p.price > budget) return `дороже бюджета на ${formatPrice(p.price - budget)}`;
  if (effectiveTexture(slots, profile) && p.texture === effectiveTexture(slots, profile))
    return `${p.textureLabel} — как ты просила`;
  if (slots.need && p.skinTypes.includes(slots.need)) return `подходит для «${slots.need}»`;
  if (p.fragrance === 'none') return p.fragranceLabel === 'почти нет' ? 'почти без отдушки' : p.fragranceLabel;
  if (p.reviews > 1000) return `${p.rating} из ${p.reviews.toLocaleString('ru-RU').replace(/,/g, ' ')} отзывов`;
  if (p.tags.includes('бюджетно')) return 'самый доступный в подборке';
  if (p.reviews < 20) return 'новинка, отзывов пока мало';
  return `${p.textureLabel}, ${p.rating} из 5`;
}

/* ---------------------------------------------------------------- public */

export function recommend(slots: Slots, profile: BeautyProfile, limit = 3): Match {
  const pool = CATALOG.filter((p) => passesHardFilters(p, slots, profile));

  if (!pool.length) {
    return { kind: 'none', ids: [], bestId: null, notes: {}, reason: impossibleReason(slots, profile) };
  }

  const ranked = [...pool].sort((a, b) => score(b, slots, profile) - score(a, slots, profile));
  const budget = slots.budgetMax ?? profile.budgetMax;
  const inBudget = budget ? ranked.filter((p) => p.price <= budget) : ranked;

  if (budget && !inBudget.length) {
    const cheapest = ranked.reduce((a, b) => (a.price < b.price ? a : b));
    return {
      kind: 'soft', ids: [], bestId: null, notes: {},
      reason: `До ${formatPrice(budget)} подходящих средств нет. Самый доступный вариант — ${cheapest.brand} за ${formatPrice(cheapest.price)}. Показать варианты дороже?`,
    };
  }
  const picked = inBudget.slice(0, limit);
  const notes: Record<string, string> = {};
  for (const p of picked) notes[p.id] = noteFor(p, slots, profile);

  return { kind: 'ok', ids: picked.map((p) => p.id), bestId: picked[0]?.id ?? null, notes, reason: '' };
}

function impossibleReason(slots: Slots, profile: BeautyProfile): string {
  const parts: string[] = [];
  if (slots.group === 'fragrance') parts.push('парфюмерии в подборке, которую я знаю, пока нет');
  else if (slots.type) parts.push(`подходящего варианта в категории «${TYPE_LABEL[slots.type]}»`);
  const avoid = namedAvoid(slots, profile);
  if (avoid.length) parts.push(`без ${avoid.join(' и ').toLowerCase()}`);
  if (slots.budgetMax) parts.push(`до ${formatPrice(slots.budgetMax)}`);
  return parts.length
    ? `Одновременно ${parts.join(', ')} — не складывается.`
    : 'Под все условия сразу ничего не подходит.';
}

const TYPE_LABEL: Record<NonNullable<Slots['type']>, string> = {
  cream: 'кремы',
  cleanser: 'очищение',
  lipstick: 'помады',
  foundation: 'тональные',
  mist: 'спреи и мисты',
};

/** Alternatives must serve the same purpose, even in a small catalogue. */
function alternatives(productId: string, profile: BeautyProfile, slots: Slots) {
  const base = PRODUCTS[productId];
  const filters = { ...slots, group: base.group, type: base.type };
  const budget = slots.budgetMax ?? profile.budgetMax;
  return CATALOG.filter((p) => p.id !== productId && (!budget || p.price <= budget) && passesHardFilters(p, filters, profile));
}

export function cheaperThan(productId: string, profile: BeautyProfile, slots = EMPTY_SLOTS, limit = 2): string[] {
  return alternatives(productId, profile, slots)
    .filter((p) => p.price < PRODUCTS[productId].price)
    .sort((a, b) => b.price - a.price)
    .slice(0, limit)
    .map((p) => p.id);
}

/** Scenario 9 — same idea, different product. */
export function similarTo(productId: string, profile: BeautyProfile, slots = EMPTY_SLOTS, limit = 3): string[] {
  const base = PRODUCTS[productId];
  return alternatives(productId, profile, slots)
    .map((p) => {
      let s = 0;
      if (p.texture === base.texture) s += 2;
      s += p.effects.filter((e) => base.effects.includes(e)).length;
      s -= Math.abs(p.price - base.price) / 4000;
      return { id: p.id, s };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.id);
}

/** Why a similar product is in the list — the labels the brief asks for. */
export function similarityNote(baseId: string, otherId: string): string {
  const a = PRODUCTS[baseId];
  const b = PRODUCTS[otherId];
  if (b.price < a.price * 0.7) return 'более бюджетный';
  if (b.texture === a.texture) return 'похож по текстуре';
  if (b.effects.some((e) => a.effects.includes(e))) return 'похож по эффекту';
  return 'из той же категории';
}

/** Scenario 11 — never called a trend, only what the content actually shows. */
export function mostMentioned(limit = 3): string[] {
  return [...CATALOG].sort((a, b) => b.mentions - a.mentions).slice(0, limit).map((p) => p.id);
}

/** Scenario 12 — gift picks inside a budget, biased toward what she actually described. */
export function giftPicks(slots: Slots, limit = 3): string[] {
  // A recipient has their own preferences, independent of the shopper's profile.
  return CATALOG.filter((p) =>
    p.giftReady && (!slots.brand || p.brand === slots.brand) && (!slots.budgetMax || p.price <= slots.budgetMax) &&
    (!slots.type || p.type === slots.type) && (!slots.group || p.group === slots.group) &&
    (!slots.avoid.includes('любые отдушки') || p.fragrance === 'none') &&
    (!slots.avoid.includes('сильные отдушки') || p.fragrance !== 'strong') &&
    (!slots.avoid.includes('плотные текстуры') || p.texture !== 'rich'),
  )
    .sort((a, b) => {
      const relevance = (p: Product) => p.rating + Number(p.texture === slots.texture)
        + Number(!!slots.need && p.skinTypes.includes(slots.need));
      return relevance(b) - relevance(a);
    })
    .slice(0, limit)
    .map((p) => p.id);
}

/** Scenario 10 — does this specific product suit the user? */
export function suitability(productId: string, slots: Slots, profile: BeautyProfile) {
  const p = PRODUCTS[productId];
  const budget = slots.budgetMax ?? profile.budgetMax;
  const skin = slots.need ?? profile.skinType;
  const avoid = namedAvoid(slots, profile);

  const items: { ok: boolean; text: string }[] = [];

  if (budget) items.push({ ok: p.price <= budget, text: p.price <= budget ? `в твой бюджет ${formatPrice(budget)}` : `дороже бюджета на ${formatPrice(p.price - budget)}` });
  if (skin) items.push({ ok: p.skinTypes.includes(skin) || p.skinTypes.includes('все типы'), text: p.skinTypes.includes(skin) || p.skinTypes.includes('все типы') ? `подходит для типа «${skin}»` : `не для типа «${skin}»` });
  const texture = effectiveTexture(slots, profile);
  if (texture) items.push({ ok: p.texture === texture, text: p.texture === texture ? `текстура та, что ты любишь — ${p.textureLabel}` : `текстура другая — ${p.textureLabel}` });

  const fragranceClash = avoid.includes('любые отдушки') ? p.fragrance !== 'none'
    : avoid.some((a) => /отдушк|запах|аромат/i.test(a)) && p.fragrance === 'strong';
  const textureClash = avoid.some((a) => /плотн|густ/i.test(a)) && p.texture === 'rich';
  if (fragranceClash) items.push({ ok: false, text: `отдушка ${p.fragranceLabel}, а ты её обычно не любишь` });
  if (textureClash) items.push({ ok: false, text: `текстура плотная, а ты просила без плотных` });

  if (!items.length) {
    items.push({ ok: p.rating >= 4.5, text: `рейтинг ${p.rating} из ${p.reviews.toLocaleString('ru-RU').replace(/,/g, ' ')} отзывов` });
    items.push({ ok: true, text: `${p.textureLabel}` });
  }

  const bad = items.filter((i) => !i.ok);
  const verdict: 'yes' | 'maybe' | 'no' = bad.length === 0 ? 'yes' : bad.length === 1 ? 'maybe' : 'no';
  return { items, verdict, blockers: bad };
}

/** Scenario 13 — a routine assembled only from products that actually exist here. */
export function buildRoutine(profile: BeautyProfile, slots = EMPTY_SLOTS) {
  const skin = slots.need ?? profile.skinType;
  const budget = slots.budgetMax ?? profile.budgetMax;
  const cleanser = CATALOG.find((p) => p.routineStep === 'cleanser'
    && (!budget || p.price <= budget) && passesHardFilters(p, slots, profile)
    && (!skin || p.skinTypes.includes(skin) || p.skinTypes.includes('все типы')));
  // The catalogue only has body creams. Keep face moisturiser and sunscreen as advice.
  const dayCream: Record<string, string> = {
    сухая: 'Нанеси питательный крем для лица на слегка влажную кожу.',
    жирная: 'Используй лёгкий гель-крем для лица.',
    комбинированная: 'На сухие участки нанеси чуть больше крема, на Т-зону — тонкий слой.',
    чувствительная: 'Выбери привычный крем для лица без отдушки.',
  };

  return [
    {
      time: 'am' as const,
      step: 'Очищение',
      productId: cleanser?.id,
      note: cleanser ? 'Умойся мягкой пенкой без отдушки.' : 'Умойся привычным мягким средством.',
    },
    {
      time: 'am' as const,
      step: 'Увлажнение',
      note: dayCream[skin ?? ''] ?? 'Нанеси свой дневной крем для лица.',
    },
    {
      time: 'am' as const,
      step: 'Защита от солнца',
      note: 'Перед выходом нанеси средство с SPF на лицо и шею.',
    },
    {
      time: 'pm' as const,
      step: 'Очищение',
      note: cleanser ? 'Сними макияж и умойся той же пенкой CELIMAX.' : 'Сними макияж и умойся привычным средством.',
    },
    {
      time: 'pm' as const,
      step: 'Увлажнение',
      note: 'Нанеси свой вечерний крем для лица.',
    },
  ];
}

/** Scenario 20 — has she bought this before? */
export const alreadyBought = (productId: string, profile: BeautyProfile) =>
  profile.purchases.includes(productId);
